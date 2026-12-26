import { LanguageCode } from '../types/budget';

export type LocalEngineMode = 'deterministic' | 'webllm' | 'ollama';

export interface WebLlmModelOption {
  id: string;
  /** Optional f32 fallback model ID when WebGPU adapter lacks shader-f16 */
  f32FallbackId?: string;
  /** Clean short model name, e.g. "Gemma 4 E2B" */
  shortName: string;
  label: string;
  labelDa?: string;
  badgeDa: string;
  badgeEn: string;
  sizeLabel: string;
  sizeLabelDa: string;
  noteDa: string;
  noteEn: string;
  recommended?: boolean;
  experimental?: boolean;
  notRecommendedForDanish?: boolean;
}

export const WEBLLM_MODELS: WebLlmModelOption[] = [
  {
    id: 'gemma-4-E2B-it-q4f16_1-MLC',
    f32FallbackId: 'gemma-4-E2B-it-q4f32_1-MLC',
    shortName: 'Gemma 4 E2B',
    label: 'Gemma 4 E2B · Recommended',
    labelDa: 'Gemma 4 E2B · Anbefalet',
    badgeDa: 'Gemma 4 · Lokal',
    badgeEn: 'Gemma 4 · Local',
    sizeLabel: '~3.4 GB',
    sizeLabelDa: '~3,4 GB',
    noteDa: 'Anbefalet til naturligt dansk og korte, præcise budgetopsummeringer · Kræver WebGPU',
    noteEn: 'Recommended for natural Danish/English and concise summaries · Requires WebGPU',
    recommended: true,
  },
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    shortName: 'Qwen 2.5 1.5B',
    label: 'Qwen 2.5 1.5B · Compact',
    labelDa: 'Qwen 2.5 1.5B · Letvægt',
    badgeDa: 'Qwen 2.5 · Lokal',
    badgeEn: 'Qwen 2.5 · Local',
    sizeLabel: '~1.6 GB',
    sizeLabelDa: '~1,6 GB',
    noteDa: 'Mindre download · Brugbar til korte talopsummeringer på enheder med mindre GPU-RAM',
    noteEn: 'Smaller download · Suitable for brief summaries on devices with less GPU memory',
  },
  {
    id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    shortName: 'Llama 3.2 1B',
    label: 'Llama 3.2 1B · Experimental',
    labelDa: 'Llama 3.2 1B · Eksperimentel',
    badgeDa: 'Llama 3.2 · Eksperimentel',
    badgeEn: 'Llama 3.2 · Experimental',
    sizeLabel: '~880 MB',
    sizeLabelDa: '~880 MB',
    noteDa: 'Eksperimentel lille model — kan danne brudt dansk eller gentagelser. Ikke anbefalet til dansk.',
    noteEn: 'Experimental tiny model — prone to broken Danish and repetition. Not recommended for Danish.',
    experimental: true,
    notRecommendedForDanish: true,
  },
];

export function getWebLlmModelOption(modelId: string | null | undefined): WebLlmModelOption | undefined {
  if (!modelId) return undefined;
  return WEBLLM_MODELS.find((m) => m.id === modelId || m.f32FallbackId === modelId);
}

export interface WebLlmLoadProgress {
  progress: number; // 0..1
  text: string;
}

export type LocalLlmSummaryResult =
  | { ok: true; text: string }
  | { ok: false; reason: string };

// Module-level cached WebLLM engine instance so model stays loaded across drawer re-opens
type MinimalWebLlmEngine = {
  chat: {
    completions: {
      create: (req: {
        messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
        temperature?: number;
        top_p?: number;
        repetition_penalty?: number;
        max_tokens?: number;
      }) => Promise<{
        choices: Array<{ message?: { content?: string | null } }>;
      }>;
    };
  };
  unload?: () => Promise<void>;
};

let cachedEngine: MinimalWebLlmEngine | null = null;
let cachedModelId: string | null = null;

export function isWebGpuSupported(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

async function hasWebGpuShaderF16(): Promise<boolean> {
  if (!isWebGpuSupported()) return false;
  try {
    const gpu = (navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<{ features?: Set<string> } | null> };
    }).gpu;
    const adapter = await gpu?.requestAdapter();
    return Boolean(adapter?.features?.has('shader-f16'));
  } catch {
    return false;
  }
}

export function getLoadedWebLlmModelId(): string | null {
  return cachedModelId;
}

