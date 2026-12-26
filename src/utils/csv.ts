import {
  BudgetItemFrequency,
  BudgetMode,
  CurrencyCode,
  PaymentTiming,
  Transaction,
  VatRateCode,
  WorkspaceDataset,
} from '../types/budget';
import { convertToDkk, DEFAULT_EUR_RATE } from './format';

export type CsvDelimiter = ';' | ',' | '\t';
export type CsvAmountMode = 'single' | 'monthly_columns';
export type SingleMonthPlacementMode = 'from_date' | 'repeat_all' | 'selected_months';

export interface ParsedRawCsv {
  delimiter: CsvDelimiter;
  headers: string[];
  rows: string[][];
  detectedFormat: 'matrix_12m' | 'flat';
  detectedCurrency: CurrencyCode | null;
  headerRowIndex: number;
  skippedPreambleLines: number;
  documentTitle?: string;
}

export interface ColumnMapping {
  dateIndex: number; // -1 means no date column (use selected month / repeat)
  descriptionIndex: number;
  amountMode: CsvAmountMode;
  amountIndex: number; // single amount column index
  monthlyColumnIndices: (number | null)[]; // length 12 [Jan..Dec]
  typeIndex: number; // -1 means auto-classify
  vatRateIndex: number; // -1 means auto / default
  categoryIndex: number; // -1 means auto-categorize via keyword rules
  paymentDayIndex: number; // -1 means use defaultPaymentTiming
  defaultPaymentTiming: PaymentTiming;
}

export interface CsvBuildOptions {
  mode: BudgetMode;
  year: number;
  defaultVatApplicable: boolean;
  placementMode: SingleMonthPlacementMode;
  selectedMonths: number[]; // 0..11
  /** Currency of numbers inside the CSV file (defaults to 'DKK') */
  sourceCurrency?: CurrencyCode;
  /** Exchange rate used to convert EUR CSV values into canonical internal DKK */
  eurRate?: number;
}

export type CsvPaymentFrequency =
  | 'monthly'
  | 'quarterly'
  | 'semi_annual'
  | 'annual'
  | 'custom';

export type CsvAmountBasis = 'per_payment' | 'annual_split';

export const QUARTERLY_MONTH_PRESETS: readonly (readonly [number, number, number, number])[] = [
  [0, 3, 6, 9], // Jan, Apr, Jul, Okt
  [1, 4, 7, 10], // Feb, Maj, Aug, Nov
  [2, 5, 8, 11], // Mar, Jun, Sep, Dec (Termin)
];

export const SEMI_ANNUAL_MONTH_PRESETS: readonly (readonly [number, number])[] = [
  [0, 6], // Jan & Jul
  [1, 7], // Feb & Aug
  [2, 8], // Mar & Sep
  [3, 9], // Apr & Okt
  [4, 10], // Maj & Nov
  [5, 11], // Jun & Dec
];

export interface ReviewCsvTransaction {
  rowId: string;
  selected: boolean;
  isSummaryRow: boolean;
  date: string; // canonical YYYY-MM-DD
  hasExplicitDate: boolean;
  description: string;
  category: string;
  type: 'income' | 'expense';
  /** Length-12 array [Jan..Dec] of positive entered DKK amounts */
  monthlyAmountsDkk: number[];
  /** Representative per-payment amount in DKK (per month, per quarter, per half-year, or annual) */
  amountDkk: number;
  /** Sum across all active months in monthlyAmountsDkk */
  annualTotalDkk: number;
  activeMonthCount: number;
  fromMonthlyColumns: boolean;
  /** Payment frequency schedule for the row */
  frequency: CsvPaymentFrequency;
  /** Sorted unique active billing month indices (0..11) */
  billingMonths: number[];
  /** Whether the source CSV figure is treated as per-payment or as an annual total split across billing months */
  amountBasis: CsvAmountBasis;
  /** Original single-cell / representative unit amount parsed from CSV */
  baseUnitAmountDkk: number;
  /** Original annual sum parsed from CSV (equals baseUnitAmountDkk for single-column CSVs) */
  baseAnnualTotalDkk: number;
  vatRateCode: VatRateCode;
  vatApplicable: boolean;
  paymentTiming: PaymentTiming;
  autoMatchedRule: string | null;
}

export interface ImportedCsvLineItem {
  description: string;
  category: string;
  type: 'income' | 'expense';
  monthlyAmountsDkk: number[];
  ledgerAmountDkk: number;
  ledgerDate: string;
  frequency: BudgetItemFrequency;
  csvFrequency?: CsvPaymentFrequency;
  billingMonths?: number[];
  frequencyNote?: string;
  amountInputMode: 'net' | 'gross';
  vatRateCode: VatRateCode;
  taxTag: Transaction['taxTag'];
  paymentTiming: PaymentTiming;
}

/**
 * RFC-4180 aware single-line CSV tokenizer that respects quoted fields
 * containing delimiters or escaped quotes ("").
 */
function tokenizeCsvLine(line: string, delimiter: CsvDelimiter): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

const MONTH_HEADER_PATTERNS: RegExp[] = [
  /^(jan|januar|january)(\.?|[\s/-]\d{2,4})?$/i,
  /^(feb|februar|february)(\.?|[\s/-]\d{2,4})?$/i,
  /^(mar|marts|march)(\.?|[\s/-]\d{2,4})?$/i,
  /^(apr|april)(\.?|[\s/-]\d{2,4})?$/i,
  /^(maj|may)(\.?|[\s/-]\d{2,4})?$/i,
  /^(jun|juni|june)(\.?|[\s/-]\d{2,4})?$/i,
  /^(jul|juli|july)(\.?|[\s/-]\d{2,4})?$/i,
  /^(aug|august)(\.?|[\s/-]\d{2,4})?$/i,
  /^(sep|sept|september)(\.?|[\s/-]\d{2,4})?$/i,
  /^(okt|oktober|oct|october)(\.?|[\s/-]\d{2,4})?$/i,
  /^(nov|november)(\.?|[\s/-]\d{2,4})?$/i,
  /^(dec|december)(\.?|[\s/-]\d{2,4})?$/i,
];

export function detectMonthlyColumns(headers: string[]): {
  indices: (number | null)[];
  matchedCount: number;
} {
  const indices: (number | null)[] = new Array<number | null>(12).fill(null);
  let matchedCount = 0;

  headers.forEach((rawHeader, colIdx) => {
    const cleaned = rawHeader.trim().replace(/^['"]|['"]$/g, '').trim();
    if (!cleaned) return;
    for (let m = 0; m < 12; m++) {
      if (indices[m] === null && MONTH_HEADER_PATTERNS[m].test(cleaned)) {
        indices[m] = colIdx;
        matchedCount++;
        break;
      }
    }
  });

  return { indices, matchedCount };
}

export function detectDelimiter(firstLine: string): CsvDelimiter {
  const countOutsideQuotes = (line: string, delim: string) => {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delim) count++;
    }
    return count;
  };

  const semi = countOutsideQuotes(firstLine, ';');
  const comma = countOutsideQuotes(firstLine, ',');
  const tab = countOutsideQuotes(firstLine, '\t');

  if (semi >= comma && semi >= tab && semi > 0) return ';';
  if (tab > comma && tab > 0) return '\t';
  return ',';
}

/**
 * Evaluates candidate delimiters across the first 35 lines so CSVs with top title/KPI
 * preamble rows (e.g. "Privatbudget 2026 – 12-måneders oversigt") still detect the
 * true table delimiter accurately.
 */
