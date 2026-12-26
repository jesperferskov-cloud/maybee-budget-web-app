import * as XLSX from 'xlsx';
import {
  CurrencyCode,
  LanguageCode,
  Transaction,
  WorkspaceDataset,
} from '../types/budget';
import {
  AnnualBudgetSummary,
  buildEffectiveAnnualPlan,
  computeAnnualBudgetSummary,
  getDefaultAnnualBasis,
  getLineItemMonthlyValues,
} from './annualCalculations';
import {
  computeWorkspaceMetrics,
  DerivedMetrics,
  isVatAndTaxEnabled,
  round2,
} from './calculations';
import { convertFromDkk } from './format';
import {
  getBusinessSubTypeLabel,
  getModeLabel,
  getMonthShortNames,
} from './i18n';

const SAVINGS_KEYWORDS = [
  'opsparing',
  'månedsopsparing',
  'savings',
  'aktiesparekonto',
  'aldersopsparing',
  'pension',
  'buffer',
  'nødfond',
  'emergency fund',
  'investering',
];

function isSavingsRow(
  title: string,
  category: string,
  savingsCategoryNames: Set<string>,
  explicitIsSavings?: boolean
): boolean {
  if (typeof explicitIsSavings === 'boolean') return explicitIsSavings;
  const normCat = category.trim().toLowerCase();
  if (normCat && savingsCategoryNames.has(normCat)) return true;
  const combined = `${normCat} ${title.trim().toLowerCase()}`;
  return SAVINGS_KEYWORDS.some((kw) => combined.includes(kw));
}

export interface MatrixExportRow {
  id: string;
  label: string;
  itemCount?: number;
  monthlyDkk: number[]; // length 12
  annualDkk: number;
  avgMonthlyDkk: number;
}

export interface BudgetReportModel {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  year: number;
  modeLabel: string;
  subTypeLabel: string | null;
  vatEnabled: boolean;
  basis: 'net' | 'gross';
  exportDateFormatted: string;
  exportDateTimeFormatted: string;
  exportDateIso: string;
  monthLabels: readonly string[];
  metrics: DerivedMetrics;
  annualSummary: AnnualBudgetSummary;
  /** Primary displayed fixed monthly transfer (actual if active, else recommended) */
  effectiveFixedTransferMonthlyDkk: number;
  /** True when user has actively entered transfers; false when showing recommended transfer */
  usingRecommendedTransfer: boolean;
  incomeRows: MatrixExportRow[];
  totalIncomeMonthlyDkk: number[];
  expenseCategoryRows: MatrixExportRow[];
  totalOperatingExpenseMonthlyDkk: number[];
  totalOperatingExpenseAnnualDkk: number;
  savingsRows: MatrixExportRow[];
  totalSavingsMonthlyDkk: number[];
  totalSavingsAnnualDkk: number;
  /** Planned savings goals monthly contribution if not already entered as matrix expense items */
  plannedSavingsGoalsMonthlyDkk: number;
  totalBudgetExpenseMonthlyDkk: number[];
  transferMonthlyDkk: number[];
  budgetAccountEndMonthlyDkk: number[];
  disposableSalaryMonthlyDkk: number[];
  transactions: Transaction[];
}