export async function loadWebLlmModel(
  modelId: string,
  onProgress: (info: WebLlmLoadProgress) => void,
  lang: LanguageCode
): Promise<void> {
  if (!isWebGpuSupported()) {
    throw new Error(
      lang === 'da'
        ? 'WebGPU understøttes ikke i denne browser. Brug Chrome/Edge med WebGPU eller lokal Ollama.'
        : 'WebGPU is not supported in this browser. Use Chrome/Edge with WebGPU or local Ollama.'
    );
  }

  if (cachedEngine && cachedModelId === modelId) {
    onProgress({
      progress: 1,
      text: lang === 'da' ? 'Model allerede indlæst i WebGPU' : 'Model already loaded in WebGPU',
    });
    return;
  }

  if (cachedEngine?.unload) {
    try {
      await cachedEngine.unload();
    } catch {
      // ignore cleanup error
    }
    cachedEngine = null;
    cachedModelId = null;
  }

  const modelOption = WEBLLM_MODELS.find((m) => m.id === modelId);
  let resolvedRuntimeModelId = modelId;
  if (modelOption?.f32FallbackId) {
    const f16Supported = await hasWebGpuShaderF16();
    if (!f16Supported) {
      resolvedRuntimeModelId = modelOption.f32FallbackId;
    }
  }

  onProgress({
    progress: 0.02,
    text:
      lang === 'da'
        ? 'Initialiserer lokal WebLLM-motor i browseren...'
        : 'Initializing local WebLLM engine in browser...',
  });

  // Dynamic import keeps initial app bundle lean and isolates WebGPU runtime
  const webllm = await import('@mlc-ai/web-llm');
  const engine = await webllm.CreateMLCEngine(resolvedRuntimeModelId, {
    initProgressCallback: (report: { progress?: number; text?: string }) => {
      onProgress({
        progress: Math.max(0, Math.min(1, report.progress ?? 0)),
        text: report.text ?? '',
      });
    },
  });

  cachedEngine = engine as unknown as MinimalWebLlmEngine;
  cachedModelId = modelId;
}

export async function unloadWebLlmModel(): Promise<void> {
  if (cachedEngine?.unload) {
    try {
      await cachedEngine.unload();
    } catch {
      // ignore
    }
  }
  cachedEngine = null;
  cachedModelId = null;
}

/**
 * Inspects WebLLM's browser cache to detect which models are already downloaded
 * and stored locally on the user's device across sessions.
 */
export async function getCachedWebLlmModelIds(): Promise<string[]> {
  if (typeof window === 'undefined') return [];
  const cachedIds: string[] = [];
  try {
    const webllm = await import('@mlc-ai/web-llm');
    for (const model of WEBLLM_MODELS) {
      let inCache = false;
      try {
        inCache = await webllm.hasModelInCache(model.id);
        if (!inCache && model.f32FallbackId) {
          inCache = await webllm.hasModelInCache(model.f32FallbackId);
        }
      } catch {
        inCache = false;
      }
      if (inCache || cachedModelId === model.id) {
        cachedIds.push(model.id);
      }
    }
  } catch {
    if (cachedModelId) {
      cachedIds.push(cachedModelId);
    }
  }
  return cachedIds;
}

/**
 * Unloads the active WebGPU engine (if matching) and deletes cached model weights
 * from local browser storage to free disk space.
 */
export async function deleteWebLlmModelFromCache(modelId: string): Promise<void> {
  if (cachedModelId === modelId) {
    await unloadWebLlmModel();
  }
  try {
    const webllm = await import('@mlc-ai/web-llm');
    const option = getWebLlmModelOption(modelId);
    await webllm.deleteModelAllInfoInCache(modelId);
    if (option?.f32FallbackId) {
      await webllm.deleteModelAllInfoInCache(option.f32FallbackId);
    }
  } catch {
    // ignore if browser cache is unavailable or already cleared
  }
}

const DANISH_ABBREV_RE =
  /(?:^|[\s(])(kr|md|f\.eks|ca|mio|t\.kr|pr|bl\.a|dvs|nr|evt|inkl|ekskl|gns|jan|feb|mar|apr|jun|jul|aug|sep|okt|nov|dec)\.$/i;

function splitCleanSentences(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;

    // Never split on thousand separators or decimals (e.g., 1.250 or 2.5)
    if (ch === '.' && i > 0 && i + 1 < text.length && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1])) {
      continue;
    }

    // Never split when immediately followed by '/' (e.g., kr./md. or kr./år) or non-space closing punctuation
    const nextChar = text[i + 1];
    if (nextChar === '/' || nextChar === ')' || nextChar === ',') {
      continue;
    }

    // Never split on Danish abbreviations when followed by more text
    if (ch === '.' && nextChar !== undefined) {
      const prefix = text.slice(start, i + 1);
      if (DANISH_ABBREV_RE.test(prefix)) {
        continue;
      }
    }

    // Split only at end of string or when followed by whitespace
    if (nextChar === undefined || /\s/.test(nextChar)) {
      const piece = text.slice(start, i + 1).trim();
      if (piece.length >= 8) {
        sentences.push(piece);
      }
      start = i + 1;
      while (start < text.length && /\s/.test(text[start])) {
        start += 1;
      }
    }
  }

  return sentences;
}

