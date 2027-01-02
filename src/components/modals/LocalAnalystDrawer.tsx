import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Play,
  RotateCcw,
  Send,
  Server,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../../types/budget';
import {
  AnalystProposal,
  LocalAnalysisResult,
  SimulationPreview,
  analyzeBudgetLocally,
  buildCompactBudgetContextForLlm,
  getAmbientStarterPrompts,
  simulateAnalystProposals,
} from '../../utils/localAnalystEngine';
import {
  LocalEngineMode,
  OllamaConnectionResult,
  WEBLLM_MODELS,
  WebLlmLoadProgress,
  deleteWebLlmModelFromCache,
  getCachedWebLlmModelIds,
  getLoadedWebLlmModelId,
  getWebLlmModelOption,
  isWebGpuSupported,
  loadWebLlmModel,
  runOllamaAnalysis,
  runWebLlmAnalysis,
  testOllamaConnection,
} from '../../utils/localLlmService';
import { isVatAndTaxEnabled } from '../../utils/calculations';
import { formatMoney, formatPercent } from '../../utils/format';
import { getModeLabel, getMonthShortNames } from '../../utils/i18n';

interface LocalAnalystDrawerProps {
  isOpen: boolean;
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  initialPrompt?: { id: number; text: string } | null;
  /** Optional trigger counter to open directly on the Local AI Settings sub-view */
  openAiSettingsTrigger?: number;
  canRevertLastApply?: boolean;
  onClose: () => void;
  onApplyProposals: (proposals: AnalystProposal[]) => void;
  onRevertAppliedProposals?: () => void;
  onAssistantStatusChange?: (status: {
    modeBadge: string;
    isLlmActive: boolean;
  }) => void;
}

interface AnalystTurn {
  id: string;
  question: string;
  timestamp: string;
  engineSource: 'deterministic' | 'llm' | 'scope';
  engineLabel: string;
  llmModelName?: string;
  analysis: LocalAnalysisResult;
  llmCommentary?: string;
  llmNote?: string;
  selectedIds: string[];
  showSimulation: boolean;
  applied: boolean;
  appliedSimulation?: SimulationPreview;
}

const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
const OLLAMA_URL_STORAGE_KEY = 'maybee_ollama_url';
const OLLAMA_MODEL_STORAGE_KEY = 'maybee_ollama_model';
const OLLAMA_CORS_COMMAND = 'OLLAMA_ORIGINS="*" ollama serve';

function readStoredString(key: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  try {
    const val = window.localStorage.getItem(key);
    return val && val.trim().length > 0 ? val : fallback;
  } catch {
    return fallback;
  }
}