function detectBestDelimiterAcrossLines(lines: string[]): CsvDelimiter {
  const sampleLines = lines.slice(0, 35);
  const candidates: CsvDelimiter[] = [';', ',', '\t'];

  let bestDelimiter: CsvDelimiter = ';';
  let bestScore = -1;

  for (const delim of candidates) {
    let score = 0;
    let maxMonthMatches = 0;
    const colCountFreq = new Map<number, number>();

    for (const line of sampleLines) {
      const cols = tokenizeCsvLine(line, delim);
      if (cols.length >= 2) {
        colCountFreq.set(cols.length, (colCountFreq.get(cols.length) ?? 0) + 1);
        const monthCheck = detectMonthlyColumns(cols);
        if (monthCheck.matchedCount > maxMonthMatches) {
          maxMonthMatches = monthCheck.matchedCount;
        }
      }
    }

    // Huge preference if this delimiter cleanly exposes a month-header row (Jan..Dec)
    if (maxMonthMatches >= 3) {
      score += 10_000 + maxMonthMatches * 200;
    }

    // Score consistent multi-column rows
    let bestFreq = 0;
    let bestWidth = 0;
    colCountFreq.forEach((freq, width) => {
      if (freq * width > bestFreq * bestWidth) {
        bestFreq = freq;
        bestWidth = width;
      }
    });
    score += bestFreq * Math.min(bestWidth, 16) * 10;

    // Slight Danish tie-breaker for semicolon when scores tie
    if (delim === ';' && score > 0) score += 2;

    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestScore > 0 ? bestDelimiter : detectDelimiter(lines[0] ?? '');
}

const FLAT_HEADER_KEYWORDS = [
  'bogføringsdato',
  'dato',
  'date',
  'beløb',
  'beloeb',
  'amount',
  'postering',
  'posteringstekst',
  'beskrivelse',
  'tekst',
  'titel',
  'description',
  'kategori',
  'category',
  'betalingsdag',
  'momssats',
];

function countFlatHeaderHits(cols: string[]): number {
  let hits = 0;
  for (const col of cols) {
    const low = col.toLowerCase().trim();
    if (!low) continue;
    if (FLAT_HEADER_KEYWORDS.some((kw) => low === kw || low.includes(kw))) {
      hits++;
    }
  }
  return hits;
}

/**
 * Inspects CSV preamble, headers, and sample cells to detect explicit DKK or EUR currency markers.
 * Returns null if no explicit currency cue is found so the UI can fall back to the active currency.
 */
export function detectCsvCurrency(rawLines: string[]): CurrencyCode | null {
  const sample = rawLines.slice(0, 35).join('\n');
  const eurHits = (sample.match(/(?:\bEUR\b|€)/gi) ?? []).length;
  const dkkHits = (sample.match(/(?:\bDKK\b|\bkr\.?(?=\s|$|;|,|\)))/gi) ?? []).length;
  if (eurHits > 0 && eurHits > dkkHits) return 'EUR';
  if (dkkHits > 0 && dkkHits >= eurHits) return 'DKK';
  return null;
}

export function parseRawCsv(csvText: string): ParsedRawCsv | null {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length < 2) return null;

  const detectedCurrency = detectCsvCurrency(rawLines);
  const delimiter = detectBestDelimiterAcrossLines(rawLines);
  const tokenizedLines = rawLines.map((line) => tokenizeCsvLine(line, delimiter));

  // Filter out completely blank separator lines like ";;;;;;;;;;;;"
  const meaningfulLines = tokenizedLines.filter((cols) =>
    cols.some((cell) => cell.trim().length > 0)
  );
  if (meaningfulLines.length < 2) return null;

  // Pass 1: Automatically locate a 12-month matrix header row (Jan..Dec) anywhere in the top 40 lines
  let matrixHeaderIdx = -1;
  let bestMonthCount = 0;
  const searchLimit = Math.min(40, meaningfulLines.length - 1);
  for (let i = 0; i < searchLimit; i++) {
    const check = detectMonthlyColumns(meaningfulLines[i]);
    if (check.matchedCount >= 3 && check.matchedCount > bestMonthCount) {
      bestMonthCount = check.matchedCount;
      matrixHeaderIdx = i;
      if (check.matchedCount === 12) break;
    }
  }

  if (matrixHeaderIdx >= 0) {
    const headerRow = meaningfulLines[matrixHeaderIdx];
    const monthCols = detectMonthlyColumns(headerRow);
    const rows = meaningfulLines
      .slice(matrixHeaderIdx + 1)
      .filter((cols) => cols.some((c) => c.trim().length > 0));

    if (rows.length === 0) return null;

    // Check whether an explicit label column (e.g. "Kategori" in col A or B) already exists
    const hasExplicitLabelHeader = headerRow.some((h, idx) => {
      if (monthCols.indices.includes(idx)) return false;
      const low = h.trim().toLowerCase();
      return (
        low.includes('kategori') ||
        low.includes('category') ||
        low.includes('post') ||
        low.includes('titel') ||
        low.includes('title') ||
        low.includes('beskrivelse') ||
        low.includes('description') ||
        low.includes('tekst') ||
        low.includes('navn') ||
        low.includes('item')
      );
    });

    let namedFirstBlankLabel = false;
    const headers = headerRow.map((h, i) => {
      const trimmed = h.trim();
      if (trimmed) return trimmed;
      if (
        !hasExplicitLabelHeader &&
        !namedFirstBlankLabel &&
        !monthCols.indices.includes(i)
      ) {
        // Only label a blank header as "Post / Kategori" if that column actually contains text values
        const hasTextData = rows
          .slice(0, 25)
          .some((r) => {
            const cell = (r[i] ?? '').trim();
            return cell.length > 0 && Number.isNaN(parseLocalizedAmount(cell));
          });
        if (hasTextData) {
          namedFirstBlankLabel = true;
          return 'Post / Kategori';
        }
      }
      return `Kolonne ${i + 1}`;
    });

    const firstCell = meaningfulLines[0]?.find((c) => c.trim().length > 0)?.trim();
    const documentTitle = matrixHeaderIdx > 0 && firstCell ? firstCell : undefined;

    return {
      delimiter,
      headers,
      rows,
      detectedFormat: 'matrix_12m',
      detectedCurrency,
      headerRowIndex: matrixHeaderIdx,
      skippedPreambleLines: matrixHeaderIdx,
      documentTitle,
    };
  }

  // Pass 2: Flat transaction CSV — skip any 1-column title banner before the real header row
  let flatHeaderIdx = 0;
  let bestFlatHits = countFlatHeaderHits(meaningfulLines[0]);
  for (let i = 1; i < Math.min(15, meaningfulLines.length - 1); i++) {
    const nonEmptyCount = meaningfulLines[i].filter((c) => c.trim().length > 0).length;
    const hits = countFlatHeaderHits(meaningfulLines[i]);
    if (nonEmptyCount >= 2 && hits > bestFlatHits && hits >= 2) {
      bestFlatHits = hits;
      flatHeaderIdx = i;
    }
  }

  const headers = meaningfulLines[flatHeaderIdx].map(
    (h, i) => h.trim() || `Kolonne ${i + 1}`
  );
  const rows = meaningfulLines
    .slice(flatHeaderIdx + 1)
    .filter((cols) => cols.some((c) => c.trim().length > 0));

  if (rows.length === 0) return null;

  const firstCell = meaningfulLines[0]?.find((c) => c.trim().length > 0)?.trim();
  const documentTitle = flatHeaderIdx > 0 && firstCell ? firstCell : undefined;

  return {
    delimiter,
    headers,
    rows,
    detectedFormat: 'flat',
    detectedCurrency,
    headerRowIndex: flatHeaderIdx,
    skippedPreambleLines: flatHeaderIdx,
    documentTitle,
  };
}

function isLikelyTotalColumnHeader(header: string): boolean {
  const low = header.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!low) return false;
  return (
    low === 'sum' ||
    low === 'total' ||
    low.includes('total') ||
    low.includes('i alt') ||
    low.includes('årstotal') ||
    low.includes('helår') ||
    low.includes('annual') ||
    low.includes('gns') ||
    low.includes('gennemsnit') ||
    low.includes('avg') ||
    low.includes('average')
  );
}