/**
 * Strips thinking blocks/markdown clutter, caps to 2–4 clean sentences, and verifies
 * that the local model did not emit empty text, repetition loops, garbled scripts,
 * or broken Danish ("sort dansk").
 */
export function validateLocalLlmOutput(
  rawText: string | null | undefined,
  lang: LanguageCode
): LocalLlmSummaryResult {
  if (!rawText) {
    return { ok: false, reason: 'empty' };
  }

  // Strip reasoning blocks (e.g. <think>...</think> or <thought>...</thought>) and markdown wrappers
  const cleaned = rawText
    .replace(/<(?:think|thought|reasoning)>[\s\S]*?<\/(?:think|thought|reasoning)>/gi, ' ')
    .replace(/^```[\s\S]*?```$/gm, ' ')
    .replace(/^#+\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 28) {
    return { ok: false, reason: 'too_short' };
  }

  // Reject replacement chars or non-Latin garbled scripts (CJK, Cyrillic, Arabic, etc.)
  if (/\uFFFD/.test(cleaned)) {
    return { ok: false, reason: 'replacement_char' };
  }
  const strayScripts = cleaned.match(/[\u0400-\u04FF\u0600-\u06FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g);
  if (strayScripts && strayScripts.length > 0) {
    return { ok: false, reason: 'non_latin_script' };
  }

  // Reject immediate word repetition loops like "sparer sparer sparer" or "kr kr kr"
  if (/\b([a-zæøå0-9]{2,})(?:\s+\1){2,}\b/i.test(cleaned)) {
    return { ok: false, reason: 'word_loop' };
  }

  // Reject excessive repeated punctuation or degenerate tokens
  if (/(?:[.!?]\s*){4,}|([a-zæøå])\1{4,}/i.test(cleaned)) {
    return { ok: false, reason: 'garbled_punctuation' };
  }

  // Split into sentences while preserving Danish thousand separators and abbreviations (kr., md., f.eks.)
  let sentences = splitCleanSentences(cleaned);
  if (sentences.length === 0 && cleaned.length >= 45) {
    sentences = [`${cleaned.replace(/[,;:\-–]+$/, '').trim()}.`];
  }

  if (sentences.length === 0) {
    return { ok: false, reason: 'no_complete_sentences' };
  }

  // Cap cleanly at 4 concise sentences
  const cappedSentences = sentences.slice(0, 4);

  // Detect duplicate or near-duplicate sentences
  const normalizedSet = new Set<string>();
  for (const s of cappedSentences) {
    const norm = s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    const wordCount = norm.split(' ').filter(Boolean).length;
    if (wordCount >= 4) {
      if (normalizedSet.has(norm)) {
        return { ok: false, reason: 'duplicate_sentence' };
      }
      // Also check prefix overlap (>75% identical start between two sentences)
      for (const prev of normalizedSet) {
        const minLen = Math.min(prev.length, norm.length);
        if (minLen >= 28 && (prev.startsWith(norm.slice(0, 28)) || norm.startsWith(prev.slice(0, 28)))) {
          return { ok: false, reason: 'near_duplicate_sentence' };
        }
      }
      normalizedSet.add(norm);
    }
  }

  const finalText = cappedSentences.join(' ').trim();
  const words = finalText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length < 7) {
    return { ok: false, reason: 'too_few_words' };
  }

  // Detect repeated 4-gram phrases (classic small-LLM loop)
  if (words.length >= 12) {
    const ngramCounts = new Map<string, number>();
    for (let i = 0; i <= words.length - 4; i++) {
      const gram = `${words[i]} ${words[i + 1]} ${words[i + 2]} ${words[i + 3]}`;
      const next = (ngramCounts.get(gram) ?? 0) + 1;
      if (next >= 3) {
        return { ok: false, reason: 'ngram_loop' };
      }
      ngramCounts.set(gram, next);
    }
  }

  // Check lexical diversity on longer outputs
  if (words.length >= 24) {
    const uniqueRatio = new Set(words).size / words.length;
    if (uniqueRatio < 0.45) {
      return { ok: false, reason: 'low_diversity_loop' };
    }
  }

  // Danish language integrity check (prevents English drift or broken Danish)
  if (lang === 'da') {
    const danishMarkers = new Set([
      'du', 'din', 'dit', 'dine', 'og', 'er', 'på', 'til', 'med', 'af', 'en', 'et',
      'det', 'den', 'de', 'kan', 'for', 'ved', 'om', 'har', 'som', 'fra', 'over',
      'under', 'sparer', 'spare', 'besparelse', 'besparelser', 'udgifter', 'budget',
      'måneden', 'md', 'kr', 'år', 'årligt', 'forslag', 'saldo', 'overførsel',
    ]);
    const englishOnlyMarkers = new Set([
      'the', 'and', 'you', 'your', 'with', 'that', 'this', 'from', 'would', 'should',
      'could', 'savings', 'monthly', 'annual', 'reduce', 'reducing', 'expenses',
      'proposal', 'proposals', 'based', 'total', 'budgeting',
    ]);

    let daHits = 0;
    let enHits = 0;
    for (const w of words) {
      if (danishMarkers.has(w)) daHits += 1;
      if (englishOnlyMarkers.has(w)) enHits += 1;
    }

    if (daHits < 2 || (enHits >= 3 && enHits > daHits)) {
      return { ok: false, reason: 'language_drift' };
    }
  }

  return { ok: true, text: finalText };
}