export const LocalAnalystDrawer: React.FC<LocalAnalystDrawerProps> = ({
  isOpen,
  workspace,
  language,
  currency,
  eurRate,
  initialPrompt = null,
  openAiSettingsTrigger = 0,
  canRevertLastApply = false,
  onClose,
  onApplyProposals,
  onRevertAppliedProposals,
  onAssistantStatusChange,
}) => {
  const da = language === 'da';
  const vatEnabled = isVatAndTaxEnabled(workspace);
  const monthShort = getMonthShortNames(language);
  const quickPrompts = useMemo(
    () => getAmbientStarterPrompts(workspace, language, currency, eurRate).slice(0, 3),
    [workspace, language, currency, eurRate]
  );

  // Local assistant mode & settings panel state
  const [engineMode, setEngineMode] = useState<LocalEngineMode>('deterministic');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [advancedOllamaOpen, setAdvancedOllamaOpen] = useState(false);
  const [composerDownloadNudge, setComposerDownloadNudge] = useState(false);
  const lastAiSettingsTriggerRef = useRef(openAiSettingsTrigger);

  useEffect(() => {
    if (isOpen && openAiSettingsTrigger > lastAiSettingsTriggerRef.current) {
      lastAiSettingsTriggerRef.current = openAiSettingsTrigger;
      setSettingsOpen(true);
    }
  }, [isOpen, openAiSettingsTrigger]);

  // WebLLM (WebGPU) state
  const webGpuAvailable = useMemo(() => isWebGpuSupported(), []);
  const [selectedWebLlmModel, setSelectedWebLlmModel] = useState<string>(
    WEBLLM_MODELS[0].id
  );
  const [loadedWebLlmModel, setLoadedWebLlmModel] = useState<string | null>(() =>
    getLoadedWebLlmModelId()
  );
  const [cachedWebLlmModels, setCachedWebLlmModels] = useState<string[]>(() => {
    const loaded = getLoadedWebLlmModelId();
    return loaded ? [loaded] : [];
  });
  const [webLlmLoading, setWebLlmLoading] = useState(false);
  const [webLlmDeleting, setWebLlmDeleting] = useState(false);
  const [webLlmProgress, setWebLlmProgress] = useState<WebLlmLoadProgress | null>(null);
  const [webLlmError, setWebLlmError] = useState<string | null>(null);

  // Local Ollama (localhost-only) state — endpoint & selected model persisted in localStorage
  const [ollamaUrl, setOllamaUrl] = useState<string>(() =>
    readStoredString(OLLAMA_URL_STORAGE_KEY, DEFAULT_OLLAMA_URL)
  );
  const [ollamaModel, setOllamaModel] = useState<string>(() =>
    readStoredString(OLLAMA_MODEL_STORAGE_KEY, '')
  );
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [ollamaStatus, setOllamaStatus] = useState<'idle' | 'testing' | 'connected' | 'error'>(
    'idle'
  );
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [ollamaErrorKind, setOllamaErrorKind] = useState<
    OllamaConnectionResult['errorKind'] | null
  >(null);
  const [copiedCorsCmd, setCopiedCorsCmd] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        OLLAMA_URL_STORAGE_KEY,
        ollamaUrl.trim() || DEFAULT_OLLAMA_URL
      );
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [ollamaUrl]);

  useEffect(() => {
    try {
      if (ollamaModel.trim()) {
        window.localStorage.setItem(OLLAMA_MODEL_STORAGE_KEY, ollamaModel.trim());
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [ollamaModel]);

  // Conversation / analysis history
  const [turns, setTurns] = useState<AnalystTurn[]>([]);
  const [inputText, setInputText] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const prevWorkspaceIdRef = useRef(workspace.id);
  const lastHandledPromptIdRef = useRef<number | null>(null);

  // Auto-resize bottom prompt textarea smoothly as user types (up to max-h-36 / 144px)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [inputText, settingsOpen, isOpen]);

  // Reset history when switching active budget so recommendations always belong to current budget
  useEffect(() => {
    if (prevWorkspaceIdRef.current !== workspace.id) {
      prevWorkspaceIdRef.current = workspace.id;
      setTurns([]);
    }
  }, [workspace.id]);

  // Close drawer on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (turns.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turns.length]);

  // Detect models already downloaded & cached locally in browser storage
  useEffect(() => {
    if (!isOpen || !webGpuAvailable) return;
    let cancelled = false;
    void getCachedWebLlmModelIds().then((ids) => {
      if (cancelled) return;
      setCachedWebLlmModels((prev) => {
        const merged = new Set([...prev, ...ids]);
        const loaded = getLoadedWebLlmModelId();
        if (loaded) merged.add(loaded);
        return Array.from(merged);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, settingsOpen, webGpuAvailable]);

  const fmt = (valDkk: number, decimals = 0, signed = false) =>
    formatMoney(valDkk, currency, { eurRate, decimals, signed });

  const handleLoadWebLlm = async () => {
    const targetOption =
      getWebLlmModelOption(selectedWebLlmModel) ?? WEBLLM_MODELS[0];
    const isAlreadyCached = cachedWebLlmModels.includes(selectedWebLlmModel);

    // If already loaded in WebGPU memory, simply activate without reloading
    if (loadedWebLlmModel === selectedWebLlmModel) {
      setEngineMode('webllm');
      return;
    }

    setWebLlmError(null);
    setWebLlmLoading(true);
    setWebLlmProgress({
      progress: 0.01,
      text: isAlreadyCached
        ? da
          ? `Indlæser ${targetOption.shortName} fra lokal cache…`
          : `Loading ${targetOption.shortName} from local cache…`
        : da
        ? `Forbereder hentning af ${targetOption.shortName}…`
        : `Preparing download of ${targetOption.shortName}…`,
    });
    try {
      await loadWebLlmModel(
        selectedWebLlmModel,
        (info) => setWebLlmProgress(info),
        language
      );
      setLoadedWebLlmModel(selectedWebLlmModel);
      setCachedWebLlmModels((prev) =>
        prev.includes(selectedWebLlmModel) ? prev : [...prev, selectedWebLlmModel]
      );
      setEngineMode('webllm');
    } catch (err) {
      setWebLlmError(err instanceof Error ? err.message : String(err));
    } finally {
      setWebLlmLoading(false);
    }
  };

  const handleDeleteWebLlmCache = async () => {
    setWebLlmError(null);
    setWebLlmDeleting(true);
    try {
      await deleteWebLlmModelFromCache(selectedWebLlmModel);
      setCachedWebLlmModels((prev) =>
        prev.filter((id) => id !== selectedWebLlmModel)
      );
      if (loadedWebLlmModel === selectedWebLlmModel) {
        setLoadedWebLlmModel(null);
      }
      setWebLlmProgress(null);
      if (engineMode === 'webllm') setEngineMode('deterministic');
    } finally {
      setWebLlmDeleting(false);
    }
  };

  const handleTestOllama = async () => {
    setOllamaStatus('testing');
    setOllamaError(null);
    setOllamaErrorKind(null);
    const result = await testOllamaConnection(ollamaUrl, language);
    if (result.ok) {
      if (result.normalizedUrl && result.normalizedUrl !== ollamaUrl) {
        setOllamaUrl(result.normalizedUrl);
      }
      setOllamaStatus('connected');
      setOllamaModels(result.models);
      if (result.models.length > 0) {
        if (!ollamaModel || !result.models.includes(ollamaModel)) {
          setOllamaModel(result.models[0]);
        }
        setEngineMode('ollama');
      } else {
        setOllamaModel('');
        if (engineMode === 'ollama') setEngineMode('deterministic');
      }
    } else {
      setOllamaStatus('error');
      setOllamaModels([]);
      setOllamaError(result.error ?? null);
      setOllamaErrorKind(result.errorKind ?? 'network_or_cors');
      if (engineMode === 'ollama') setEngineMode('deterministic');
    }
  };

  const handleCopyCorsCommand = async () => {
    try {
      await navigator.clipboard.writeText(OLLAMA_CORS_COMMAND);
      setCopiedCorsCmd(true);
      window.setTimeout(() => setCopiedCorsCmd(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const runPrompt = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isAnalyzing) return;

    setInputText('');
    setIsAnalyzing(true);

    // Step 1: Always run the instant deterministic math engine on the live workspace
    const analysis = analyzeBudgetLocally(
      workspace,
      question,
      language,
      currency,
      eurRate
    );

    let llmCommentary: string | undefined;
    let llmNote: string | undefined;
    let llmModelName: string | undefined;
    let engineSource: 'deterministic' | 'llm' | 'scope' = analysis.isOffTopic
      ? 'scope'
      : 'deterministic';
    let engineLabel = analysis.isOffTopic
      ? da
        ? 'Budgetafgrænsning'
        : 'Budget scope'
      : da
      ? 'Indbygget beregning · Lokal'
      : 'Built-in calculation · Local';

    // Step 2: Optionally augment with enhanced local AI on device (skip when off-topic)
    if (!analysis.isOffTopic && engineMode === 'webllm') {
      if (loadedWebLlmModel) {
        const activeMeta =
          getWebLlmModelOption(loadedWebLlmModel) ?? WEBLLM_MODELS[0];
        try {
          const context = buildCompactBudgetContextForLlm(
            workspace,
            language,
            currency,
            eurRate,
            analysis
          );
          const llmResult = await runWebLlmAnalysis(context, question, language);
          if (llmResult.ok) {
            llmCommentary = llmResult.text;
            llmModelName = activeMeta.shortName;
            engineSource = 'llm';
            engineLabel = da
              ? `${activeMeta.shortName} · Lokal`
              : `${activeMeta.shortName} · Local`;
          }
          // Clean fallback: if quality validation fails (empty/loops/broken Danish),
          // show only the crisp deterministic analysis without garbled text.
        } catch (err) {
          llmNote =
            err instanceof Error
              ? err.message
              : da
              ? `${activeMeta.shortName} svarede ikke — viser indbygget beregning.`
              : `${activeMeta.shortName} did not respond — showing built-in calculation.`;
        }
      } else {
        const targetMeta =
          getWebLlmModelOption(selectedWebLlmModel) ?? WEBLLM_MODELS[0];
        const isCachedOnly = cachedWebLlmModels.includes(selectedWebLlmModel);
        llmNote = isCachedOnly
          ? da
            ? `${targetMeta.shortName} er hentet på enheden, men ikke indlæst endnu — viser indbygget beregning. Åbn AI-indstillinger for at aktivere den.`
            : `${targetMeta.shortName} is cached on your device but not loaded yet — showing built-in calculation. Open AI Settings to activate it.`
          : da
          ? `${targetMeta.shortName} er ikke hentet endnu — viser indbygget beregning. Åbn AI-indstillinger for at hente modellen.`
          : `${targetMeta.shortName} has not been downloaded yet — showing built-in calculation. Open AI Settings to download the model.`;
      }
    } else if (!analysis.isOffTopic && engineMode === 'ollama') {
      const targetOllamaModel = ollamaModel.trim();
      if (!targetOllamaModel) {
        llmNote = da
          ? 'Ingen Ollama-model er valgt — viser indbygget beregning.'
          : 'No Ollama model is selected — showing built-in calculation.';
      } else {
        try {
          const context = buildCompactBudgetContextForLlm(
            workspace,
            language,
            currency,
            eurRate,
            analysis
          );
          const llmResult = await runOllamaAnalysis(
            ollamaUrl,
            targetOllamaModel,
            context,
            question,
            language
          );
          if (llmResult.ok) {
            llmCommentary = llmResult.text;
            llmModelName = `Ollama · ${targetOllamaModel}`;
            engineSource = 'llm';
            engineLabel = da
              ? `Ollama · ${targetOllamaModel} (Lokal)`
              : `Ollama · ${targetOllamaModel} (Local)`;
          } else {
            // Clean fallback: omit garbled/looping local LLM output and keep deterministic view.
            llmNote = da
              ? `Ollama (${targetOllamaModel}) gav ikke et brugbart resumé — viser indbygget beregning.`
              : `Ollama (${targetOllamaModel}) did not return a usable summary — showing built-in calculation.`;
          }
        } catch (err) {
          llmNote =
            err instanceof Error
              ? `${err.message} ${da ? 'Viser indbygget beregning.' : 'Showing built-in calculation.'}`
              : da
              ? 'Kunne ikke nå din lokale Ollama-adresse — viser indbygget beregning.'
              : 'Could not reach your local Ollama address — showing built-in calculation.';
        }
      }
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    const newTurn: AnalystTurn = {
      id: `turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      question,
      timestamp: `${hh}:${mm}`,
      engineSource,
      engineLabel,
      llmModelName,
      analysis,
      llmCommentary,
      llmNote,
      selectedIds: analysis.proposals.map((p) => p.id),
      showSimulation: analysis.proposals.length > 0,
      applied: false,
    };

    setTurns((prev) => [...prev, newTurn]);
    setIsAnalyzing(false);
  };

  // Automatically execute prompt triggered from the ambient workspace strip
  useEffect(() => {
    if (!isOpen || !initialPrompt) return;
    if (lastHandledPromptIdRef.current === initialPrompt.id) return;
    lastHandledPromptIdRef.current = initialPrompt.id;
    setSettingsOpen(false);
    void runPrompt(initialPrompt.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPrompt]);

  const toggleProposalSelection = (turnId: string, proposalId: string) => {
    setTurns((prev) =>
      prev.map((turn) => {
        if (turn.id !== turnId) return turn;
        const exists = turn.selectedIds.includes(proposalId);
        return {
          ...turn,
          selectedIds: exists
            ? turn.selectedIds.filter((id) => id !== proposalId)
            : [...turn.selectedIds, proposalId],
        };
      })
    );
  };

  const toggleSimulationPreview = (turnId: string) => {
    setTurns((prev) =>
      prev.map((turn) =>
        turn.id === turnId
          ? { ...turn, showSimulation: !turn.showSimulation }
          : turn
      )
    );
  };

  const handleApplyTurnProposals = (turn: AnalystTurn) => {
    const selected = turn.analysis.proposals.filter((p) =>
      turn.selectedIds.includes(p.id)
    );
    if (selected.length === 0) return;
    const frozenPreview = simulateAnalystProposals(workspace, selected);
    onApplyProposals(selected);
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turn.id
          ? { ...t, applied: true, appliedSimulation: frozenPreview }
          : t
      )
    );
  };

  const handleResetTurn = (turn: AnalystTurn) => {
    if (turn.applied) {
      if (canRevertLastApply && onRevertAppliedProposals) {
        onRevertAppliedProposals();
      }
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turn.id
            ? {
                ...t,
                applied: false,
                appliedSimulation: undefined,
                selectedIds: t.analysis.proposals.map((p) => p.id),
              }
            : t
        )
      );
      return;
    }

    const allIds = turn.analysis.proposals.map((p) => p.id);
    const hasChangesFromAll = turn.selectedIds.length !== allIds.length;
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turn.id
          ? {
              ...t,
              selectedIds: hasChangesFromAll ? allIds : [],
            }
          : t
      )
    );
  };

  const isEnhancedSelected = engineMode === 'webllm' || engineMode === 'ollama';
  const isEnhancedReady =
    (engineMode === 'webllm' && Boolean(loadedWebLlmModel)) ||
    (engineMode === 'ollama' && ollamaStatus === 'connected');
  const selectedWebLlmMeta =
    WEBLLM_MODELS.find((m) => m.id === selectedWebLlmModel) ?? WEBLLM_MODELS[0];
  const loadedWebLlmMeta = getWebLlmModelOption(loadedWebLlmModel);
  const isSelectedModelLoaded = loadedWebLlmModel === selectedWebLlmModel;
  const isSelectedModelDownloaded =
    isSelectedModelLoaded || cachedWebLlmModels.includes(selectedWebLlmModel);
  const selectedModelSizeLabel = da
    ? selectedWebLlmMeta.sizeLabelDa
    : selectedWebLlmMeta.sizeLabel;

  // Determine which assistant will actively answer the next prompt
  const isOllamaReady =
    ollamaStatus === 'connected' &&
    ollamaModels.length > 0 &&
    Boolean(ollamaModel.trim());

  const activeLlmName =
    engineMode === 'webllm' && loadedWebLlmMeta
      ? loadedWebLlmMeta.shortName
      : engineMode === 'ollama' && isOllamaReady
      ? `Ollama · ${ollamaModel}`
      : null;

  const activeLlmFullLabel =
    engineMode === 'webllm' && loadedWebLlmMeta
      ? da
        ? `${loadedWebLlmMeta.shortName} · Lokal`
        : `${loadedWebLlmMeta.shortName} · Local`
      : engineMode === 'ollama' && isOllamaReady
      ? da
        ? `Ollama · ${ollamaModel} (Lokal)`
        : `Ollama · ${ollamaModel} (Local)`
      : null;

  // Sync compact active-mode badge up to TopNav & AmbientAssistantStrip
  useEffect(() => {
    if (!onAssistantStatusChange) return;
    if (engineMode === 'ollama' && isOllamaReady) {
      onAssistantStatusChange({ modeBadge: 'Ollama', isLlmActive: true });
    } else if (engineMode === 'webllm' && loadedWebLlmMeta) {
      const short = loadedWebLlmMeta.shortName;
      const compactBadge = short.startsWith('Gemma 4')
        ? 'Gemma 4'
        : short.startsWith('Qwen 2.5')
        ? 'Qwen 2.5'
        : short.startsWith('Llama 3.2')
        ? 'Llama 3.2'
        : short;
      onAssistantStatusChange({ modeBadge: compactBadge, isLlmActive: true });
    } else {
      onAssistantStatusChange({ modeBadge: 'Standard', isLlmActive: false });
    }
  }, [engineMode, isOllamaReady, loadedWebLlmMeta, onAssistantStatusChange]);

  // Clear download nudge automatically once a model is downloaded or settings open
  useEffect(() => {
    if (isSelectedModelDownloaded || settingsOpen) {
      setComposerDownloadNudge(false);
    }
  }, [isSelectedModelDownloaded, settingsOpen]);

  const handleSelectBuiltInFromComposer = () => {
    setComposerDownloadNudge(false);
    setEngineMode('deterministic');
  };

  const handleSelectLocalModelFromComposer = () => {
    if (isSelectedModelLoaded) {
      setComposerDownloadNudge(false);
      setEngineMode('webllm');
      return;
    }
    if (isSelectedModelDownloaded) {
      setComposerDownloadNudge(false);
      void handleLoadWebLlm();
      return;
    }
    setComposerDownloadNudge(true);
  };

  const handleSelectOllamaFromComposer = () => {
    if (!isOllamaReady) return;
    setComposerDownloadNudge(false);
    setEngineMode('ollama');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={da ? 'Budgetassistent' : 'Budget Assistant'}
        >
          {/* Subtle Backdrop — preserves budget context visibility beside the drawer */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0F172A]/10 dark:bg-black/40"
          />

          {/* Right Slide-Over Panel */}
          <motion.aside
            initial={{ x: 40, opacity: 0.9 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0.9 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[520px] h-full bg-[#FFFFFF] dark:bg-[#111827] border-l border-[#E2E8F0] dark:border-[#1E293B] shadow-[-8px_0_24px_rgba(15,23,42,0.08)] flex flex-col"
          >
            {/* Header with strict local privacy assurance */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F172A] dark:text-[#F1F5F9]">
                    {da ? 'Budgetassistent' : 'Budget Assistant'}
                  </h2>
                  <div className="mt-1 flex items-center gap-1.5 text-[12px] font-medium text-[#059669] dark:text-[#34D399]">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {da
                        ? 'Beregnes lokalt på din enhed'
                        : 'Calculated locally on your device'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={da ? 'Luk budgetassistent' : 'Close budget assistant'}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-[#E2E8F0] dark:border-[#1E293B] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Active Budget Context + Clickable Active Assistant Mode Pill */}
              <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8] min-w-0">
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate max-w-[165px]">
                    {workspace.workspaceName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{getModeLabel(workspace.mode, language)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular">{workspace.annualPlan.year}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setSettingsOpen((o) => !o)}
                  title={
                    da
                      ? 'Åbn AI-indstillinger og skift assistent'
                      : 'Open AI Settings and switch assistant'
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                    activeLlmName
                      ? 'border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399] hover:bg-[#D1FAE5]/70 dark:hover:bg-[#0B3D2E]/70'
                      : settingsOpen
                      ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]'
                      : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#334155] dark:text-[#CBD5E1] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <Settings className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[230px]">
                    {activeLlmFullLabel
                      ? da
                        ? `Assistent: ${activeLlmFullLabel}`
                        : `Assistant: ${activeLlmFullLabel}`
                      : da
                      ? 'Assistent: Hurtig beregning'
                      : 'Assistant: Fast calculation'}
                  </span>
                </button>
              </div>
            </div>

            {settingsOpen ? (
              <>
                {/* Plain-Language AI Settings View */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-[#F8FAFC] dark:bg-[#0B1120]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(false)}
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>
                        {da ? 'Tilbage til assistent' : 'Back to assistant'}
                      </span>
                    </button>
                    <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {da ? '100% lokalt på din enhed' : '100% on your device'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {da ? 'AI-indstillinger' : 'AI Settings'}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                      {da
                        ? 'Vælg hvordan Budgetassistenten skal hjælpe dig. Begge muligheder holder dine budgettal privat på din egen enhed.'
                        : 'Choose how the Budget Assistant helps you. Both options keep your budget numbers private on your own device.'}
                    </p>
                  </div>

                  {/* Option 1: Fast Local Calculation (Default) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setEngineMode('deterministic')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setEngineMode('deterministic');
                      }
                    }}
                    className={`p-4 rounded-lg border bg-[#FFFFFF] dark:bg-[#111827] transition-colors cursor-pointer ${
                      engineMode === 'deterministic'
                        ? 'border-[#0F172A] dark:border-[#94A3B8]'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                            engineMode === 'deterministic'
                              ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120]'
                              : 'border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827]'
                          }`}
                        >
                          {engineMode === 'deterministic' && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#FFFFFF] dark:bg-[#111827]" />
                          )}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {da
                                ? 'Hurtig lokal beregning (Standard)'
                                : 'Fast local calculation (Default)'}
                            </span>
                            <span className="text-[10.5px] font-medium text-[#059669] dark:text-[#34D399]">
                              · {da ? 'Anbefalet' : 'Recommended'}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                            {da
                              ? 'Anbefalet til præcis og gennemskuelig budgetanalyse uden download. Forklarer grundlag, beregning og næste skridt direkte ud fra dine tal.'
                              : 'Recommended for accurate, transparent budget analysis with zero download. Explains rationale, exact formula, and next steps directly from your numbers.'}
                          </p>
                        </div>
                      </div>
                      {engineMode === 'deterministic' && (
                        <span className="text-[11px] font-medium text-[#059669] dark:text-[#34D399] whitespace-nowrap shrink-0">
                          {da ? 'Aktiv' : 'Active'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Option 2: Enhanced Local AI (Optional) */}
                  <div
                    className={`p-4 rounded-lg border bg-[#FFFFFF] dark:bg-[#111827] space-y-3.5 transition-colors overflow-hidden min-w-0 ${
                      isEnhancedSelected
                        ? 'border-[#0F172A] dark:border-[#94A3B8]'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (!isEnhancedSelected) {
                          setEngineMode('webllm');
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (!isEnhancedSelected) setEngineMode('webllm');
                        }
                      }}
                      className="flex items-start justify-between gap-3 cursor-pointer min-w-0"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                            isEnhancedSelected
                              ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120]'
                              : 'border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827]'
                          }`}
                        >
                          {isEnhancedSelected && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#FFFFFF] dark:bg-[#111827]" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {da
                                ? 'Udvidet lokal AI (Valgfri)'
                                : 'Enhanced local AI (Optional)'}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${
                                selectedWebLlmMeta.notRecommendedForDanish
                                  ? 'border-[#FDE68A] dark:border-[#6B4214] bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24]'
                                  : selectedWebLlmMeta.recommended
                                  ? 'border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399]'
                                  : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#334155] dark:text-[#CBD5E1]'
                              }`}
                            >
                              {da
                                ? selectedWebLlmMeta.badgeDa
                                : selectedWebLlmMeta.badgeEn}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                            {da
                              ? 'Valgfri lokal sprogmodel, der opsummerer dine beregnede forslag direkte på din enhed uden at sende budgetdata til eksterne servere.'
                              : 'Optional local language model that summarizes your calculated proposals directly on your device without sending budget data to external servers.'}
                          </p>
                        </div>
                      </div>

                      {/* Distinct Active vs. Standby vs. Downloading vs. Not Downloaded status */}
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap shrink-0 tabular ${
                          webLlmLoading
                            ? 'text-[#334155] dark:text-[#CBD5E1]'
                            : isEnhancedSelected && isEnhancedReady
                            ? 'text-[#059669] dark:text-[#34D399]'
                            : isSelectedModelDownloaded || ollamaStatus === 'connected'
                            ? 'text-[#059669] dark:text-[#34D399]'
                            : 'text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        {webLlmLoading
                          ? da
                            ? 'Henter…'
                            : 'Downloading…'
                          : isEnhancedSelected && isEnhancedReady
                          ? da
                            ? 'Aktiv'
                            : 'Active'
                          : isSelectedModelDownloaded || ollamaStatus === 'connected'
                          ? da
                            ? 'Hentet · Klar'
                            : 'Downloaded · Ready'
                          : da
                          ? 'Ikke hentet'
                          : 'Not downloaded'}
                      </span>
                    </div>

                    {/* Local model status, full-width selector & actions */}
                    <div className="pl-6 space-y-2.5 min-w-0">
                      {webGpuAvailable ? (
                        <>
                          {/* Installed / Model identity bar */}
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                                {selectedWebLlmMeta.shortName}
                              </span>
                              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular whitespace-nowrap">
                                {selectedModelSizeLabel}
                              </span>
                            </div>

                            {webLlmLoading ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap tabular">
                                {da
                                  ? `Henter ${selectedWebLlmMeta.shortName}…`
                                  : `Downloading ${selectedWebLlmMeta.shortName}…`}
                              </span>
                            ) : isSelectedModelDownloaded ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[11px] font-medium text-[#065F46] dark:text-[#34D399] whitespace-nowrap">
                                <Check className="w-3 h-3 shrink-0" />
                                <span>
                                  {da ? 'Hentet på enhed' : 'Cached on device'}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                                {da ? 'Ikke hentet' : 'Not downloaded'}
                              </span>
                            )}
                          </div>

                          {/* Full-width model selector (zero clipping on "Gemma 4 E2B") */}
                          <div className="w-full min-w-0">
                            <select
                              aria-label={da ? 'Vælg lokal model' : 'Select local model'}
                              value={selectedWebLlmModel}
                              onChange={(e) => setSelectedWebLlmModel(e.target.value)}
                              disabled={webLlmLoading || webLlmDeleting}
                              className="w-full h-9 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                            >
                              {WEBLLM_MODELS.map((m) => {
                                const cached =
                                  loadedWebLlmModel === m.id ||
                                  cachedWebLlmModels.includes(m.id);
                                const sz = da ? m.sizeLabelDa : m.sizeLabel;
                                const lbl = da && m.labelDa ? m.labelDa : m.label;
                                const statusTag = cached
                                  ? da
                                    ? ' · Hentet'
                                    : ' · Cached'
                                  : '';
                                return (
                                  <option key={m.id} value={m.id}>
                                    {lbl} ({sz}){statusTag}
                                  </option>
                                );
                              })}
                            </select>
                          </div>

                          {/* Action buttons tailored to exact model state */}
                          <div className="flex flex-wrap items-center gap-2">
                            {isSelectedModelDownloaded ? (
                              <>
                                {!(isSelectedModelLoaded && engineMode === 'webllm') && (
                                  <button
                                    type="button"
                                    onClick={handleLoadWebLlm}
                                    disabled={webLlmLoading || webLlmDeleting}
                                    className="h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-45 whitespace-nowrap shrink-0"
                                  >
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      {webLlmLoading
                                        ? da
                                          ? `Indlæser ${selectedWebLlmMeta.shortName}…`
                                          : `Loading ${selectedWebLlmMeta.shortName}…`
                                        : da
                                        ? `Aktivér ${selectedWebLlmMeta.shortName}`
                                        : `Activate ${selectedWebLlmMeta.shortName}`}
                                    </span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={handleDeleteWebLlmCache}
                                  disabled={webLlmLoading || webLlmDeleting}
                                  className="h-8 px-3 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 disabled:opacity-45 whitespace-nowrap shrink-0"
                                >
                                  {webLlmDeleting
                                    ? da
                                      ? 'Frigør plads…'
                                      : 'Freeing space…'
                                    : da
                                    ? 'Frigør plads / Slet cache'
                                    : 'Free space / Delete cache'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={handleLoadWebLlm}
                                disabled={webLlmLoading}
                                className="h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-45 whitespace-nowrap shrink-0"
                              >
                                <Download className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {webLlmLoading
                                    ? da
                                      ? `Henter ${selectedWebLlmMeta.shortName}…`
                                      : `Downloading ${selectedWebLlmMeta.shortName}…`
                                    : da
                                    ? `Hent ${selectedWebLlmMeta.shortName} (${selectedModelSizeLabel})`
                                    : `Download ${selectedWebLlmMeta.shortName} (${selectedModelSizeLabel})`}
                                </span>
                              </button>
                            )}
                          </div>

                          {selectedWebLlmMeta && (
                            <p
                              className={`text-[11px] leading-relaxed ${
                                selectedWebLlmMeta.notRecommendedForDanish
                                  ? 'text-[#B45309] dark:text-[#FBBF24] bg-[#FFFBEB] dark:bg-[#38230A]/55 border border-[#FDE68A] dark:border-[#6B4214] rounded px-2.5 py-1.5'
                                  : 'text-[#64748B] dark:text-[#94A3B8]'
                              }`}
                            >
                              {da ? selectedWebLlmMeta.noteDa : selectedWebLlmMeta.noteEn}
                            </p>
                          )}

                          {webLlmLoading && webLlmProgress && (
                            <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                                  {da
                                    ? `Henter ${selectedWebLlmMeta.shortName}…`
                                    : `Downloading ${selectedWebLlmMeta.shortName}…`}
                                </span>
                                <span className="tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9] shrink-0">
                                  {Math.round(webLlmProgress.progress * 100)}%
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-[#E2E8F0] dark:bg-[#1E293B] rounded-sm overflow-hidden">
                                <div
                                  className="h-full bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] transition-all duration-150"
                                  style={{
                                    width: `${Math.round(
                                      webLlmProgress.progress * 100
                                    )}%`,
                                  }}
                                />
                              </div>
                              {webLlmProgress.text && (
                                <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                  {webLlmProgress.text}
                                </p>
                              )}
                            </div>
                          )}

                          {isSelectedModelDownloaded && !webLlmLoading && (
                            <div className="text-[11px] text-[#059669] dark:text-[#34D399] flex items-center gap-1.5">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {isSelectedModelLoaded && engineMode === 'webllm'
                                  ? da
                                    ? `${selectedWebLlmMeta.shortName} er hentet på enheden og besvarer nu dine budgetspørgsmål lokalt.`
                                    : `${selectedWebLlmMeta.shortName} is cached on your device and actively answering locally.`
                                  : da
                                  ? `${selectedWebLlmMeta.shortName} er gemt lokalt på din enhed (standby). Klik "Aktivér ${selectedWebLlmMeta.shortName}" for at bruge den.`
                                  : `${selectedWebLlmMeta.shortName} is stored locally on your device (standby). Click "Activate ${selectedWebLlmMeta.shortName}" to use it.`}
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                          {da
                            ? 'Denne browser understøtter ikke direkte download af lokal AI-model. Brug "Hurtig lokal beregning" ovenfor, eller tilslut en egen lokal adresse under Avanceret.'
                            : 'This browser does not support direct in-browser AI downloads. Use "Fast local calculation" above, or connect a custom local address under Advanced.'}
                        </p>
                      )}

                      {webLlmError && (
                        <div className="text-[11px] text-[#BE123C] dark:text-[#FB7185] bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] rounded px-2.5 py-1.5">
                          {webLlmError}
                        </div>
                      )}

                      {/* Collapsed Advanced Toggle for Custom Local Address (Ollama) */}
                      <div className="pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setAdvancedOllamaOpen((o) => !o)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors"
                          >
                            {advancedOllamaOpen ? (
                              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>
                              {da
                                ? 'Avanceret: Forbind til egen lokal adresse (Ollama)'
                                : 'Advanced: Connect to custom local address (Ollama)'}
                            </span>
                          </button>
                          {ollamaStatus === 'connected' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[10.5px] font-medium text-[#065F46] dark:text-[#34D399] tabular whitespace-nowrap">
                              <Check className="w-3 h-3 shrink-0" />
                              <span>
                                {da
                                  ? `Forbundet · ${ollamaModels.length} ${
                                      ollamaModels.length === 1 ? 'model' : 'modeller'
                                    }`
                                  : `Connected · ${ollamaModels.length} ${
                                      ollamaModels.length === 1 ? 'model' : 'models'
                                    }`}
                              </span>
                            </span>
                          )}
                        </div>

                        {advancedOllamaOpen && (
                          <div className="mt-2.5 p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
                            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                              {da
                                ? 'Forbind direkte til en lokal Ollama-instans på din egen computer. Dine budgettal sendes udelukkende til localhost.'
                                : 'Connect directly to a local Ollama instance on your own computer. Your budget figures stay strictly on localhost.'}
                            </p>

                            {/* Endpoint input + Test forbindelse */}
                            <div className="space-y-1.5">
                              <label
                                htmlFor="ollama-url-input"
                                className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]"
                              >
                                {da ? 'Lokal Ollama-adresse' : 'Local Ollama endpoint'}
                              </label>
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full min-w-0">
                                <input
                                  id="ollama-url-input"
                                  type="text"
                                  value={ollamaUrl}
                                  onChange={(e) => {
                                    setOllamaUrl(e.target.value);
                                    if (ollamaStatus !== 'idle') {
                                      setOllamaStatus('idle');
                                      setOllamaError(null);
                                      setOllamaErrorKind(null);
                                      if (engineMode === 'ollama') {
                                        setEngineMode('deterministic');
                                      }
                                    }
                                  }}
                                  placeholder={DEFAULT_OLLAMA_URL}
                                  className="flex-1 min-w-0 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                                />
                                <button
                                  type="button"
                                  onClick={handleTestOllama}
                                  disabled={ollamaStatus === 'testing'}
                                  className="h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] disabled:opacity-55 transition-colors whitespace-nowrap shrink-0"
                                >
                                  <Server className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                                  <span>
                                    {ollamaStatus === 'testing'
                                      ? da
                                        ? 'Tester...'
                                        : 'Testing...'
                                      : da
                                      ? 'Test forbindelse'
                                      : 'Test connection'}
                                  </span>
                                </button>
                              </div>
                            </div>

                            {/* Connection success badge + auto-populated model dropdown */}
                            {ollamaStatus === 'connected' && (
                              <div className="space-y-2.5 pt-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[11px] font-medium text-[#065F46] dark:text-[#34D399] tabular">
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      {da
                                        ? `Forbundet · ${ollamaModels.length} ${
                                            ollamaModels.length === 1
                                              ? 'model'
                                              : 'modeller'
                                          } fundet`
                                        : `Connected · ${ollamaModels.length} ${
                                            ollamaModels.length === 1
                                              ? 'model'
                                              : 'models'
                                          } found`}
                                    </span>
                                  </span>

                                  {ollamaModels.length > 0 && (
                                    engineMode === 'ollama' ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded border border-[#A7F3D0] dark:border-[#14533E] bg-[#FFFFFF] dark:bg-[#111827] text-[10.5px] font-medium text-[#065F46] dark:text-[#34D399]">
                                        {da ? 'Aktiv' : 'Active'}
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setEngineMode('ollama')}
                                        className="h-7 px-2.5 inline-flex items-center rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
                                      >
                                        {da ? 'Brug Ollama-model' : 'Use Ollama model'}
                                      </button>
                                    )
                                  )}
                                </div>

                                {ollamaModels.length > 0 ? (
                                  <div className="space-y-1">
                                    <label
                                      htmlFor="ollama-model-select"
                                      className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]"
                                    >
                                      {da ? 'Installeret model' : 'Installed model'}
                                    </label>
                                    <select
                                      id="ollama-model-select"
                                      value={ollamaModel}
                                      onChange={(e) => {
                                        setOllamaModel(e.target.value);
                                        setEngineMode('ollama');
                                      }}
                                      className="w-full min-w-0 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                                    >
                                      {ollamaModels.map((name) => (
                                        <option key={name} value={name}>
                                          {name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ) : (
                                  <div className="p-2.5 rounded-md bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                                    <p className="leading-relaxed">
                                      {da
                                        ? 'Ollama kører, men der er ingen modeller installeret endnu. Hent f.eks. en dansk-venlig model i terminalen og klik "Test forbindelse" igen:'
                                        : 'Ollama is running, but no models are installed yet. Pull a model in your terminal and click "Test connection" again:'}
                                    </p>
                                    <code className="block px-2 py-1 rounded bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] font-mono text-[11px] text-[#0F172A] dark:text-[#F1F5F9]">
                                      ollama pull gemma4:e2b
                                    </code>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Clear inline failure guidance with CORS startup command */}
                            {ollamaStatus === 'error' && ollamaError && (
                              <div className="p-2.5 rounded-md bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] space-y-2 text-[11px] text-[#9F1239] dark:text-[#FB7185]">
                                <p className="leading-relaxed">{ollamaError}</p>
                                {(ollamaErrorKind === 'network_or_cors' ||
                                  ollamaErrorKind === 'timeout') && (
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#FFFFFF] dark:bg-[#111827] border border-[#FECDD3] dark:border-[#6B1D30]">
                                      <code className="font-mono text-[11px] text-[#0F172A] dark:text-[#F1F5F9] break-all select-all">
                                        {OLLAMA_CORS_COMMAND}
                                      </code>
                                      <button
                                        type="button"
                                        onClick={handleCopyCorsCommand}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[10.5px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] whitespace-nowrap shrink-0"
                                      >
                                        {copiedCorsCmd ? (
                                          <>
                                            <Check className="w-3 h-3 text-[#059669] dark:text-[#34D399]" />
                                            <span>{da ? 'Kopieret' : 'Copied'}</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3 h-3" />
                                            <span>{da ? 'Kopiér' : 'Copy'}</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                    <p className="text-[10.5px] text-[#881337] dark:text-[#FB7185] leading-relaxed">
                                      {da
                                        ? 'Browseren kræver CORS-tilladelse for at kalde localhost. Stop evt. en kørende Ollama-proces først, og start den med kommandoen ovenfor.'
                                        : 'Browsers require CORS headers to reach localhost. Quit any running Ollama instance first, then start it with the command above.'}
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}

                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                              {da
                                ? 'Kun lokale adresser på din egen computer (localhost / 127.0.0.1) tillades. Eksterne servere afvises automatisk.'
                                : 'Only local addresses on your own computer (localhost / 127.0.0.1) are allowed. External servers are automatically blocked.'}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Settings Footer */}
                <div className="px-5 py-3 bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                    {activeLlmFullLabel
                      ? da
                        ? `Aktiv: ${activeLlmFullLabel}`
                        : `Active: ${activeLlmFullLabel}`
                      : da
                      ? 'Aktiv: Hurtig lokal beregning'
                      : 'Active: Fast local calculation'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="h-8 px-4 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                  >
                    {da ? 'Færdig' : 'Done'}
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Main Scrollable Analysis Stream */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 bg-[#F8FAFC] dark:bg-[#0B1120]">
              {/* Quick Prompts Bar (full list when empty, compact row once an analysis is active) */}
              <section aria-label={da ? 'Hurtige analyser' : 'Quick analyses'}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Hurtige budgetspørgsmål' : 'Quick Diagnostic Prompts'}
                  </span>
                  {turns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTurns([])}
                      className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{da ? 'Ryd historik' : 'Clear'}</span>
                    </button>
                  )}
                </div>

                {turns.length === 0 ? (
                  <div className="space-y-1.5">
                    {quickPrompts.map((qp) => (
                      <button
                        key={qp.id}
                        type="button"
                        disabled={isAnalyzing}
                        onClick={() => runPrompt(qp.prompt)}
                        className="w-full text-left px-3 py-2.5 rounded-md bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors flex items-center justify-between gap-3 group"
                      >
                        <span className="text-[12px] text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                          {qp.prompt}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] group-hover:text-[#0F172A] dark:group-hover:text-[#F1F5F9] shrink-0 transition-colors" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quickPrompts.map((qp) => (
                      <button
                        key={qp.id}
                        type="button"
                        disabled={isAnalyzing}
                        onClick={() => runPrompt(qp.prompt)}
                        className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap tabular"
                      >
                        <span>{qp.label}</span>
                        <ArrowRight className="w-3 h-3 text-[#94A3B8] dark:text-[#64748B]" />
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Empty state hint */}
              {turns.length === 0 && (
                <div className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-4 text-[12px] text-[#475569] dark:text-[#94A3B8] space-y-1.5">
                  <p className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? `Udforsk "hvad nu hvis"-scenarier i "${workspace.workspaceName}"`
                      : `Explore "what-if" scenarios in "${workspace.workspaceName}"`}
                  </p>
                  <p className="leading-relaxed">
                    {da
                      ? vatEnabled
                        ? `Spørg f.eks. hvordan du kan spare ${currency === 'DKK' ? '2.000 kr.' : '€250'}/md., tjekke likviditet ved termin og 30-12 eller afstemme moms- og skattereserven. Budgetassistenten regner direkte på dine faktiske tal lokalt og viser effekten, før noget ændres.`
                        : `Spørg f.eks. hvordan du kan spare ${currency === 'DKK' ? '2.000 kr.' : '€250'}/md. eller tjekke likviditet ved termin og 30-12. Budgetassistenten regner direkte på dine faktiske tal lokalt og viser effekten, før noget ændres.`
                      : vatEnabled
                      ? `Explore questions like saving ${currency === 'DKK' ? '2,000 kr.' : '€250'}/mo, checking quarter-end / Dec 30 liquidity, or reviewing VAT and tax provisions. Everything runs locally on your actual numbers with a live simulation preview before any change is applied.`
                      : `Explore questions like saving ${currency === 'DKK' ? '2,000 kr.' : '€250'}/mo or checking quarter-end / Dec 30 liquidity. Everything runs locally on your actual numbers with a live simulation preview before any change is applied.`}
                  </p>
                </div>
              )}

              {/* Analysis Cards */}
              {turns.map((turn) => {
                const selectedProposals = turn.analysis.proposals.filter((p) =>
                  turn.selectedIds.includes(p.id)
                );
                const selectedMonthlyTotal = selectedProposals.reduce(
                  (sum, p) => sum + p.monthlyImpactDkk,
                  0
                );
                const simulation = turn.showSimulation
                  ? turn.applied && turn.appliedSimulation
                    ? turn.appliedSimulation
                    : simulateAnalystProposals(workspace, selectedProposals)
                  : null;
                const hasVatProposal =
                  vatEnabled &&
                  selectedProposals.some((p) => p.kind === 'vat_reserve_topup');

                return (
                  <article
                    key={turn.id}
                    className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden"
                  >
                    {/* Question Header */}
                    <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-start justify-between gap-2">
                      <p className="text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                        {turn.question}
                      </p>
                      <span className="text-[11px] text-[#94A3B8] dark:text-[#64748B] tabular shrink-0">
                        {turn.timestamp}
                      </span>
                    </div>

                    <div className="p-4 space-y-4">
                      {/* Per-message Engine Attribution Badge + Headline */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border font-medium ${
                              turn.engineSource === 'llm'
                                ? 'border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399]'
                                : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#334155] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {turn.engineLabel}
                          </span>
                          <span className="text-[#059669] dark:text-[#34D399]">
                            {da ? '100% på din enhed' : '100% on your device'}
                          </span>
                        </div>
                        <h3 className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                          {turn.analysis.headline}
                        </h3>
                        <p className="text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                          {turn.analysis.summary}
                        </p>
                      </div>

                      {/* Off-topic polite redirect with 1–2 clickable budget starter questions */}
                      {turn.analysis.isOffTopic &&
                        turn.analysis.suggestedPrompts &&
                        turn.analysis.suggestedPrompts.length > 0 && (
                          <div className="pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B] space-y-1.5">
                            <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                              {da
                                ? 'Prøv f.eks. et af disse budgetspørgsmål:'
                                : 'Try one of these budget questions instead:'}
                            </div>
                            <div className="space-y-1.5">
                              {turn.analysis.suggestedPrompts.map((sp) => (
                                <button
                                  key={sp.id}
                                  type="button"
                                  disabled={isAnalyzing}
                                  onClick={() => runPrompt(sp.prompt)}
                                  className="w-full text-left px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#FFFFFF] dark:hover:bg-[#1E293B] transition-colors flex items-center justify-between gap-2.5 group"
                                >
                                  <span className="text-[12px] text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                                    {sp.prompt}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] group-hover:text-[#0F172A] dark:group-hover:text-[#F1F5F9] shrink-0" />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Optional Enhanced Local AI commentary */}
                      {turn.llmCommentary && (
                        <div className="p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] space-y-1">
                          <div className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#065F46] dark:text-[#34D399]">
                            {da
                              ? `Opsummering via ${turn.llmModelName ?? 'Lokal AI'}`
                              : `Summary via ${turn.llmModelName ?? 'Local AI'}`}
                          </div>
                          <div className="text-[12px] text-[#0F172A] dark:text-[#F1F5F9] whitespace-pre-line leading-relaxed">
                            {turn.llmCommentary}
                          </div>
                        </div>
                      )}

                      {turn.llmNote && (
                        <div className="text-[11px] text-[#475569] dark:text-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md px-3 py-2 leading-relaxed">
                          {turn.llmNote}
                        </div>
                      )}

                      {/* Key Metrics Grid */}
                      {turn.analysis.keyMetrics.length > 0 && (
                        <div className="grid grid-cols-2 gap-2">
                          {turn.analysis.keyMetrics.map((m, i) => (
                            <div
                              key={i}
                              className="px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]"
                            >
                              <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                {m.label}
                              </div>
                              <div
                                className={`text-[13px] font-semibold tabular mt-0.5 ${
                                  m.tone === 'positive'
                                    ? 'text-[#059669] dark:text-[#34D399]'
                                    : m.tone === 'negative'
                                    ? 'text-[#BE123C] dark:text-[#FB7185]'
                                    : m.tone === 'warning'
                                    ? 'text-[#B45309] dark:text-[#FBBF24]'
                                    : 'text-[#0F172A] dark:text-[#F1F5F9]'
                                }`}
                              >
                                {m.value}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Ranked Concrete Proposals */}
                      {turn.analysis.proposals.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold uppercase tracking-[0.04em] text-[#475569] dark:text-[#94A3B8]">
                              {da
                                ? `Konkrete forslag (${turn.selectedIds.length}/${turn.analysis.proposals.length} valgt)`
                                : `Ranked Adjustments (${turn.selectedIds.length}/${turn.analysis.proposals.length} selected)`}
                            </span>
                            {selectedMonthlyTotal > 0 && (
                              <span className="font-semibold text-[#059669] dark:text-[#34D399] tabular">
                                +{fmt(selectedMonthlyTotal)}/{da ? 'md.' : 'mo'}
                              </span>
                            )}
                          </div>

                          <div className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md bg-[#FFFFFF] dark:bg-[#111827]">
                            {turn.analysis.proposals.map((prop) => {
                              const checked = turn.selectedIds.includes(prop.id);
                              const isReserveTopup = prop.kind === 'vat_reserve_topup';
                              return (
                                <label
                                  key={prop.id}
                                  className={`flex items-start gap-2.5 p-3 cursor-pointer transition-colors ${
                                    checked ? 'bg-[#FFFFFF] dark:bg-[#111827]' : 'bg-[#F8FAFC]/60 dark:bg-[#0F172A]/60 opacity-65'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={turn.applied}
                                    onChange={() =>
                                      toggleProposalSelection(turn.id, prop.id)
                                    }
                                    className="mt-0.5 h-3.5 w-3.5 rounded border-[#CBD5E1] dark:border-[#334155] accent-[#0F172A] dark:accent-[#93A8E8]"
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-baseline justify-between gap-2">
                                      <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                                        {prop.title}
                                      </span>
                                      {!isReserveTopup && prop.monthlyImpactDkk > 0 ? (
                                        <span className="text-[12px] font-semibold text-[#059669] dark:text-[#34D399] tabular whitespace-nowrap">
                                          +{fmt(prop.monthlyImpactDkk)}/{da ? 'md.' : 'mo'}
                                        </span>
                                      ) : isReserveTopup ? (
                                        <span className="text-[11px] font-medium text-[#4338CA] dark:text-[#93A8E8] tabular whitespace-nowrap">
                                          → {fmt(prop.proposedMonthlyDkk)}
                                        </span>
                                      ) : null}
                                    </div>

                                    <dl className="mt-2 space-y-1 text-[11px] leading-relaxed">
                                      <div className="text-[#475569] dark:text-[#94A3B8]">
                                        <dt className="inline font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                          {da ? 'Grundlag:' : 'Basis:'}{' '}
                                        </dt>
                                        <dd className="inline">{prop.basis || prop.rationale}</dd>
                                      </div>
                                      <div className="text-[#0F172A] dark:text-[#F1F5F9] tabular">
                                        <dt className="inline font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                          {da ? 'Beregning:' : 'Calculation:'}{' '}
                                        </dt>
                                        <dd className="inline">
                                          <span>{prop.calculation}</span>
                                          {prop.annualImpactDkk > 0 && (
                                            <span className="text-[#059669] dark:text-[#34D399] font-medium">
                                              {' '}
                                              · {da ? 'Årseffekt' : 'Annual'}:{' '}
                                              {fmt(prop.annualImpactDkk, 0, true)}
                                            </span>
                                          )}
                                        </dd>
                                      </div>
                                      {prop.nextStep && (
                                        <div className="text-[#475569] dark:text-[#94A3B8]">
                                          <dt className="inline font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                            {da ? 'Konkret næste skridt:' : 'Concrete next step:'}{' '}
                                          </dt>
                                          <dd className="inline">{prop.nextStep}</dd>
                                        </div>
                                      )}
                                    </dl>
                                  </div>
                                </label>
                              );
                            })}
                          </div>

                          {/* Toggle Simulation Preview Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => toggleSimulationPreview(turn.id)}
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5 text-[#4338CA] dark:text-[#93A8E8]" />
                              <span>
                                {turn.showSimulation
                                  ? da
                                    ? 'Skjul effekt-forhåndsvisning'
                                    : 'Hide impact preview'
                                  : da
                                  ? 'Vis effekt-forhåndsvisning'
                                  : 'Show impact preview'}
                              </span>
                            </button>

                            {turn.applied && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#059669] dark:text-[#34D399]">
                                <Check className="w-3.5 h-3.5" />
                                {da ? 'Anvendt i budgettet' : 'Applied to budget'}
                              </span>
                            )}
                          </div>

                          {/* Live Non-Destructive Before / After What-If Simulation Preview */}
                          {simulation && (
                            <div className="mt-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] overflow-hidden">
                              <div className="px-3 py-2 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                  {turn.applied
                                    ? da
                                      ? 'Anvendt effekt i budgettet'
                                      : 'Applied budget impact'
                                    : da
                                    ? 'Hvad-nu-hvis forhåndsvisning (intet ændret endnu)'
                                    : 'What-if preview (no changes saved yet)'}
                                </span>
                                {simulation.monthlySavingsDkk > 0 && (
                                  <span className="text-[11px] font-semibold text-[#059669] dark:text-[#34D399] tabular whitespace-nowrap">
                                    {fmt(simulation.monthlySavingsDkk, 0, true)}/
                                    {da ? 'md.' : 'mo'}
                                  </span>
                                )}
                              </div>

                              <table className="w-full text-[11px]">
                                <thead>
                                  <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-[#64748B] dark:text-[#94A3B8]">
                                    <th className="py-1.5 px-3 text-left font-medium">
                                      {da ? 'Nøgletal' : 'Metric'}
                                    </th>
                                    <th className="py-1.5 px-2 text-right font-medium">
                                      {da ? 'Før' : 'Before'}
                                    </th>
                                    <th className="py-1.5 px-2 text-right font-medium">
                                      {da ? 'Efter' : 'After'}
                                    </th>
                                    <th className="py-1.5 px-3 text-right font-medium">
                                      {da ? 'Effekt' : 'Impact'}
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827]">
                                  <tr>
                                    <td className="py-1.5 px-3 text-[#475569] dark:text-[#94A3B8]">
                                      {da ? 'Månedlig balance (gns.)' : 'Monthly balance (avg.)'}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular text-[#475569] dark:text-[#94A3B8]">
                                      {fmt(simulation.before.avgMonthlyBalanceDkk)}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                      {fmt(simulation.after.avgMonthlyBalanceDkk)}
                                    </td>
                                    <td
                                      className={`py-1.5 px-3 text-right tabular font-medium ${
                                        simulation.avgMonthlyBalanceDeltaDkk > 0
                                          ? 'text-[#059669] dark:text-[#34D399]'
                                          : simulation.avgMonthlyBalanceDeltaDkk < 0
                                          ? 'text-[#BE123C] dark:text-[#FB7185]'
                                          : 'text-[#64748B] dark:text-[#94A3B8]'
                                      }`}
                                    >
                                      {fmt(simulation.avgMonthlyBalanceDeltaDkk, 0, true)}
                                    </td>
                                  </tr>

                                  <tr>
                                    <td className="py-1.5 px-3 text-[#475569] dark:text-[#94A3B8]">
                                      {da ? 'Slutsaldo (Dec)' : 'Year-end balance (Dec)'}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular text-[#475569] dark:text-[#94A3B8]">
                                      {fmt(simulation.before.yearEndBalanceDkk)}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                      {fmt(simulation.after.yearEndBalanceDkk)}
                                    </td>
                                    <td
                                      className={`py-1.5 px-3 text-right tabular font-medium ${
                                        simulation.yearEndDeltaDkk > 0
                                          ? 'text-[#059669] dark:text-[#34D399]'
                                          : simulation.yearEndDeltaDkk < 0
                                          ? 'text-[#BE123C] dark:text-[#FB7185]'
                                          : 'text-[#64748B] dark:text-[#94A3B8]'
                                      }`}
                                    >
                                      {fmt(simulation.yearEndDeltaDkk, 0, true)}
                                    </td>
                                  </tr>

                                  <tr>
                                    <td className="py-1.5 px-3 text-[#475569] dark:text-[#94A3B8]">
                                      {da
                                        ? 'Foreslået månedlig overførsel'
                                        : 'Suggested monthly transfer'}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular text-[#475569] dark:text-[#94A3B8]">
                                      {fmt(simulation.before.suggestedMonthlyTransferDkk)}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                      {fmt(simulation.after.suggestedMonthlyTransferDkk)}
                                    </td>
                                    <td
                                      className={`py-1.5 px-3 text-right tabular font-medium ${
                                        simulation.transferDeltaDkk < 0
                                          ? 'text-[#059669] dark:text-[#34D399]'
                                          : simulation.transferDeltaDkk > 0
                                          ? 'text-[#B45309] dark:text-[#FBBF24]'
                                          : 'text-[#64748B] dark:text-[#94A3B8]'
                                      }`}
                                    >
                                      {fmt(simulation.transferDeltaDkk, 0, true)}
                                    </td>
                                  </tr>

                                  <tr>
                                    <td className="py-1.5 px-3 text-[#475569] dark:text-[#94A3B8]">
                                      {da ? 'Laveste måned' : 'Lowest month'}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular text-[#475569] dark:text-[#94A3B8]">
                                      {monthShort[simulation.before.lowestMonthIndex]} ·{' '}
                                      {fmt(simulation.before.minBalanceDkk)}
                                    </td>
                                    <td className="py-1.5 px-2 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                      {monthShort[simulation.after.lowestMonthIndex]} ·{' '}
                                      {fmt(simulation.after.minBalanceDkk)}
                                    </td>
                                    <td
                                      className={`py-1.5 px-3 text-right tabular font-medium ${
                                        simulation.minBalanceDeltaDkk > 0
                                          ? 'text-[#059669] dark:text-[#34D399]'
                                          : simulation.minBalanceDeltaDkk < 0
                                          ? 'text-[#BE123C] dark:text-[#FB7185]'
                                          : 'text-[#64748B] dark:text-[#94A3B8]'
                                      }`}
                                    >
                                      {fmt(simulation.minBalanceDeltaDkk, 0, true)}
                                    </td>
                                  </tr>

                                  {hasVatProposal && (
                                    <tr>
                                      <td className="py-1.5 px-3 text-[#475569] dark:text-[#94A3B8]">
                                        {da ? 'Momskonto dækning' : 'VAT Reserve'}
                                      </td>
                                      <td className="py-1.5 px-2 text-right tabular text-[#475569] dark:text-[#94A3B8]">
                                        {formatPercent(
                                          simulation.before.vatCoveragePct,
                                          0,
                                          language
                                        )}
                                      </td>
                                      <td className="py-1.5 px-2 text-right tabular font-semibold text-[#059669] dark:text-[#34D399]">
                                        {formatPercent(
                                          simulation.after.vatCoveragePct,
                                          0,
                                          language
                                        )}
                                      </td>
                                      <td className="py-1.5 px-3 text-right tabular font-medium text-[#4338CA] dark:text-[#93A8E8]">
                                        {fmt(
                                          simulation.after.vatReserveAllocatedDkk -
                                            simulation.before.vatReserveAllocatedDkk,
                                          0,
                                          true
                                        )}
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>

                              {/* Action Bar: Anvend forslag / Nulstil */}
                              <div className="px-3 py-2.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                                  {da
                                    ? `${simulation.selectedCount} valgte justeringer · ${simulation.after.deficitMonthsCount} mdr. i underskud`
                                    : `${simulation.selectedCount} selected changes · ${simulation.after.deficitMonthsCount} deficit months`}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={
                                      turn.applied
                                        ? !canRevertLastApply
                                        : turn.analysis.proposals.length === 0
                                    }
                                    onClick={() => handleResetTurn(turn)}
                                    className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] disabled:opacity-40 transition-colors whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>{da ? 'Nulstil' : 'Reset'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={turn.applied || selectedProposals.length === 0}
                                    onClick={() => handleApplyTurnProposals(turn)}
                                    className="h-7 px-3 inline-flex items-center gap-1.5 rounded bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[11px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-45 transition-colors whitespace-nowrap"
                                  >
                                    {turn.applied ? (
                                      <>
                                        <Check className="w-3 h-3 text-[#34D399]" />
                                        <span>{da ? 'Anvendt' : 'Applied'}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="w-3 h-3" />
                                        <span>
                                          {da ? 'Anvend forslag' : 'Apply proposal'}
                                        </span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

              {isAnalyzing && (
                <div className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-4 py-3 text-[12px] text-[#475569] dark:text-[#94A3B8] flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" />
                  <span>
                    {activeLlmName
                      ? da
                        ? `Beregner og opsummerer via ${activeLlmName} lokalt…`
                        : `Calculating and summarizing via ${activeLlmName} locally…`
                      : da
                      ? 'Beregner lokalt på din enhed…'
                      : 'Calculating locally on your device…'}
                  </span>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Bottom Free-Text Prompt Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runPrompt(inputText);
              }}
              className="px-4 py-3 bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B] shrink-0"
            >
              {/* Unambiguous Two-Option Mode Selector Pill Group */}
              <div className="mb-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="group"
                    aria-label={da ? 'Vælg assistent' : 'Select assistant'}
                    className="inline-flex flex-wrap items-center p-0.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] gap-0.5 max-w-full"
                  >
                    <button
                      type="button"
                      aria-pressed={!activeLlmName}
                      onClick={handleSelectBuiltInFromComposer}
                      className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                        !activeLlmName
                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                      }`}
                    >
                      <span>
                        {da ? 'Indbygget beregning' : 'Built-in calculation'}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={Boolean(
                        engineMode === 'webllm' && loadedWebLlmMeta
                      )}
                      disabled={webLlmLoading}
                      onClick={handleSelectLocalModelFromComposer}
                      className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap disabled:opacity-55 ${
                        engineMode === 'webllm' && loadedWebLlmMeta
                          ? 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E]'
                          : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                      }`}
                    >
                      <span>{selectedWebLlmMeta.shortName}</span>
                      {webLlmLoading ? (
                        <span className="text-[10px] text-[#475569] dark:text-[#94A3B8] tabular">
                          {webLlmProgress
                            ? `${Math.round(webLlmProgress.progress * 100)}%`
                            : '…'}
                        </span>
                      ) : isSelectedModelDownloaded ? (
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium leading-none ${
                            engineMode === 'webllm' && loadedWebLlmMeta
                              ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#065F46] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E]'
                              : 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E]'
                          }`}
                        >
                          {da ? 'Hentet' : 'Cached'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] leading-none">
                          {da ? 'Ikke hentet' : 'Not downloaded'}
                        </span>
                      )}
                    </button>

                    {isOllamaReady && (
                      <button
                        type="button"
                        aria-pressed={engineMode === 'ollama'}
                        onClick={handleSelectOllamaFromComposer}
                        className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap max-w-[185px] ${
                          engineMode === 'ollama'
                            ? 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E]'
                            : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                        }`}
                      >
                        <Server className="w-3 h-3 shrink-0" />
                        <span className="truncate">{`Ollama · ${ollamaModel}`}</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap"
                  >
                    <Settings className="w-3 h-3 shrink-0" />
                    <span>{da ? 'AI-indstillinger' : 'AI Settings'}</span>
                  </button>
                </div>

                {/* Crystal-clear Target Indicator before hitting "Analysér" */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Sender til:' : 'Sending to:'}{' '}
                    {activeLlmName ? (
                      <strong className="font-semibold text-[#065F46] dark:text-[#34D399]">
                        {engineMode === 'ollama'
                          ? da
                            ? `Ollama · ${ollamaModel} (Lokal)`
                            : `Ollama · ${ollamaModel} (Local)`
                          : `${activeLlmName} (${da ? 'Hentet lokalt' : 'Cached locally'})`}
                      </strong>
                    ) : (
                      <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {da ? 'Indbygget beregning' : 'Built-in calculation'}
                      </strong>
                    )}
                  </span>
                </div>

                {/* Calm inline download prompt if user selects Gemma 4 E2B before downloading */}
                {composerDownloadNudge && !isSelectedModelDownloaded && (
                  <div className="px-2.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#475569] dark:text-[#94A3B8]">
                      {da
                        ? `${selectedWebLlmMeta.shortName} (${selectedModelSizeLabel}) er ikke hentet endnu.`
                        : `${selectedWebLlmMeta.shortName} (${selectedModelSizeLabel}) is not downloaded yet.`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerDownloadNudge(false);
                        setSettingsOpen(true);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#3A4C86] dark:hover:text-[#B5C6F5] transition-colors whitespace-nowrap"
                    >
                      <span>
                        {da ? 'Hent i AI-indstillinger' : 'Download in AI Settings'}
                      </span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      if (inputText.trim() && !isAnalyzing) {
                        void runPrompt(inputText);
                      }
                    }
                  }}
                  disabled={isAnalyzing}
                  placeholder={
                    da
                      ? `Skriv et spørgsmål eller sparemål (f.eks. "Spar ${currency === 'DKK' ? '3.500 kr.' : '€450'}/md.")...`
                      : `Ask a budget question or savings goal (e.g. "Save ${currency === 'DKK' ? '3,500 kr.' : '€450'}/mo")...`
                  }
                  className="flex-1 min-w-0 min-h-[36px] max-h-36 py-2 px-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] text-[12px] leading-[1.45] text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] resize-none overflow-y-auto focus:bg-[#FFFFFF] dark:focus:bg-[#111827] focus:outline-none focus:border-[#4338CA] dark:focus:border-[#93A8E8]"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isAnalyzing}
                  aria-label={da ? 'Send analyse' : 'Run analysis'}
                  className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{da ? 'Analysér' : 'Analyze'}</span>
                </button>
              </div>
              <p className="mt-2 text-[10.5px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                {da
                  ? 'Beregninger og simuleringer er planlægningshjælp — ikke formel finansiel, skatte- eller revisionsrådgivning.'
                  : 'Calculations and simulations are planning aids, not formal financial, tax, or accounting advice.'}
              </p>
            </form>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