export function buildBudgetReportModel(
  workspace: WorkspaceDataset,
  language: LanguageCode,
  currency: CurrencyCode,
  eurRate: number
): BudgetReportModel {
  const da = language === 'da';
  const vatEnabled = isVatAndTaxEnabled(workspace);
  const basis = getDefaultAnnualBasis(workspace);
  const { effectivePlan } = buildEffectiveAnnualPlan(workspace);
  const annualSummary = computeAnnualBudgetSummary(effectivePlan, basis);
  const metrics = computeWorkspaceMetrics(workspace);
  const monthLabels = getMonthShortNames(language);

  const savingsCategoryNames = new Set(
    workspace.budgets
      .filter((b) => b.group === 'savings')
      .map((b) => b.name.trim().toLowerCase())
  );

  // 1. Income rows (grouped cleanly by title/category if > 8, else line items)
  const incomeMap = new Map<string, { label: string; monthly: number[]; count: number }>();
  const expenseCatMap = new Map<string, { label: string; monthly: number[]; count: number }>();
  const savingsCatMap = new Map<string, { label: string; monthly: number[]; count: number }>();

  for (const item of effectivePlan.items) {
    const { values, annualTotal } = getLineItemMonthlyValues(item, basis);
    if (Math.abs(annualTotal) < 0.005) continue;

    if (item.type === 'income') {
      const label = item.title?.trim() || item.category?.trim() || (da ? 'Indtægt' : 'Income');
      const key = label.toLowerCase();
      const existing = incomeMap.get(key);
      if (existing) {
        for (let m = 0; m < 12; m++) existing.monthly[m] = round2(existing.monthly[m] + values[m]);
        existing.count += 1;
      } else {
        incomeMap.set(key, { label, monthly: [...values], count: 1 });
      }
    } else {
      const catLabel = item.category?.trim() || (da ? 'Øvrige udgifter' : 'Other Expenses');
      const isSav = isSavingsRow(
        item.title,
        catLabel,
        savingsCategoryNames,
        item.isSavings
      );
      const targetMap = isSav ? savingsCatMap : expenseCatMap;
      const key = catLabel.toLowerCase();
      const existing = targetMap.get(key);
      if (existing) {
        for (let m = 0; m < 12; m++) existing.monthly[m] = round2(existing.monthly[m] + values[m]);
        existing.count += 1;
      } else {
        targetMap.set(key, { label: catLabel, monthly: [...values], count: 1 });
      }
    }
  }

  const toRows = (
    map: Map<string, { label: string; monthly: number[]; count: number }>,
    prefix: string
  ): MatrixExportRow[] =>
    Array.from(map.entries())
      .map(([key, entry]) => {
        const annual = round2(entry.monthly.reduce((s, v) => s + v, 0));
        return {
          id: `${prefix}-${key}`,
          label: entry.label,
          itemCount: entry.count,
          monthlyDkk: entry.monthly,
          annualDkk: annual,
          avgMonthlyDkk: round2(annual / 12),
        };
      })
      .sort((a, b) => b.annualDkk - a.annualDkk);

  const incomeRows = toRows(incomeMap, 'inc');
  const expenseCategoryRows = toRows(expenseCatMap, 'exp');
  const savingsRows = toRows(savingsCatMap, 'sav');

  const sumMonthly = (rows: MatrixExportRow[]): number[] => {
    const out = new Array<number>(12).fill(0);
    for (const r of rows) {
      for (let m = 0; m < 12; m++) out[m] = round2(out[m] + r.monthlyDkk[m]);
    }
    return out;
  };

  const totalIncomeMonthlyDkk = annualSummary.months.map((m) => m.incomeDkk);
  const totalOperatingExpenseMonthlyDkk = sumMonthly(expenseCategoryRows);
  const totalOperatingExpenseAnnualDkk = round2(
    totalOperatingExpenseMonthlyDkk.reduce((s, v) => s + v, 0)
  );
  const totalSavingsMonthlyDkk = sumMonthly(savingsRows);
  const totalSavingsAnnualDkk = round2(
    totalSavingsMonthlyDkk.reduce((s, v) => s + v, 0)
  );
  const plannedSavingsGoalsMonthlyDkk = round2(
    workspace.savingsGoals.reduce((sum, g) => sum + (g.monthlyContributionDkk || 0), 0)
  );

  const totalBudgetExpenseMonthlyDkk = annualSummary.months.map((m) => m.budgetExpenseDkk);
  const transferMonthlyDkk = annualSummary.months.map((m) => m.transferDkk);
  const budgetAccountEndMonthlyDkk = annualSummary.months.map((m) => m.budgetAccountEndDkk);

  const usingRecommendedTransfer = !annualSummary.hasActiveBudgetTransfer;
  const effectiveFixedTransferMonthlyDkk = annualSummary.hasActiveBudgetTransfer
    ? annualSummary.currentAvgMonthlyTransferDkk
    : annualSummary.fixedBudgetTransferDkk;

  const disposableSalaryMonthlyDkk = annualSummary.months.map((m) =>
    annualSummary.hasActiveBudgetTransfer
      ? m.disposableSalaryDkk
      : m.projectedDisposableSalaryDkk
  );

  const now = new Date();
  const pad2 = (v: number) => String(v).padStart(2, '0');
  const exportDateIso = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const exportDateFormatted = `${pad2(now.getDate())}.${pad2(now.getMonth() + 1)}.${now.getFullYear()}`;
  const exportDateTimeFormatted = `${exportDateFormatted}, ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

  const sortedTransactions = [...workspace.transactions].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  return {
    workspace,
    language,
    currency,
    eurRate,
    year: workspace.annualPlan.year,
    modeLabel: getModeLabel(workspace.mode, language),
    subTypeLabel:
      workspace.mode === 'smb'
        ? getBusinessSubTypeLabel(workspace.businessSubType ?? 'operating', language)
        : null,
    vatEnabled,
    basis,
    exportDateFormatted,
    exportDateTimeFormatted,
    exportDateIso,
    monthLabels,
    metrics,
    annualSummary,
    effectiveFixedTransferMonthlyDkk,
    usingRecommendedTransfer,
    incomeRows,
    totalIncomeMonthlyDkk,
    expenseCategoryRows,
    totalOperatingExpenseMonthlyDkk,
    totalOperatingExpenseAnnualDkk,
    savingsRows,
    totalSavingsMonthlyDkk,
    totalSavingsAnnualDkk,
    plannedSavingsGoalsMonthlyDkk,
    totalBudgetExpenseMonthlyDkk,
    transferMonthlyDkk,
    budgetAccountEndMonthlyDkk,
    disposableSalaryMonthlyDkk,
    transactions: sortedTransactions,
  };
}

function toDisplayNum(amountDkk: number, currency: CurrencyCode, eurRate: number): number {
  return round2(convertFromDkk(amountDkk, currency, eurRate));
}

function slugifyBudgetName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/æ/g, 'ae')
      .replace(/ø/g, 'oe')
      .replace(/å/g, 'aa')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'budget'
  );
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates a formatted client-side Excel (.xlsx) workbook via SheetJS with two core tabs:
 * 1) "Overblik & Overførsel" (KPIs, Lønkonto -> Budgetkonto transfer, Startsaldo, monthly closing balances)
 * 2) "12-Måneders Matrix" (Jan–Dec + Hele året + Gns./md. with real numeric cells)
 * Optionally includes a 3rd tab "Enkeltposteringer" when includeTransactions is true.
 */
export function exportBudgetToExcel(
  model: BudgetReportModel,
  options?: { includeTransactions?: boolean }
): string {
  const da = model.language === 'da';
  const cur = model.currency;
  const rate = model.eurRate;
  const n = (dkk: number) => toDisplayNum(dkk, cur, rate);
  const s = model.annualSummary;

  const wb = XLSX.utils.book_new();

  // ---- TAB 1: Overblik & Overførsel ----
  const tab1Name = da ? 'Overblik & Overførsel' : 'Overview & Transfer';
  const disposableAnnualDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryAnnualDkk
    : s.projectedDisposableSalaryAnnualDkk;
  const disposableMonthlyDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryMonthlyAvgDkk
    : s.projectedDisposableSalaryMonthlyAvgDkk;

  const overviewRows: (string | number)[][] = [
    [`maybee budget · ${da ? 'Budgetrapport' : 'Budget Report'}`, model.workspace.workspaceName],
    [da ? 'Budgettype' : 'Budget Type', model.subTypeLabel ? `${model.modeLabel} · ${model.subTypeLabel}` : model.modeLabel],
    [da ? 'Budget år' : 'Budget year', model.year],
    [da ? 'Valuta' : 'Currency', cur === 'DKK' ? 'DKK (kr.)' : `EUR (1 EUR = ${rate.toFixed(2)} DKK)`],
    [da ? 'Eksporteret' : 'Exported', model.exportDateTimeFormatted],
    [],
    [da ? 'NØGLETAL (KPI)' : 'KEY FINANCIAL METRICS', da ? `Hele året (${cur})` : `Full Year (${cur})`, da ? `Gns. / md. (${cur})` : `Avg. / mo (${cur})`],
    [da ? 'Indtægter i alt' : 'Total Income', n(s.totalIncomeDkk), n(s.avgMonthlyIncomeDkk)],
    [da ? 'Budgetudgifter i alt' : 'Total Budget Expenses', n(s.totalBudgetExpenseDkk), n(s.avgMonthlyExpenseDkk)],
    [
      da ? 'Fast månedlig overførsel til budgetkonto' : 'Fixed Monthly Transfer to Budget Account',
      n(model.effectiveFixedTransferMonthlyDkk * 12),
      n(model.effectiveFixedTransferMonthlyDkk),
    ],
    [
      da ? 'Tilbage på lønkonto / Disponibel' : 'Remaining on Salary Account / Disposable',
      n(disposableAnnualDkk),
      n(disposableMonthlyDkk),
    ],
    [],
    [da ? 'LØNKONTO → FAST OVERFØRSEL → BUDGETKONTO' : 'SALARY ACCOUNT → FIXED TRANSFER → BUDGET ACCOUNT', da ? `Beløb (${cur})` : `Amount (${cur})`, da ? 'Bemærkning' : 'Note'],
    [da ? 'Startsaldo på budgetkonto (Primo)' : 'Opening Balance (Budget Account)', n(s.openingBalanceDkk), da ? 'Indgang til januar' : 'Entering January'],
    [da ? 'Målbuffer / Reserve' : 'Target Reserve / Buffer', n(model.workspace.annualPlan.targetReserveDkk), da ? 'Ønsket minimumssaldo' : 'Target minimum floor'],
    [
      da ? 'Anbefalet fast overførsel / md.' : 'Recommended Fixed Transfer / mo',
      n(s.fixedBudgetTransferDkk),
      da ? `Dækker spidsbelastning (${model.monthLabels[s.fixedBudgetTransferPeakMonthIndex]})` : `Covers peak month (${model.monthLabels[s.fixedBudgetTransferPeakMonthIndex]})`,
    ],
    [
      da ? 'Aktuel planlagt overførsel / md.' : 'Current Planned Transfer / mo',
      n(s.currentAvgMonthlyTransferDkk),
      s.hasActiveBudgetTransfer
        ? da ? 'Aktiv i 12-mdr. budget' : 'Active in 12-mo plan'
        : da ? 'Ikke indtastet (viser anbefaling)' : 'Not entered (showing recommendation)',
    ],
    [
      da ? 'Laveste budgetkonto-saldo i året' : 'Lowest Budget Account Balance',
      n(s.budgetAccountMinBalanceDkk),
      model.monthLabels[s.budgetAccountLowestMonthIndex],
    ],
    [
      da ? 'Budgetkonto slutsaldo (Dec)' : 'Budget Account Year-End Balance (Dec)',
      n(s.budgetAccountYearEndDkk),
      da ? 'Ultimo december' : 'End of December',
    ],
    [],
    [
      da ? 'MÅNEDLIGE SLUTSALDI (JAN–DEC)' : 'MONTHLY CLOSING BALANCES (JAN–DEC)',
      ...model.monthLabels,
      da ? 'Hele året' : 'Full Year',
      da ? 'Gns./md.' : 'Avg./mo',
    ],
    [
      da ? 'Indtægter' : 'Income',
      ...model.totalIncomeMonthlyDkk.map(n),
      n(s.totalIncomeDkk),
      n(s.avgMonthlyIncomeDkk),
    ],
    [
      da ? 'Budgetudgifter' : 'Budget Expenses',
      ...model.totalBudgetExpenseMonthlyDkk.map(n),
      n(s.totalBudgetExpenseDkk),
      n(s.avgMonthlyExpenseDkk),
    ],
    [
      da ? 'Fast overførsel' : 'Fixed Transfer',
      ...model.transferMonthlyDkk.map(n),
      n(s.totalTransferDkk),
      n(s.currentAvgMonthlyTransferDkk),
    ],
    [
      da ? 'Budgetkonto slutsaldo' : 'Budget Account Closing Balance',
      ...model.budgetAccountEndMonthlyDkk.map(n),
      n(s.budgetAccountYearEndDkk),
      n(model.budgetAccountEndMonthlyDkk.reduce((a, b) => a + b, 0) / 12),
    ],
    [
      da ? 'Tilbage på lønkonto' : 'Remaining on Salary Account',
      ...model.disposableSalaryMonthlyDkk.map(n),
      n(disposableAnnualDkk),
      n(disposableMonthlyDkk),
    ],
  ];

  const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
  wsOverview['!cols'] = [
    { wch: 42 },
    { wch: 16 },
    { wch: 16 },
    ...Array.from({ length: 12 }, () => ({ wch: 13 })),
  ];
  applyNumericFormat(wsOverview, '#,##0.00');
  XLSX.utils.book_append_sheet(wb, wsOverview, tab1Name);

  // ---- TAB 2: 12-Måneders Matrix ----
  const tab2Name = da ? '12-Måneders Matrix' : '12-Month Matrix';
  const matrixHeader = [
    da ? 'Kategori / Post' : 'Category / Line Item',
    ...model.monthLabels,
    da ? 'Hele året' : 'Full Year',
    da ? 'Gns./md.' : 'Avg./mo',
  ];

  const matrixRows: (string | number)[][] = [matrixHeader];

  // Income section
  matrixRows.push([da ? 'INDTÆGTER' : 'INCOME']);
  for (const row of model.incomeRows) {
    matrixRows.push([
      row.label,
      ...row.monthlyDkk.map(n),
      n(row.annualDkk),
      n(row.avgMonthlyDkk),
    ]);
  }
  matrixRows.push([
    da ? 'Indtægter i alt' : 'Total Income',
    ...model.totalIncomeMonthlyDkk.map(n),
    n(s.totalIncomeDkk),
    n(s.avgMonthlyIncomeDkk),
  ]);
  matrixRows.push([]);

  // Expense categories section
  matrixRows.push([da ? 'UDGIFTSKATEGORIER' : 'EXPENSE CATEGORIES']);
  for (const row of model.expenseCategoryRows) {
    matrixRows.push([
      row.label,
      ...row.monthlyDkk.map(n),
      n(row.annualDkk),
      n(row.avgMonthlyDkk),
    ]);
  }
  if (model.savingsRows.length > 0) {
    matrixRows.push([
      da ? 'Drifts- og faste udgifter i alt' : 'Operating & Regular Expenses Subtotal',
      ...model.totalOperatingExpenseMonthlyDkk.map(n),
      n(model.totalOperatingExpenseAnnualDkk),
      n(model.totalOperatingExpenseAnnualDkk / 12),
    ]);
    matrixRows.push([]);
    matrixRows.push([da ? 'OPSPARING' : 'SAVINGS']);
    for (const row of model.savingsRows) {
      matrixRows.push([
        row.label,
        ...row.monthlyDkk.map(n),
        n(row.annualDkk),
        n(row.avgMonthlyDkk),
      ]);
    }
    matrixRows.push([
      da ? 'Opsparing i alt' : 'Total Savings',
      ...model.totalSavingsMonthlyDkk.map(n),
      n(model.totalSavingsAnnualDkk),
      n(model.totalSavingsAnnualDkk / 12),
    ]);
  } else if (model.plannedSavingsGoalsMonthlyDkk > 0) {
    matrixRows.push([]);
    matrixRows.push([da ? 'OPSPARINGSMÅL (PLANLAGT)' : 'SAVINGS GOALS (PLANNED)']);
    const goalMonthly = new Array<number>(12).fill(model.plannedSavingsGoalsMonthlyDkk);
    matrixRows.push([
      da ? 'Planlagt månedlig opsparing' : 'Planned Monthly Savings',
      ...goalMonthly.map(n),
      n(model.plannedSavingsGoalsMonthlyDkk * 12),
      n(model.plannedSavingsGoalsMonthlyDkk),
    ]);
  }

  matrixRows.push([]);
  matrixRows.push([
    da ? 'Budgetudgifter i alt' : 'Total Budget Expenses',
    ...model.totalBudgetExpenseMonthlyDkk.map(n),
    n(s.totalBudgetExpenseDkk),
    n(s.avgMonthlyExpenseDkk),
  ]);
  matrixRows.push([
    da ? 'Fast overførsel til budgetkonto' : 'Fixed Transfer to Budget Account',
    ...model.transferMonthlyDkk.map(n),
    n(s.totalTransferDkk),
    n(s.currentAvgMonthlyTransferDkk),
  ]);
  matrixRows.push([
    da ? 'Budgetkonto slutsaldo' : 'Budget Account Closing Balance',
    ...model.budgetAccountEndMonthlyDkk.map(n),
    n(s.budgetAccountYearEndDkk),
    n(model.budgetAccountEndMonthlyDkk.reduce((a, b) => a + b, 0) / 12),
  ]);
  matrixRows.push([
    da ? 'Tilbage på lønkonto' : 'Remaining on Salary Account',
    ...model.disposableSalaryMonthlyDkk.map(n),
    n(disposableAnnualDkk),
    n(disposableMonthlyDkk),
  ]);

  const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
  wsMatrix['!cols'] = [
    { wch: 34 },
    ...Array.from({ length: 12 }, () => ({ wch: 12 })),
    { wch: 14 },
    { wch: 13 },
  ];
  applyNumericFormat(wsMatrix, '#,##0.00');
  XLSX.utils.book_append_sheet(wb, wsMatrix, tab2Name);

  // Optional Tab 3: Enkeltposteringer
  if (options?.includeTransactions && model.transactions.length > 0) {
    const tab3Name = da ? 'Enkeltposteringer' : 'Transactions';
    const txRows: (string | number)[][] = [
      da
        ? ['Dato', 'Beskrivelse', 'Kategori', 'Type', 'Status', `Beløb (${cur})`]
        : ['Date', 'Description', 'Category', 'Type', 'Status', `Amount (${cur})`],
      ...model.transactions.map((tx) => {
        const sign = tx.type === 'income' ? 1 : -1;
        const baseAmt = model.vatEnabled ? tx.amountDkk : tx.enteredAmountDkk;
        return [
          tx.date,
          tx.description,
          tx.category,
          tx.type,
          tx.status,
          n(sign * baseAmt),
        ];
      }),
    ];
    const wsTx = XLSX.utils.aoa_to_sheet(txRows);
    wsTx['!cols'] = [
      { wch: 12 },
      { wch: 34 },
      { wch: 22 },
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
    ];
    applyNumericFormat(wsTx, '#,##0.00');
    XLSX.utils.book_append_sheet(wb, wsTx, tab3Name);
  }

  const slug = slugifyBudgetName(model.workspace.workspaceName);
  const filename = `maybee-budget-${slug}-${model.year}-${model.exportDateIso}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function applyNumericFormat(ws: XLSX.WorkSheet, format: string): void {
  const ref = ws['!ref'];
  if (!ref) return;
  const range = XLSX.utils.decode_range(ref);
  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (cell && cell.t === 'n') {
        // Keep 4-digit year integer unformatted
        if (R === 2 && C === 1 && cell.v >= 1900 && cell.v <= 2100) {
          cell.z = '0';
        } else {
          cell.z = format;
        }
      }
    }
  }
}