function buildGroundedPrompts(
  groundedContext: string,
  userQuestion: string,
  lang: LanguageCode
): { systemPrompt: string; userPrompt: string } {
  if (lang === 'da') {
    return {
      systemPrompt:
        'Du er en nøgtern dansk budgetassistent. Opsummer KUN de verificerede, forhåndsberegnede forslag og tal fra brugerens data. Opfind aldrig nye tal, procenter eller poster. Skriv præcis 2–4 korte, naturlige sætninger på klart dansk uden punktopstillinger, overskrifter eller gentagelser. Giv aldrig formel finansiel, skatte- eller revisionsrådgivning.',
      userPrompt: `${groundedContext}\n\nBRUGERENS SPØRGSMÅL: ${userQuestion}\n\nOPGAVE: Skriv en kort, klar opsummering på 2–4 sætninger på naturligt dansk baseret udelukkende på de verificerede forslag og tal ovenfor.`,
    };
  }

  return {
    systemPrompt:
      'You are an objective, precise local budget assistant. Summarize ONLY the verified, pre-calculated proposals and figures provided. Never invent new numbers, percentages, or items. Write 2–4 short, clear sentences in natural English with no bullet lists, headings, or repetition. Never give formal financial, tax, or accounting advice.',
    userPrompt: `${groundedContext}\n\nUSER QUESTION: ${userQuestion}\n\nTASK: Write a concise 2–4 sentence summary grounded exclusively in the verified proposals and figures above.`,
  };
}

export async function runWebLlmAnalysis(
  budgetContext: string,
  userQuestion: string,
  lang: LanguageCode
): Promise<LocalLlmSummaryResult> {
  if (!cachedEngine) {
    throw new Error(
      lang === 'da'
        ? 'Ingen WebLLM-model er indlæst endnu.'
        : 'No WebLLM model is loaded yet.'
    );
  }

  const { systemPrompt, userPrompt } = buildGroundedPrompts(
    budgetContext,
    userQuestion,
    lang
  );

  const response = await cachedEngine.chat.completions.create({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.25,
    top_p: 0.85,
    repetition_penalty: 1.18,
    max_tokens: 185,
  });

  const rawText = response.choices?.[0]?.message?.content;
  return validateLocalLlmOutput(rawText, lang);
}

/**
 * Strictly validates that an Ollama endpoint is loopback-only (localhost / 127.0.0.1 / ::1)
 * so financial data can NEVER leave the user's device.
 */
export function validateLocalOllamaUrl(rawUrl: string, lang: LanguageCode): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      lang === 'da'
        ? 'Ugyldig lokal URL. Brug f.eks. http://localhost:11434'
        : 'Invalid local URL. Use e.g. http://localhost:11434'
    );
  }

  const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      lang === 'da'
        ? 'Blokeret af privatlivspolitik: Kun lokal localhost / 127.0.0.1 er tilladt.'
        : 'Blocked by privacy policy: Only local localhost / 127.0.0.1 endpoints are allowed.'
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      lang === 'da'
        ? 'Kun http://localhost er understøttet til lokal Ollama.'
        : 'Only http://localhost is supported for local Ollama.'
    );
  }

  return `${parsed.protocol}//${parsed.host}`;
}