export function detectColumnMapping(
  headers: string[],
  rows: string[][] = []
): ColumnMapping {
  const normalized = headers.map((h) => h.toLowerCase().trim());

  const findMatch = (keywords: string[]) =>
    normalized.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  const monthlyDetection = detectMonthlyColumns(headers);
  const hasMonthlyCols = monthlyDetection.matchedCount >= 2;
  const monthIdxSet = new Set(
    monthlyDetection.indices.filter((i): i is number => i !== null)
  );

  const dateIndex = findMatch([
    'bogføringsdato',
    'bogført',
    'valørdato',
    'dato',
    'transaction date',
    'posted',
    'date',
  ]);
  const descriptionIndex = findMatch([
    'post / kategori',
    'titel',
    'posteringstekst',
    'postering',
    'beskrivelse',
    'tekst',
    'navn',
    'budgetpost',
    'post',
    'modtager',
    'title',
    'description',
    'merchant',
    'narrative',
    'memo',
    'payee',
    'item',
    'text',
  ]);
  const amountIndex = findMatch([
    'beløb',
    'beloeb',
    'amount',
    'transaktionsbeløb',
    'månedligt beløb',
    'pris',
    'value',
    'dkk',
    'eur',
  ]);
  const typeIndex = findMatch([
    'type',
    'retning',
    'art',
    'indtægt/udgift',
    'direction',
    'kind',
  ]);
  const vatRateIndex = findMatch([
    'momssats',
    'moms',
    'vat rate',
    'vat_rate',
    'vat',
    'tax rate',
  ]);
  const categoryIndex = findMatch(['kategori', 'category', 'konto', 'gruppe', 'group']);
  const paymentDayIndex = findMatch([
    'betalingsdag',
    'betalingstidspunkt',
    'forfaldsdag',
    'forfald',
    'payment day',
    'payment timing',
    'due day',
    'due date',
    'termin',
  ]);

  // Helper: find the non-month column with the most non-numeric text labels in data rows
  const pickBestTextColumn = (): number => {
    const sampleRows = rows.slice(0, 30);
    let bestCol = -1;
    let bestTextCount = 0;

    for (let c = 0; c < headers.length; c++) {
      if (monthIdxSet.has(c) || isLikelyTotalColumnHeader(headers[c])) continue;
      let textCount = 0;
      for (const r of sampleRows) {
        const val = (r[c] ?? '').trim();
        if (val && Number.isNaN(parseLocalizedAmount(val))) {
          textCount++;
        }
      }
      if (textCount > bestTextCount) {
        bestTextCount = textCount;
        bestCol = c;
      }
    }

    if (bestCol >= 0) return bestCol;
    const firstNonMonth = headers.findIndex(
      (h, idx) => !monthIdxSet.has(idx) && !isLikelyTotalColumnHeader(h)
    );
    return firstNonMonth >= 0 ? firstNonMonth : 0;
  };

  const columnHasTextData = (colIdx: number): boolean => {
    if (colIdx < 0 || rows.length === 0) return colIdx >= 0;
    return rows.slice(0, 25).some((r) => {
      const val = (r[colIdx] ?? '').trim();
      return val.length > 0 && Number.isNaN(parseLocalizedAmount(val));
    });
  };

  let resolvedDescriptionIndex = descriptionIndex;
  if (
    resolvedDescriptionIndex < 0 ||
    monthIdxSet.has(resolvedDescriptionIndex) ||
    isLikelyTotalColumnHeader(headers[resolvedDescriptionIndex] ?? '') ||
    !columnHasTextData(resolvedDescriptionIndex)
  ) {
    if (
      categoryIndex >= 0 &&
      !monthIdxSet.has(categoryIndex) &&
      columnHasTextData(categoryIndex)
    ) {
      resolvedDescriptionIndex = categoryIndex;
    } else {
      resolvedDescriptionIndex = pickBestTextColumn();
    }
  }

  const fallbackAmountIndex =
    amountIndex >= 0
      ? amountIndex
      : monthlyDetection.indices.find((i): i is number => i !== null) ??
        Math.min(2, headers.length - 1);

  return {
    dateIndex: dateIndex >= 0 && !monthIdxSet.has(dateIndex) ? dateIndex : -1,
    descriptionIndex: resolvedDescriptionIndex,
    amountMode: hasMonthlyCols ? 'monthly_columns' : 'single',
    amountIndex: fallbackAmountIndex,
    monthlyColumnIndices: monthlyDetection.indices,
    typeIndex: typeIndex >= 0 && !monthIdxSet.has(typeIndex) ? typeIndex : -1,
    vatRateIndex: vatRateIndex >= 0 && !monthIdxSet.has(vatRateIndex) ? vatRateIndex : -1,
    categoryIndex:
      categoryIndex >= 0 &&
      !monthIdxSet.has(categoryIndex) &&
      categoryIndex !== resolvedDescriptionIndex
        ? categoryIndex
        : -1,
    paymentDayIndex:
      paymentDayIndex >= 0 && !monthIdxSet.has(paymentDayIndex) ? paymentDayIndex : -1,
    defaultPaymentTiming: 'first_banking_day',
  };
}

function timingFromDayOfMonth(day: number): PaymentTiming {
  if (day <= 5) return 'first_banking_day';
  if (day >= 25) return 'last_banking_day';
  return 'mid_month';
}

/**
 * Maps a Danish/European `Betalingsdag` CSV value (e.g. `1. bankdag`, `15.`,
 * `Sidste bankdag`, `Ultimo`, `30-12-2026`, `30/12`) into maybee budget's intra-month
 * PaymentTiming bucket. Falls back to `defaultTiming` (or day-of-month if an explicit date was parsed).
 */
export function parsePaymentTimingCell(
  rawPaymentDay: string | undefined,
  fallbackIsoDate: string | null,
  defaultTiming: PaymentTiming = 'first_banking_day'
): PaymentTiming {
  const cleaned = (rawPaymentDay ?? '').trim().toLowerCase();
  if (cleaned) {
    if (
      cleaned.includes('sidste') ||
      cleaned.includes('ultimo') ||
      cleaned.includes('last') ||
      cleaned.includes('termin') ||
      cleaned.includes('end of month')
    ) {
      return 'last_banking_day';
    }
    if (
      cleaned.includes('1. bankdag') ||
      cleaned.includes('første') ||
      cleaned.includes('first') ||
      cleaned.includes('primo')
    ) {
      return 'first_banking_day';
    }
    if (cleaned.includes('mid') || cleaned.includes('midt')) {
      return 'mid_month';
    }

    const dmy = cleaned.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      if (Number.isFinite(day) && day >= 1 && day <= 31) {
        return timingFromDayOfMonth(day);
      }
    }

    const ymd = cleaned.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
    if (ymd) {
      const day = parseInt(ymd[3], 10);
      if (Number.isFinite(day) && day >= 1 && day <= 31) {
        return timingFromDayOfMonth(day);
      }
    }

    const bareDay = cleaned.match(/^(\d{1,2})\.?$/);
    if (bareDay) {
      const day = parseInt(bareDay[1], 10);
      if (Number.isFinite(day) && day >= 1 && day <= 31) {
        return timingFromDayOfMonth(day);
      }
    }
  }

  if (fallbackIsoDate) {
    const fallbackDay = parseInt(fallbackIsoDate.split('-')[2] ?? '', 10);
    if (Number.isFinite(fallbackDay) && fallbackDay >= 1 && fallbackDay <= 31) {
      return timingFromDayOfMonth(fallbackDay);
    }
  }

  return defaultTiming;
}