function formatDanishCsvDecimal(
  amountDkk: number,
  currency: CurrencyCode,
  eurRate: number
): string {
  const val = toDisplayNum(amountDkk, currency, eurRate);
  return val.toFixed(2).replace('.', ',');
}

function escapeCsvField(val: string): string {
  if (val.includes(';') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

/**
 * Generates a UTF-8 BOM semicolon-delimited CSV with Danish decimal comma formatting
 * for immediate drag-and-drop opening in Danish Excel / Apple Numbers.
 */
export function exportBudgetToDanishCsv(model: BudgetReportModel): string {
  const da = model.language === 'da';
  const cur = model.currency;
  const rate = model.eurRate;
  const f = (dkk: number) => formatDanishCsvDecimal(dkk, cur, rate);
  const s = model.annualSummary;

  const disposableAnnualDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryAnnualDkk
    : s.projectedDisposableSalaryAnnualDkk;
  const disposableMonthlyDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryMonthlyAvgDkk
    : s.projectedDisposableSalaryMonthlyAvgDkk;

  const lines: string[][] = [
    ['maybee budget', model.workspace.workspaceName, `${da ? 'Budget år' : 'Budget year'} ${model.year}`, cur, model.exportDateTimeFormatted],
    [
      da ? 'Startsaldo (Primo)' : 'Opening Balance',
      f(s.openingBalanceDkk),
      da ? 'Fast månedlig overførsel' : 'Fixed Monthly Transfer',
      f(model.effectiveFixedTransferMonthlyDkk),
    ],
    [],
    [
      da ? 'Kategori / Post' : 'Category / Line Item',
      ...model.monthLabels,
      da ? 'Hele året' : 'Full Year',
      da ? 'Gns./md.' : 'Avg./mo',
    ],
    [da ? 'INDTÆGTER' : 'INCOME'],
    ...model.incomeRows.map((r) => [
      r.label,
      ...r.monthlyDkk.map(f),
      f(r.annualDkk),
      f(r.avgMonthlyDkk),
    ]),
    [
      da ? 'Indtægter i alt' : 'Total Income',
      ...model.totalIncomeMonthlyDkk.map(f),
      f(s.totalIncomeDkk),
      f(s.avgMonthlyIncomeDkk),
    ],
    [],
    [da ? 'UDGIFTSKATEGORIER' : 'EXPENSE CATEGORIES'],
    ...model.expenseCategoryRows.map((r) => [
      r.label,
      ...r.monthlyDkk.map(f),
      f(r.annualDkk),
      f(r.avgMonthlyDkk),
    ]),
  ];

  if (model.savingsRows.length > 0) {
    lines.push([]);
    lines.push([da ? 'OPSPARING' : 'SAVINGS']);
    for (const r of model.savingsRows) {
      lines.push([r.label, ...r.monthlyDkk.map(f), f(r.annualDkk), f(r.avgMonthlyDkk)]);
    }
    lines.push([
      da ? 'Opsparing i alt' : 'Total Savings',
      ...model.totalSavingsMonthlyDkk.map(f),
      f(model.totalSavingsAnnualDkk),
      f(model.totalSavingsAnnualDkk / 12),
    ]);
  }

  lines.push(
    [],
    [
      da ? 'Budgetudgifter i alt' : 'Total Budget Expenses',
      ...model.totalBudgetExpenseMonthlyDkk.map(f),
      f(s.totalBudgetExpenseDkk),
      f(s.avgMonthlyExpenseDkk),
    ],
    [
      da ? 'Fast overførsel til budgetkonto' : 'Fixed Transfer to Budget Account',
      ...model.transferMonthlyDkk.map(f),
      f(s.totalTransferDkk),
      f(s.currentAvgMonthlyTransferDkk),
    ],
    [
      da ? 'Budgetkonto slutsaldo' : 'Budget Account Closing Balance',
      ...model.budgetAccountEndMonthlyDkk.map(f),
      f(s.budgetAccountYearEndDkk),
      f(model.budgetAccountEndMonthlyDkk.reduce((a, b) => a + b, 0) / 12),
    ],
    [
      da ? 'Tilbage på lønkonto' : 'Remaining on Salary Account',
      ...model.disposableSalaryMonthlyDkk.map(f),
      f(disposableAnnualDkk),
      f(disposableMonthlyDkk),
    ]
  );

  const csvBody = lines
    .map((cols) => cols.map(escapeCsvField).join(';'))
    .join('\r\n');
  const csvWithBom = `\uFEFF${csvBody}`;
  const slug = slugifyBudgetName(model.workspace.workspaceName);
  const filename = `maybee-budget-${slug}-${model.year}-${model.exportDateIso}.csv`;

  triggerFileDownload(
    new Blob([csvWithBom], { type: 'text/csv;charset=utf-8;' }),
    filename
  );
  return filename;
}

/**
 * Builds a clean tab-separated (TSV) matrix + summary ready to paste directly into Google Sheets.
 */
export function buildGoogleSheetsTsv(model: BudgetReportModel): string {
  const da = model.language === 'da';
  const cur = model.currency;
  const rate = model.eurRate;
  const f = (dkk: number) => {
    const val = toDisplayNum(dkk, cur, rate);
    return da ? val.toFixed(2).replace('.', ',') : val.toFixed(2);
  };
  const s = model.annualSummary;

  const disposableAnnualDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryAnnualDkk
    : s.projectedDisposableSalaryAnnualDkk;
  const disposableMonthlyDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryMonthlyAvgDkk
    : s.projectedDisposableSalaryMonthlyAvgDkk;

  const clean = (cell: string) => cell.replace(/[\t\r\n]+/g, ' ').trim();

  const rows: string[][] = [
    [`maybee budget — ${model.workspace.workspaceName}`, `${da ? 'Budget år' : 'Budget year'} ${model.year}`, model.modeLabel, cur, model.exportDateTimeFormatted],
    [],
    [da ? 'OVERBLIK' : 'SUMMARY', da ? 'Hele året' : 'Full Year', da ? 'Gns./md.' : 'Avg./mo'],
    [da ? 'Indtægter i alt' : 'Total Income', f(s.totalIncomeDkk), f(s.avgMonthlyIncomeDkk)],
    [da ? 'Budgetudgifter i alt' : 'Total Budget Expenses', f(s.totalBudgetExpenseDkk), f(s.avgMonthlyExpenseDkk)],
    [
      da ? 'Fast månedlig overførsel til budgetkonto' : 'Fixed Monthly Transfer to Budget Account',
      f(model.effectiveFixedTransferMonthlyDkk * 12),
      f(model.effectiveFixedTransferMonthlyDkk),
    ],
    [da ? 'Tilbage på lønkonto / Disponibel' : 'Remaining on Salary Account / Disposable', f(disposableAnnualDkk), f(disposableMonthlyDkk)],
    [da ? 'Startsaldo på budgetkonto (Primo)' : 'Opening Balance (Budget Account)', f(s.openingBalanceDkk), ''],
    [da ? 'Budgetkonto slutsaldo (Dec)' : 'Budget Account Closing Balance (Dec)', f(s.budgetAccountYearEndDkk), ''],
    [],
    [
      da ? '12-MÅNEDERS BUDGETMATRIX' : '12-MONTH BUDGET MATRIX',
      ...model.monthLabels,
      da ? 'Hele året' : 'Full Year',
      da ? 'Gns./md.' : 'Avg./mo',
    ],
    ...model.incomeRows.map((r) => [
      r.label,
      ...r.monthlyDkk.map(f),
      f(r.annualDkk),
      f(r.avgMonthlyDkk),
    ]),
    [
      da ? 'Indtægter i alt' : 'Total Income',
      ...model.totalIncomeMonthlyDkk.map(f),
      f(s.totalIncomeDkk),
      f(s.avgMonthlyIncomeDkk),
    ],
    [],
    ...model.expenseCategoryRows.map((r) => [
      r.label,
      ...r.monthlyDkk.map(f),
      f(r.annualDkk),
      f(r.avgMonthlyDkk),
    ]),
  ];

  if (model.savingsRows.length > 0) {
    rows.push([]);
    for (const r of model.savingsRows) {
      rows.push([r.label, ...r.monthlyDkk.map(f), f(r.annualDkk), f(r.avgMonthlyDkk)]);
    }
    rows.push([
      da ? 'Opsparing i alt' : 'Total Savings',
      ...model.totalSavingsMonthlyDkk.map(f),
      f(model.totalSavingsAnnualDkk),
      f(model.totalSavingsAnnualDkk / 12),
    ]);
  }

  rows.push(
    [],
    [
      da ? 'Budgetudgifter i alt' : 'Total Budget Expenses',
      ...model.totalBudgetExpenseMonthlyDkk.map(f),
      f(s.totalBudgetExpenseDkk),
      f(s.avgMonthlyExpenseDkk),
    ],
    [
      da ? 'Fast overførsel' : 'Fixed Transfer',
      ...model.transferMonthlyDkk.map(f),
      f(s.totalTransferDkk),
      f(s.currentAvgMonthlyTransferDkk),
    ],
    [
      da ? 'Budgetkonto slutsaldo' : 'Budget Account Closing Balance',
      ...model.budgetAccountEndMonthlyDkk.map(f),
      f(s.budgetAccountYearEndDkk),
      f(model.budgetAccountEndMonthlyDkk.reduce((a, b) => a + b, 0) / 12),
    ],
    [
      da ? 'Tilbage på lønkonto' : 'Remaining on Salary Account',
      ...model.disposableSalaryMonthlyDkk.map(f),
      f(disposableAnnualDkk),
      f(disposableMonthlyDkk),
    ]
  );

  return rows.map((r) => r.map(clean).join('\t')).join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