export interface OllamaConnectionResult {
  ok: boolean;
  models: string[];
  normalizedUrl?: string;
  error?: string;
  errorKind?: 'invalid_url' | 'http' | 'network_or_cors' | 'timeout';
}

export async function testOllamaConnection(
  rawUrl: string,
  lang: LanguageCode
): Promise<OllamaConnectionResult> {
  let cleanUrl: string;
  try {
    cleanUrl = validateLocalOllamaUrl(rawUrl, lang);
  } catch (err) {
    return {
      ok: false,
      models: [],
      error: err instanceof Error ? err.message : String(err),
      errorKind: 'invalid_url',
    };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${cleanUrl}/api/tags`, {
      method: 'GET',
      signal: controller.signal,
    });
    window.clearTimeout(timeout);

    if (!res.ok) {
      return {
        ok: false,
        models: [],
        normalizedUrl: cleanUrl,
        errorKind: 'http',
        error:
          lang === 'da'
            ? `Lokal Ollama på ${cleanUrl} svarede med HTTP ${res.status}.`
            : `Local Ollama at ${cleanUrl} returned HTTP ${res.status}.`,
      };
    }

    const data = (await res.json()) as {
      models?: Array<{ name?: string; model?: string }>;
    };
    const models = Array.from(
      new Set(
        (data.models ?? [])
          .map((m) => (m.name || m.model || '').trim())
          .filter((name): name is string => Boolean(name))
      )
    );

    return { ok: true, models, normalizedUrl: cleanUrl };
  } catch (err) {
    window.clearTimeout(timeout);
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    if (isTimeout) {
      return {
        ok: false,
        models: [],
        normalizedUrl: cleanUrl,
        errorKind: 'timeout',
        error:
          lang === 'da'
            ? `Forbindelsen til ${cleanUrl} fik timeout. Kontrollér at Ollama kører lokalt og lytter på adressen.`
            : `Connection to ${cleanUrl} timed out. Check that Ollama is running locally and listening on this address.`,
      };
    }
    return {
      ok: false,
      models: [],
      normalizedUrl: cleanUrl,
      errorKind: 'network_or_cors',
      error:
        lang === 'da'
          ? `Kunne ikke forbinde til ${cleanUrl} (forbindelse afvist eller blokeret af CORS). Start Ollama lokalt med CORS aktiveret:`
          : `Could not reach ${cleanUrl} (connection refused or blocked by CORS). Start Ollama locally with CORS enabled:`,
    };
  }
}

export async function runOllamaAnalysis(
  rawUrl: string,
  modelName: string,
  budgetContext: string,
  userQuestion: string,
  lang: LanguageCode,
  timeoutMs = 30000
): Promise<LocalLlmSummaryResult> {
  const cleanUrl = validateLocalOllamaUrl(rawUrl, lang);
  const targetModel = modelName.trim();
  if (!targetModel) {
    throw new Error(
      lang === 'da'
        ? 'Ingen Ollama-model er valgt.'
        : 'No Ollama model is selected.'
    );
  }

  const { systemPrompt, userPrompt } = buildGroundedPrompts(
    budgetContext,
    userQuestion,
    lang
  );

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${cleanUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: targetModel,
        stream: false,
        options: {
          temperature: 0.2,
          top_p: 0.85,
          repeat_penalty: 1.18,
          num_predict: 185,
        },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
  } catch (err) {
    window.clearTimeout(timeout);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        lang === 'da'
          ? `Ollama (${targetModel}) svarede ikke inden for ${Math.round(timeoutMs / 1000)} sek.`
          : `Ollama (${targetModel}) did not respond within ${Math.round(timeoutMs / 1000)}s.`
      );
    }
    throw new Error(
      lang === 'da'
        ? `Kunne ikke nå Ollama på ${cleanUrl} (tjek at Ollama kører med OLLAMA_ORIGINS="*" ollama serve).`
        : `Could not reach Ollama at ${cleanUrl} (ensure Ollama is running with OLLAMA_ORIGINS="*" ollama serve).`
    );
  } finally {
    window.clearTimeout(timeout);
  }

  if (!res.ok) {
    throw new Error(
      lang === 'da'
        ? `Ollama svarede med fejl (HTTP ${res.status}) for modellen "${targetModel}".`
        : `Ollama returned an error (HTTP ${res.status}) for model "${targetModel}".`
    );
  }

  const data = (await res.json()) as {
    message?: { content?: string };
  };
  return validateLocalLlmOutput(data.message?.content, lang);
}