export function parseVatRateCell(raw: string | undefined): VatRateCode | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (
    cleaned.includes('eu') ||
    cleaned.includes('reverse') ||
    cleaned.includes('omvendt') ||
    cleaned === 'rc'
  ) {
    return 'reverse_charge';
  }
  if (
    cleaned.includes('25') ||
    cleaned === 'ja' ||
    cleaned === 'yes' ||
    cleaned === 'true' ||
    cleaned === 'standard'
  ) {
    return '25';
  }
  if (
    cleaned.includes('0') ||
    cleaned.includes('fri') ||
    cleaned.includes('exempt') ||
    cleaned === 'nej' ||
    cleaned === 'no' ||
    cleaned === 'false'
  ) {
    return '0';
  }
  return null;
}

/**
 * Strictly parses Danish/European currency strings:
 * - Removes `kr.` / `kr` / `DKK` / `EUR` / whitespace
 * - Strips thousand-separator dots `.` BEFORE converting decimal comma `,` to `.`
 * - `34.500 kr.` -> 34500, `1.850 kr.` -> 1850, `34.500,00` -> 34500, `2.100,00` -> 2100
 * - Rejects percentage values (e.g. `12,4%` -> NaN)
 * - Handles Danish `12.450,-`, accounting `(450,00)`, and trailing minus `450,00-`
 */
export function parseLocalizedAmount(raw: string): number {
  if (!raw) return NaN;
  if (raw.includes('%')) return NaN;

  let cleaned = raw
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, '')
    .replace(/kr\.?/gi, '')
    .replace(/DKK|EUR|USD/gi, '')
    .replace(/[€$]/g, '')
    .replace(/[−–]/g, '-')
    .trim();

  if (!cleaned || cleaned === '-' || cleaned === '—') return NaN;

  // Danish whole-krone notation like "12.450,-"
  cleaned = cleaned.replace(/,-$/g, '');

  let isNegative = false;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1);
  } else if (cleaned.startsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(1);
  } else if (cleaned.endsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(0, -1);
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  }

  if (!/^[\d.,]+$/.test(cleaned)) {
    return NaN;
  }

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let normalized = cleaned;
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // Danish / European: 34.500,00 or 1.250.000,50 -> strip dots first, then comma -> dot
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,250.50
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    if (commaCount > 1) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(',', '.');
    }
  } else if (lastDot > -1) {
    // Only dot(s): Danish thousand separators (34.500, 1.850, 2.100, 1.250.000) vs decimal (1250.50)
    const parts = cleaned.split('.');
    const isDanishThousands =
      parts.length > 2 ||
      (parts.length === 2 &&
        parts[0].length >= 1 &&
        parts[0].length <= 3 &&
        parts[1].length === 3);
    if (isDanishThousands) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const value = parseFloat(normalized);
  if (Number.isNaN(value)) return NaN;
  return isNegative ? -Math.abs(value) : value;
}

/**
 * Attempts to parse an explicit CSV date string into ISO `YYYY-MM-DD`.
 * Returns `null` if the cell is blank or not a recognizable date.
 */
export function tryParseCsvDate(raw: string | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const ymdSlash = trimmed.match(/^(\d{4})[./](\d{1,2})[./](\d{1,2})$/);
  if (ymdSlash) {
    return `${ymdSlash[1]}-${ymdSlash[2].padStart(2, '0')}-${ymdSlash[3].padStart(2, '0')}`;
  }

  // Danish / European DD-MM-YYYY, DD.MM.YYYY, DD/MM/YYYY
  const dmy = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

export function normalizeCsvDate(raw: string, fallbackIso?: string): string {
  return tryParseCsvDate(raw) ?? fallbackIso ?? new Date().toISOString().slice(0, 10);
}

/**
 * Detects summary / total / KPI / balance rows in budget spreadsheets so they are
 * automatically unchecked and never double-counted as transactions.
 */
export function isSummaryOrTotalRow(
  description: string,
  category?: string,
  typeCell?: string
): boolean {
  const combined = `${description} ${category ?? ''} ${typeCell ?? ''}`
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const descOnly = description.toLowerCase().replace(/\s+/g, ' ').trim();

  if (!descOnly) return true;

  const exactMatches = new Set([
    'total',
    'i alt',
    'sum',
    'saldo',
    'resultat',
    'subtotal',
    'netto',
    'balance',
    'gennemsnit',
    'gns',
    'gns.',
    'overskud',
    'underskud',
    'opsparingsrate',
    'akkumuleret',
  ]);
  if (exactMatches.has(descOnly)) return true;

  const summaryPhrases = [
    'samlede indtægter',
    'samlede udgifter',
    'samlet indtægt',
    'samlet udgift',
    'samlede omkostninger',
    'månedligt resultat',
    'årets resultat',
    'årsresultat',
    'samlet resultat',
    'resultat i alt',
    'nettoresultat',
    'akkumuleret saldo',
    'saldo i alt',
    'saldo (måned)',
    'månedlig saldo',
    'månedsbalance',
    'balance i alt',
    'slutsaldo',
    'ultimosaldo',
    'primosaldo',
    'startsaldo',
    'opsparingsrate',
    'savings rate',
    'indtægter i alt',
    'udgifter i alt',
    'total indtægt',
    'total udgift',
    'total indtægter',
    'total udgifter',
    'total income',
    'total expenses',
    'total expenditure',
    'monthly result',
    'monthly net',
    'net result',
    'net cashflow',
    'net surplus',
    'net deficit',
    'accumulated balance',
    'running balance',
    'ending balance',
    'opening balance',
    'cumulative balance',
    'grand total',
    'subtotal',
    'overførsel i alt',
    'samlet overførsel',
    'rådighedsbeløb',
    'kassebeholdning',
    'likviditet i alt',
  ];

  return summaryPhrases.some((phrase) => combined.includes(phrase));
}

function detectSectionHeaderType(label: string): 'income' | 'expense' | null {
  const low = label
    .toLowerCase()
    .replace(/[:\-–—()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!low) return null;

  // Never mistake summary/total rows for section dividers
  if (
    low.includes('samlede') ||
    low.includes('samlet') ||
    low.includes('total') ||
    low.includes('i alt') ||
    low.includes('sum') ||
    low.includes('resultat') ||
    low.includes('saldo')
  ) {
    return null;
  }

  if (
    low === 'indtægter' ||
    low === 'indkomster' ||
    low === 'income' ||
    low === 'revenues' ||
    low === 'omsætning' ||
    /^indtægter(\s+(kr\.?|\d{4}))?$/.test(low) ||
    /^(faste|øvrige)\s+indtægter/.test(low)
  ) {
    return 'income';
  }
  if (
    low === 'udgifter' ||
    low === 'faste udgifter' ||
    low === 'variable udgifter' ||
    low === 'øvrige udgifter' ||
    low === 'omkostninger' ||
    low === 'expenses' ||
    low === 'costs' ||
    /^udgifter(\s+(kr\.?|\d{4}))?$/.test(low) ||
    /^(faste|variable|øvrige)\s+udgifter/.test(low)
  ) {
    return 'expense';
  }
  return null;
}

function parseExplicitTypeCell(rawType: string | undefined): 'income' | 'expense' | null {
  const cleaned = (rawType ?? '').trim().toLowerCase();
  if (!cleaned) return null;
  if (
    cleaned.includes('indtægt') ||
    cleaned.includes('indkomst') ||
    cleaned.includes('income') ||
    cleaned.includes('revenue') ||
    cleaned.includes('indgang') ||
    cleaned === 'in' ||
    cleaned === '+'
  ) {
    return 'income';
  }
  if (
    cleaned.includes('udgift') ||
    cleaned.includes('omkostning') ||
    cleaned.includes('expense') ||
    cleaned.includes('cost') ||
    cleaned.includes('opsparing') ||
    cleaned.includes('udgang') ||
    cleaned === 'out' ||
    cleaned === '-'
  ) {
    return 'expense';
  }
  return null;
}

interface KeywordRule {
  label: string;
  keywords: string[];
  targetByMode: Record<BudgetMode, string>;
  type: 'income' | 'expense';
}

const KEYWORD_RULES: KeywordRule[] = [
  // Business payroll MUST be checked before personal salary ("løn")
  {
    label: 'Lønkørsel (Udgift)',
    keywords: [
      'danløn',
      'zenegy',
      'payroll',
      'lønkørsel',
      'lønudbetaling',
      'medarbejderløn',
      'atp',
      'feriekonto',
    ],
    targetByMode: {
      personal: 'Forsikring & A-kasse',
      smb: 'Lønninger',
    },
    type: 'expense',
  },
  // Income keywords (Danish & English)
  {
    label: 'Indtægt / Løn',
    keywords: [
      'nettoløn',
      'månedsløn',
      'lønoverførsel',
      'lønindkomst',
      'løn',
      'indkomst',
      'indtægt',
      'omsætning',
      'faktura',
      'retainer',
      'honorar',
      'salg',
      'udbytte',
      'dagpenge',
      'børnepenge',
      'børne- og ungeydelse',
      'boligstøtte',
      'tilskud',
      'refusion',
      'payout',
      'salary',
      'income',
      'revenue',
      'child benefit',
      'allowance',
      'kundeindbetaling',
    ],
    targetByMode: {
      personal: 'Indkomst',
      smb: 'Omsætning & Salg',
    },
    type: 'income',
  },
  // Common Danish Expenses (classified as Udgift even when CSV number lacks minus sign)
  {
    label: 'Bolig & Husleje',
    keywords: [
      'husleje',
      'bolig',
      'realkredit',
      'totalkredit',
      'ejendomsskat',
      'ejendom',
      'termin',
      'andel energi',
      'ørsted',
      'hofor',
      'elregning',
      'varme',
      'vand',
      'forbrug',
      'rent',
      'heating',
      'electricity',
      'water',
      'utilities',
      'housing',
      'lease',
      'kontorleje',
      'coworking',
      'founders house',
      'bredgade',
      'office',
    ],
    targetByMode: {
      personal: 'Bolig & Forbrug',
      smb: 'Kontorleje & Drift',
    },
    type: 'expense',
  },
  {
    label: 'Kost & Dagligvarer',
    keywords: [
      'kost',
      'dagligvarer',
      'mad',
      'indkøb',
      'føtex',
      'netto',
      'rema 1000',
      'rema',
      'meny',
      'lidl',
      'kvickly',
      'superbrugsen',
      'nemlig',
      'bilka',
      'coop',
      'grocer',
      'food',
    ],
    targetByMode: {
      personal: 'Dagligvarer',
      smb: 'Kontorleje & Drift',
    },
    type: 'expense',
  },
  {
    label: 'Børn & Institution',
    keywords: [
      'børn',
      'institution',
      'vuggestue',
      'børnehave',
      'dagpleje',
      'sfo',
      'fritidshjem',
      'skolepenge',
      'børnebidrag',
      'childcare',
    ],
    targetByMode: {
      personal: 'Børn & Institution',
      smb: 'Drift',
    },
    type: 'expense',
  },
  {
    label: 'Transport',
    keywords: [
      'transport',
      'commute',
      'dsb',
      'rejsekort',
      'pendler',
      'bil',
      'benzin',
      'diesel',
      'brændstof',
      'parkering',
      'easypark',
      'brobizz',
      'circle k',
      'sas ',
      'norwegian',
      'uber',
      'viggo',
      'grøn ejerafgift',
      'vægtafgift',
      'kundetur',
      'rejse',
    ],
    targetByMode: {
      personal: 'Transport',
      smb: 'Rejse & Transport',
    },
    type: 'expense',
  },
  {
    label: 'Forsikring & A-kasse',
    keywords: [
      'forsikring',
      'a-kasse',
      'fagforening',
      'union',
      'unemployment',
      'tryg',
      'topdanmark',
      'alm. brand',
      'gf forsikring',
      'if forsikring',
      'ida ',
      'insurance',
      'liability',
    ],
    targetByMode: {
      personal: 'Forsikring & A-kasse',
      smb: 'Drift',
    },
    type: 'expense',
  },
  {
    label: 'Abonnement & Software',
    keywords: [
      'abonnement',
      'subscription',
      'streaming',
      'netflix',
      'spotify',
      'viaplay',
      'tv2',
      'mobil',
      'mobile',
      'telefon',
      'telmore',
      'yousee',
      'hiper',
      'internet',
      'bredbånd',
      'broadband',
      'icloud',
      'figma',
      'linear',
      'github',
      'vercel',
      'notion',
      'slack',
      'google workspace',
      'adobe',
      'openai',
      'microsoft',
      'saas',
      'licens',
    ],
    targetByMode: {
      personal: 'Abonnementer & Medier',
      smb: 'Software & Licenser',
    },
    type: 'expense',
  },
  {
    label: 'Ferie & Fritid',
    keywords: [
      'ferie',
      'holiday',
      'vacation',
      'travel',
      'fritid',
      'leisure',
      'fitness',
      'sport',
      'restaurant',
      'café',
      'cafe',
      'madklubben',
      'wolt',
      'kaffe',
    ],
    targetByMode: {
      personal: 'Fritid & Øvrigt',
      smb: 'Drift',
    },
    type: 'expense',
  },
  {
    label: 'Diverse & Øvrigt',
    keywords: [
      'diverse',
      'øvrigt',
      'tøj',
      'clothing',
      'tandlæge',
      'dentist',
      'medicin',
      'apotek',
      'gaver',
      'gifts',
      'udgift',
      'omkostning',
    ],
    targetByMode: {
      personal: 'Fritid & Øvrigt',
      smb: 'Drift',
    },
    type: 'expense',
  },
  {
    label: 'Skat & Afgifter',
    keywords: [
      'skat',
      'b-skat',
      'restskat',
      'selskabsskat',
      'momsafregning',
      'momsbetaling',
      'skattestyrelsen',
      'skattekonto',
    ],
    targetByMode: {
      personal: 'Skat & Afgifter',
      smb: 'Skat & Moms',
    },
    type: 'expense',
  },
  {
    label: 'Cloud & Infrastruktur',
    keywords: [
      'aws',
      'amazon web services',
      'cloudflare',
      'azure',
      'google cloud',
      'hetzner',
      'datadog',
      'hosting',
    ],
    targetByMode: {
      personal: 'Abonnementer & Medier',
      smb: 'Cloud & Infrastruktur',
    },
    type: 'expense',
  },
  {
    label: 'Regnskab & Revision',
    keywords: [
      'dinero',
      'e-conomic',
      'billy',
      'beierholm',
      'revisor',
      'regnskab',
      'pwc',
      'deloitte',
      'advokat',
      'revision',
      'audit',
    ],
    targetByMode: {
      personal: 'Forsikring & A-kasse',
      smb: 'Revision & Jura',
    },
    type: 'expense',
  },
  {
    label: 'Marketing & Salg',
    keywords: [
      'linkedin',
      'meta ads',
      'google ads',
      'hubspot',
      'mailchimp',
      'marketing',
      'annoncering',
      'kampagne',
    ],
    targetByMode: {
      personal: 'Fritid & Øvrigt',
      smb: 'Marketing & Salg',
    },
    type: 'expense',
  },
  {
    label: 'Opsparing & Pension',
    keywords: [
      'opsparing',
      'savings',
      'investering',
      'nordnet',
      'saxo',
      'aktiesparekonto',
      'aldersopsparing',
      'pension',
      'buffer',
      'afdrag',
      'lån',
      'gæld',
    ],
    targetByMode: {
      personal: 'Opsparing',
      smb: 'Drift',
    },
    type: 'expense',
  },
];

export function autoCategorizeRow(
  description: string,
  signedAmount: number,
  mode: BudgetMode,
  options?: {
    explicitCategory?: string;
    explicitTypeCell?: string;
    preferExpenseWhenUnsigned?: boolean;
    sectionTypeHint?: 'income' | 'expense' | null;
  }
): { category: string; type: 'income' | 'expense'; matchedRule: string | null } {
  const explicitCat = options?.explicitCategory?.trim();
  const explicitType = parseExplicitTypeCell(options?.explicitTypeCell);
  const searchSpace = `${description} ${explicitCat ?? ''}`.toLowerCase();

  for (const rule of KEYWORD_RULES) {
    if (rule.keywords.some((kw) => searchSpace.includes(kw))) {
      // Section header ("Indtægter" / "Udgifter") takes precedence over keyword type guess
      // unless an explicit CSV Type column overrides it.
      const resolvedType: 'income' | 'expense' =
        explicitType ?? options?.sectionTypeHint ?? rule.type;
      return {
        category: explicitCat || rule.targetByMode[mode],
        type: resolvedType,
        matchedRule: explicitType
          ? 'CSV-kolonne'
          : options?.sectionTypeHint
          ? options.sectionTypeHint === 'income'
            ? 'Sektion: Indtægter'
            : 'Sektion: Udgifter'
          : rule.label,
      };
    }
  }

  if (explicitType) {
    const defaultCat =
      explicitType === 'income'
        ? mode === 'personal'
          ? 'Indkomst'
          : 'Omsætning & Salg'
        : 'Drift';
    return {
      category: explicitCat || defaultCat,
      type: explicitType,
      matchedRule: 'CSV-kolonne',
    };
  }

  if (options?.sectionTypeHint) {
    const isInc = options.sectionTypeHint === 'income';
    return {
      category:
        explicitCat ||
        (isInc
          ? mode === 'personal'
            ? 'Indkomst'
            : 'Omsætning & Salg'
          : 'Drift'),
      type: options.sectionTypeHint,
      matchedRule: isInc ? 'Sektion: Indtægter' : 'Sektion: Udgifter',
    };
  }

  if (signedAmount < 0) {
    return {
      category: explicitCat || 'Drift',
      type: 'expense',
      matchedRule: explicitCat ? 'CSV-kolonne' : null,
    };
  }

  if (options?.preferExpenseWhenUnsigned) {
    return {
      category: explicitCat || 'Drift',
      type: 'expense',
      matchedRule: explicitCat ? 'CSV-kolonne' : null,
    };
  }

  const defaultIncome = mode === 'personal' ? 'Indkomst' : 'Omsætning & Salg';

  return {
    category: explicitCat || defaultIncome,
    type: 'income',
    matchedRule: explicitCat ? 'CSV-kolonne' : 'Positivt beløb',
  };
}

export function buildIsoDateForMonth(
  year: number,
  monthIndex: number,
  timing: PaymentTiming
): string {
  const mm = String(Math.max(1, Math.min(12, monthIndex + 1))).padStart(2, '0');
  const dd =
    timing === 'last_banking_day' ? '28' : timing === 'mid_month' ? '15' : '01';
  return `${year}-${mm}-${dd}`;
}

export function detectFrequencyFromMonths(activeMonths: number[]): CsvPaymentFrequency {
  const sorted = Array.from(
    new Set(activeMonths.filter((m) => m >= 0 && m <= 11))
  ).sort((a, b) => a - b);

  if (sorted.length === 12) return 'monthly';
  if (sorted.length === 1) return 'annual';
  if (sorted.length === 2 && sorted[1] - sorted[0] === 6) return 'semi_annual';
  if (
    sorted.length === 4 &&
    sorted[1] - sorted[0] === 3 &&
    sorted[2] - sorted[1] === 3 &&
    sorted[3] - sorted[2] === 3
  ) {
    return 'quarterly';
  }
  return 'custom';
}

export function getDefaultBillingMonths(
  frequency: CsvPaymentFrequency,
  currentMonths: number[],
  description = ''
): number[] {
  const sorted = Array.from(
    new Set(currentMonths.filter((m) => m >= 0 && m <= 11))
  ).sort((a, b) => a - b);

  if (frequency === 'monthly') {
    return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  }

  if (frequency === 'quarterly') {
    if (
      sorted.length === 4 &&
      sorted[1] - sorted[0] === 3 &&
      sorted[2] - sorted[1] === 3 &&
      sorted[3] - sorted[2] === 3
    ) {
      return sorted;
    }
    const low = description.toLowerCase();
    if (low.includes('termin') || low.includes('realkredit') || low.includes('totalkredit')) {
      return [2, 5, 8, 11];
    }
    if (sorted.length === 1 || (sorted.length > 0 && sorted.length < 12)) {
      const offset = sorted[0] % 3;
      return [offset, offset + 3, offset + 6, offset + 9];
    }
    return [0, 3, 6, 9];
  }

  if (frequency === 'semi_annual') {
    if (sorted.length === 2 && sorted[1] - sorted[0] === 6) {
      return sorted;
    }
    if (sorted.length === 1 || (sorted.length > 0 && sorted.length < 12)) {
      const offset = sorted[0] % 6;
      return [offset, offset + 6];
    }
    return [0, 6];
  }

  if (frequency === 'annual') {
    if (sorted.length >= 1 && sorted.length < 12) {
      return [sorted[0]];
    }
    return [0];
  }

  return sorted.length > 0 ? sorted : [0];
}

export function applyFrequencyToReviewRow(
  row: ReviewCsvTransaction,
  nextFrequency: CsvPaymentFrequency,
  nextBillingMonths: number[],
  nextAmountBasis: CsvAmountBasis,
  year: number
): ReviewCsvTransaction {
  const validMonths = Array.from(
    new Set(nextBillingMonths.filter((m) => m >= 0 && m <= 11))
  ).sort((a, b) => a - b);

  const resolvedMonths =
    validMonths.length > 0
      ? validMonths
      : getDefaultBillingMonths(nextFrequency, row.billingMonths, row.description);

  const count = resolvedMonths.length;
  const monthlyAmountsDkk = new Array<number>(12).fill(0);

  if (nextAmountBasis === 'annual_split') {
    const targetAnnual = Math.max(0, row.baseAnnualTotalDkk);
    const basePerPayment = Math.round((targetAnnual / count) * 100) / 100;
    let allocated = 0;
    resolvedMonths.forEach((mIdx, idx) => {
      if (idx === count - 1) {
        const remainder = Math.round((targetAnnual - allocated) * 100) / 100;
        monthlyAmountsDkk[mIdx] = Math.max(0, remainder);
      } else {
        monthlyAmountsDkk[mIdx] = basePerPayment;
        allocated = Math.round((allocated + basePerPayment) * 100) / 100;
      }
    });
  } else {
    const perPayment = Math.max(0, Math.round(row.baseUnitAmountDkk * 100) / 100);
    for (const mIdx of resolvedMonths) {
      monthlyAmountsDkk[mIdx] = perPayment;
    }
  }

  const annualTotalDkk =
    Math.round(monthlyAmountsDkk.reduce((s, v) => s + v, 0) * 100) / 100;
  const representativePaymentDkk =
    count > 0 ? Math.round((annualTotalDkk / count) * 100) / 100 : 0;

  // Preserve exact explicit CSV date only if single-month & still in that same month
  let nextDate = buildIsoDateForMonth(year, resolvedMonths[0] ?? 0, row.paymentTiming);
  if (row.hasExplicitDate && count === 1) {
    const existingMonth = parseInt(row.date.split('-')[1] ?? '0', 10) - 1;
    if (existingMonth === resolvedMonths[0]) {
      nextDate = row.date;
    }
  }

  return {
    ...row,
    frequency: nextFrequency,
    billingMonths: resolvedMonths,
    amountBasis: nextAmountBasis,
    monthlyAmountsDkk,
    amountDkk: representativePaymentDkk,
    annualTotalDkk,
    activeMonthCount: count,
    date: nextDate,
  };
}

export function formatCsvFrequencyNote(
  frequency: CsvPaymentFrequency,
  billingMonths: number[],
  monthShortNames: readonly string[],
  language: 'da' | 'en'
): string {
  const da = language === 'da';
  const monthsLabel = billingMonths.map((m) => monthShortNames[m] ?? '').filter(Boolean).join(', ');
  if (frequency === 'monthly') {
    return da ? 'CSV · Hver måned (12 mdr.)' : 'CSV · Monthly (12 mo)';
  }
  if (frequency === 'quarterly') {
    return da ? `CSV · Kvartalsvis (${monthsLabel})` : `CSV · Quarterly (${monthsLabel})`;
  }
  if (frequency === 'semi_annual') {
    return da ? `CSV · Halvårligt (${monthsLabel})` : `CSV · Semi-annually (${monthsLabel})`;
  }
  if (frequency === 'annual') {
    return da ? `CSV · Årligt (${monthsLabel})` : `CSV · Annually (${monthsLabel})`;
  }
  return da ? `CSV · Udvalgte måneder (${monthsLabel})` : `CSV · Selected months (${monthsLabel})`;
}

/**
 * Extracts a clean, human-readable item name from a CSV row, avoiding generic
 * placeholders like "Postering 7" whenever a real text label exists in any
 * non-month column.
 */
export function extractCleanRowLabel(
  cols: string[],
  headers: string[],
  mapping: ColumnMapping
): { label: string; hasLabel: boolean } {
  const cleanText = (val: string | undefined) =>
    (val ?? '')
      .replace(/^[\s•·\-–—>]+/, '')
      .replace(/\s+/g, ' ')
      .trim();

  const primary = cleanText(cols[mapping.descriptionIndex]);
  if (primary && Number.isNaN(parseLocalizedAmount(primary))) {
    return { label: primary, hasLabel: true };
  }

  if (mapping.categoryIndex >= 0) {
    const fromCat = cleanText(cols[mapping.categoryIndex]);
    if (fromCat && Number.isNaN(parseLocalizedAmount(fromCat))) {
      return { label: fromCat, hasLabel: true };
    }
  }

  // Fallback scan: find the first non-month, non-total column containing a real text label
  const monthIdxSet = new Set(
    mapping.monthlyColumnIndices.filter((i): i is number => i !== null)
  );
  for (let c = 0; c < cols.length; c++) {
    if (monthIdxSet.has(c)) continue;
    if (c === mapping.amountIndex && mapping.amountMode === 'single') continue;
    if (c === mapping.dateIndex || c === mapping.vatRateIndex) continue;
    if (headers[c] && isLikelyTotalColumnHeader(headers[c])) continue;
    const candidate = cleanText(cols[c]);
    if (candidate && Number.isNaN(parseLocalizedAmount(candidate))) {
      return { label: candidate, hasLabel: true };
    }
  }

  return { label: '', hasLabel: false };
}

export function buildReviewTransactions(
  parsed: ParsedRawCsv,
  mapping: ColumnMapping,
  options: CsvBuildOptions
): ReviewCsvTransaction[] {
  const results: ReviewCsvTransaction[] = [];
  const {
    mode,
    year,
    defaultVatApplicable,
    placementMode,
    selectedMonths,
    sourceCurrency = 'DKK',
    eurRate = DEFAULT_EUR_RATE,
  } = options;
  const toCanonicalDkk = (val: number) =>
    Math.round(convertToDkk(val, sourceCurrency, eurRate) * 100) / 100;

  const hasAnyNegativeAmount = parsed.rows.some((cols) => {
    if (mapping.amountMode === 'monthly_columns') {
      return mapping.monthlyColumnIndices.some((colIdx) => {
        if (colIdx === null) return false;
        const val = parseLocalizedAmount(cols[colIdx] ?? '');
        return !Number.isNaN(val) && val < 0;
      });
    }
    const val = parseLocalizedAmount(cols[mapping.amountIndex] ?? '');
    return !Number.isNaN(val) && val < 0;
  });

  const normalizedSelectedMonths =
    selectedMonths.length > 0
      ? Array.from(new Set(selectedMonths)).sort((a, b) => a - b)
      : [new Date().getMonth()];

  let activeSectionType: 'income' | 'expense' | null = null;

  parsed.rows.forEach((cols, index) => {
    const { label: extractedLabel, hasLabel } = extractCleanRowLabel(
      cols,
      parsed.headers,
      mapping
    );
    const rawCat =
      mapping.categoryIndex >= 0 ? (cols[mapping.categoryIndex] ?? '').trim() : undefined;
    const rawTypeCell =
      mapping.typeIndex >= 0 ? (cols[mapping.typeIndex] ?? '').trim() : undefined;
    const rawVat =
      mapping.vatRateIndex >= 0 ? cols[mapping.vatRateIndex] : undefined;
    const rawPayDay =
      mapping.paymentDayIndex >= 0 ? cols[mapping.paymentDayIndex] : undefined;
    const rawDate =
      mapping.dateIndex >= 0 ? (cols[mapping.dateIndex] ?? '').trim() : '';

    if (mapping.amountMode === 'monthly_columns') {
      const monthlyAmountsDkk = new Array<number>(12).fill(0);
      let signedSum = 0;
      let activeMonthCount = 0;
      let firstActiveMonth = 0;
      let foundFirst = false;

      for (let m = 0; m < 12; m++) {
        const colIdx = mapping.monthlyColumnIndices[m];
        if (colIdx === null) continue;
        const parsedVal = parseLocalizedAmount(cols[colIdx] ?? '');
        if (!Number.isNaN(parsedVal) && parsedVal !== 0) {
          const absRounded = toCanonicalDkk(Math.abs(parsedVal));
          monthlyAmountsDkk[m] = absRounded;
          signedSum += toCanonicalDkk(parsedVal);
          activeMonthCount++;
          if (!foundFirst) {
            firstActiveMonth = m;
            foundFirst = true;
          }
        }
      }

      // Track section divider rows (e.g. "INDTÆGTER" / "UDGIFTER" with no numbers)
      if (activeMonthCount === 0) {
        const sectionHint = detectSectionHeaderType(extractedLabel);
        if (sectionHint) activeSectionType = sectionHint;
        return;
      }

      const description = hasLabel ? extractedLabel : 'Unavngivet sumrække';
      const summaryRow =
        !hasLabel || isSummaryOrTotalRow(description, rawCat, rawTypeCell);

      const annualTotalDkk =
        Math.round(monthlyAmountsDkk.reduce((s, v) => s + v, 0) * 100) / 100;
      const representativeMonthlyDkk =
        Math.round((annualTotalDkk / activeMonthCount) * 100) / 100;

      const { category, type, matchedRule } = autoCategorizeRow(
        description,
        signedSum,
        mode,
        {
          explicitCategory: rawCat,
          explicitTypeCell: rawTypeCell,
          preferExpenseWhenUnsigned: !hasAnyNegativeAmount,
          sectionTypeHint: activeSectionType,
        }
      );

      const vatExemptHint =
        category.toLowerCase().includes('løn') ||
        category.toLowerCase().includes('payroll') ||
        category.toLowerCase().includes('forsikring') ||
        category.toLowerCase().includes('insurance') ||
        category.toLowerCase().includes('skat');

      const parsedVat = parseVatRateCell(rawVat);
      const vatRateCode: VatRateCode =
        parsedVat !== null
          ? parsedVat
          : mode !== 'personal' && defaultVatApplicable && !vatExemptHint
          ? '25'
          : '0';

      const paymentTiming = parsePaymentTimingCell(
        rawPayDay,
        null,
        mapping.defaultPaymentTiming
      );
      const isoDate = buildIsoDateForMonth(year, firstActiveMonth, paymentTiming);

      const billingMonths = monthlyAmountsDkk
        .map((v, mIdx) => (v > 0 ? mIdx : -1))
        .filter((mIdx) => mIdx >= 0);
      const detectedFrequency = detectFrequencyFromMonths(billingMonths);

      results.push({
        rowId: `csv-row-${index}`,
        selected: !summaryRow,
        isSummaryRow: summaryRow,
        date: isoDate,
        hasExplicitDate: false,
        description,
        category,
        type,
        monthlyAmountsDkk,
        amountDkk: representativeMonthlyDkk,
        annualTotalDkk,
        activeMonthCount,
        fromMonthlyColumns: true,
        frequency: detectedFrequency,
        billingMonths,
        amountBasis: 'per_payment',
        baseUnitAmountDkk: representativeMonthlyDkk,
        baseAnnualTotalDkk: annualTotalDkk,
        vatRateCode,
        vatApplicable: vatRateCode === '25',
        paymentTiming,
        autoMatchedRule: matchedRule,
      });
      return;
    }

    // Single Amount Column Mode
    const rawAmt = cols[mapping.amountIndex] ?? '';
    const numeric = parseLocalizedAmount(rawAmt);
    if (Number.isNaN(numeric) || numeric === 0) {
      const sectionHint = detectSectionHeaderType(extractedLabel);
      if (sectionHint) activeSectionType = sectionHint;
      return;
    }

    const description = hasLabel ? extractedLabel : 'Unavngivet sumrække';
    const summaryRow =
      !hasLabel || isSummaryOrTotalRow(description, rawCat, rawTypeCell);

    const absAmount = toCanonicalDkk(Math.abs(numeric));
    const explicitDate = tryParseCsvDate(rawDate);

    const { category, type, matchedRule } = autoCategorizeRow(
      description,
      numeric,
      mode,
      {
        explicitCategory: rawCat,
        explicitTypeCell: rawTypeCell,
        preferExpenseWhenUnsigned: !hasAnyNegativeAmount,
        sectionTypeHint: activeSectionType,
      }
    );

    const vatExemptHint =
      category.toLowerCase().includes('løn') ||
      category.toLowerCase().includes('payroll') ||
      category.toLowerCase().includes('forsikring') ||
      category.toLowerCase().includes('insurance') ||
      category.toLowerCase().includes('skat');

    const parsedVat = parseVatRateCell(rawVat);
    const vatRateCode: VatRateCode =
      parsedVat !== null
        ? parsedVat
        : mode !== 'personal' && defaultVatApplicable && !vatExemptHint
        ? '25'
        : '0';

    const paymentTiming = parsePaymentTimingCell(
      rawPayDay,
      explicitDate,
      mapping.defaultPaymentTiming
    );

    const monthlyAmountsDkk = new Array<number>(12).fill(0);
    let canonicalDate: string;

    if (placementMode === 'repeat_all') {
      for (let m = 0; m < 12; m++) monthlyAmountsDkk[m] = absAmount;
      canonicalDate = explicitDate ?? buildIsoDateForMonth(year, 0, paymentTiming);
    } else if (placementMode === 'selected_months' || !explicitDate) {
      for (const m of normalizedSelectedMonths) {
        if (m >= 0 && m < 12) monthlyAmountsDkk[m] = absAmount;
      }
      canonicalDate = buildIsoDateForMonth(
        year,
        normalizedSelectedMonths[0] ?? 0,
        paymentTiming
      );
    } else {
      const monthPart = parseInt(explicitDate.split('-')[1] ?? '1', 10);
      const monthIdx = Number.isFinite(monthPart)
        ? Math.max(0, Math.min(11, monthPart - 1))
        : 0;
      monthlyAmountsDkk[monthIdx] = absAmount;
      canonicalDate = explicitDate;
    }

    const activeMonthCount = monthlyAmountsDkk.filter((v) => v > 0).length;
    const annualTotalDkk =
      Math.round(monthlyAmountsDkk.reduce((s, v) => s + v, 0) * 100) / 100;
    const billingMonths = monthlyAmountsDkk
      .map((v, mIdx) => (v > 0 ? mIdx : -1))
      .filter((mIdx) => mIdx >= 0);
    const detectedFrequency = detectFrequencyFromMonths(billingMonths);

    results.push({
      rowId: `csv-row-${index}`,
      selected: !summaryRow,
      isSummaryRow: summaryRow,
      date: canonicalDate,
      hasExplicitDate: Boolean(explicitDate),
      description,
      category,
      type,
      monthlyAmountsDkk,
      amountDkk: absAmount,
      annualTotalDkk,
      activeMonthCount,
      fromMonthlyColumns: false,
      frequency: detectedFrequency,
      billingMonths,
      amountBasis: 'per_payment',
      baseUnitAmountDkk: absAmount,
      baseAnnualTotalDkk: absAmount,
      vatRateCode,
      vatApplicable: vatRateCode === '25',
      paymentTiming,
      autoMatchedRule: matchedRule,
    });
  });

  return results;
}

export function exportWorkspaceToCsv(
  workspace: WorkspaceDataset,
  language: 'da' | 'en' = 'da'
): void {
  const da = language === 'da';
  const includeVatTax = workspace.mode !== 'personal';
  const headers = includeVatTax
    ? da
      ? [
          'Dato',
          'Beskrivelse',
          'Kategori',
          'Type',
          'Status',
          'Beløbstilstand',
          'Momssats',
          'Betalingsdag',
          'Skat & Regnskab',
          'Netto (DKK)',
          'Moms (DKK)',
          'Brutto (DKK)',
        ]
      : [
          'Date',
          'Description',
          'Category',
          'Type',
          'Status',
          'Input Mode',
          'VAT Rate',
          'Payment Day',
          'Tax Tag',
          'Net Amount (DKK)',
          'VAT (DKK)',
          'Gross Amount (DKK)',
        ]
    : da
      ? [
          'Dato',
          'Beskrivelse',
          'Kategori',
          'Type',
          'Status',
          'Betalingsdag',
          'Beløb (DKK)',
        ]
      : [
          'Date',
          'Description',
          'Category',
          'Type',
          'Status',
          'Payment Day',
          'Amount (DKK)',
        ];

  const rows = workspace.transactions.map((tx: Transaction) => {
    const sign = tx.type === 'income' ? 1 : -1;
    const payDayLabel = da
      ? tx.paymentTiming === 'last_banking_day'
        ? 'Sidste bankdag'
        : tx.paymentTiming === 'mid_month'
        ? '15.'
        : '1. bankdag'
      : tx.paymentTiming === 'last_banking_day'
        ? 'Last banking day'
        : tx.paymentTiming === 'mid_month'
        ? '15th'
        : '1st banking day';

    if (!includeVatTax) {
      return [
        tx.date,
        `"${tx.description.replace(/"/g, '""')}"`,
        `"${tx.category.replace(/"/g, '""')}"`,
        tx.type,
        tx.status,
        payDayLabel,
        (sign * tx.enteredAmountDkk).toFixed(2),
      ].join(';');
    }

    const vat = tx.vatRateCode === '25' ? Math.round(tx.amountDkk * 0.25 * 100) / 100 : 0;
    const gross = Math.round((tx.amountDkk + vat) * 100) / 100;
    return [
      tx.date,
      `"${tx.description.replace(/"/g, '""')}"`,
      `"${tx.category.replace(/"/g, '""')}"`,
      tx.type,
      tx.status,
      tx.amountInputMode,
      tx.vatRateCode,
      payDayLabel,
      tx.taxTag,
      (sign * tx.amountDkk).toFixed(2),
      (sign * vat).toFixed(2),
      (sign * gross).toFixed(2),
    ].join(';');
  });

  const slug = workspace.workspaceName
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  const partitionTag = workspace.mode === 'personal' ? 'privat' : 'virksomhed';
  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `maybee-budget-${partitionTag}-${slug || workspace.mode}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
