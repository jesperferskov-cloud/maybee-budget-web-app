import {
  AnnualBudgetLineItem,
  BudgetCategory,
  CurrencyCode,
  LanguageCode,
  PaymentTiming,
  Transaction,
  WorkspaceDataset,
} from '../types/budget';
import { convertFromDkk, DEFAULT_EUR_RATE } from '../utils/format';
import { createBudgetTemplate } from './seedData';

export const DEMO_BUDGET_YEAR = 2026;

interface DemoRowSpec {
  idKey: string;
  titleDa: string;
  titleEn: string;
  categoryDa: string;
  categoryEn: string;
  budgetGroup: BudgetCategory['group'];
  type: 'income' | 'expense';
  paymentTiming: PaymentTiming;
  frequency: AnnualBudgetLineItem['frequency'];
  notesDa: string;
  notesEn: string;
  /** Length-12 array [Jan..Dec] in canonical DKK */
  monthlyDkk: number[];
}

const fill12 = (val: number): number[] => new Array<number>(12).fill(val);

const DEMO_OPENING_BALANCE_DKK = 0;
const DEMO_TARGET_RESERVE_DKK = 0;

/**
 * Single source of truth for both:
 * 1) One-click "Indlæs eksempelbudget (Demo)" workspace creation
 * 2) "Hent eksempel-CSV" 12-month matrix CSV download (with UTF-8 BOM)
 *
 * Matches `maybee_demo_privatbudget_2026.csv` (Privatbudget 2026) exactly:
 * - Total income 2026:   414.000 kr.
 * - Total expenses 2026: 315.456 kr.
 * - Net result 2026:     +98.544 kr.
 * - Monthly dips:        Mar (-10.188), Jun (-23.338), Sep (-10.188), Dec (-11.838)
 */
export const DEMO_BUDGET_ROWS: readonly DemoRowSpec[] = [
  // Indtægter
  {
    idKey: 'inc-indkomst',
    titleDa: 'Indkomst',
    titleEn: 'Income',
    categoryDa: 'Indkomst',
    categoryEn: 'Income',
    budgetGroup: 'fixed',
    type: 'income',
    paymentTiming: 'last_banking_day',
    frequency: 'monthly',
    notesDa: 'Fast månedlig indkomst (demo)',
    notesEn: 'Regular monthly income (demo)',
    monthlyDkk: fill12(34500),
  },

  // Udgifter
  {
    idKey: 'exp-bolig',
    titleDa: 'Bolig',
    titleEn: 'Housing',
    categoryDa: 'Bolig',
    categoryEn: 'Housing',
    budgetGroup: 'fixed',
    type: 'expense',
    paymentTiming: 'first_banking_day',
    frequency: 'custom_months',
    notesDa: 'Inkl. kvartalsvise terminer i mar, jun, sep og dec',
    notesEn: 'Includes quarterly mortgage/housing bills in Mar, Jun, Sep, Dec',
    monthlyDkk: [
      1850, 1850, 31300, 1850, 1850, 26450, 1850, 1850, 31300, 1850, 1850, 26450,
    ],
  },
  {
    idKey: 'exp-kost',
    titleDa: 'Kost',
    titleEn: 'Groceries',
    categoryDa: 'Kost',
    categoryEn: 'Groceries',
    budgetGroup: 'variable',
    type: 'expense',
    paymentTiming: 'mid_month',
    frequency: 'monthly',
    notesDa: 'Månedligt mad- og dagligvarebudget',
    notesEn: 'Monthly food and groceries budget',
    monthlyDkk: fill12(5500),
  },
  {
    idKey: 'exp-boern',
    titleDa: 'Børn',
    titleEn: 'Children',
    categoryDa: 'Børn',
    categoryEn: 'Children',
    budgetGroup: 'fixed',
    type: 'expense',
    paymentTiming: 'first_banking_day',
    frequency: 'monthly',
    notesDa: 'Institution, fritid og faste børneudgifter',
    notesEn: 'Childcare, activities, and regular family expenses',
    monthlyDkk: fill12(3200),
  },
  {
    idKey: 'exp-transport',
    titleDa: 'Transport',
    titleEn: 'Transport',
    categoryDa: 'Transport',
    categoryEn: 'Transport',
    budgetGroup: 'fixed',
    type: 'expense',
    paymentTiming: 'first_banking_day',
    frequency: 'monthly',
    notesDa: 'Faste månedlige transportudgifter',
    notesEn: 'Regular monthly transport expenses',
    monthlyDkk: fill12(2100),
  },
  {
    idKey: 'exp-forsikring',
    titleDa: 'Forsikring',
    titleEn: 'Insurance',
    categoryDa: 'Forsikring',
    categoryEn: 'Insurance',
    budgetGroup: 'fixed',
    type: 'expense',
    paymentTiming: 'first_banking_day',
    frequency: 'monthly',
    notesDa: 'Faste forsikringer',
    notesEn: 'Regular insurance policies',
    monthlyDkk: fill12(1450),
  },
  {
    idKey: 'exp-abonnement',
    titleDa: 'Abonnement',
    titleEn: 'Subscriptions',
    categoryDa: 'Abonnement',
    categoryEn: 'Subscriptions',
    budgetGroup: 'fixed',
    type: 'expense',
    paymentTiming: 'first_banking_day',
    frequency: 'monthly',
    notesDa: 'Mobil, internet, streaming og øvrige abonnementer',
    notesEn: 'Mobile, internet, streaming, and subscriptions',
    monthlyDkk: fill12(1138),
  },
  {
    idKey: 'exp-ferie',
    titleDa: 'Ferie',
    titleEn: 'Holiday',
    categoryDa: 'Ferie',
    categoryEn: 'Holiday',
    budgetGroup: 'variable',
    type: 'expense',
    paymentTiming: 'first_banking_day',
    frequency: 'one_time',
    notesDa: 'Planlagt sommerferie i juni',
    notesEn: 'Planned summer holiday in June',
    monthlyDkk: [0, 0, 0, 0, 0, 18000, 0, 0, 0, 0, 0, 0],
  },
  {
    idKey: 'exp-diverse',
    titleDa: 'Diverse',
    titleEn: 'Misc',
    categoryDa: 'Diverse',
    categoryEn: 'Misc',
    budgetGroup: 'variable',
    type: 'expense',
    paymentTiming: 'mid_month',
    frequency: 'one_time',
    notesDa: 'Jul, gaver og øvrige udgifter i december',
    notesEn: 'Holiday gifts and seasonal expenses in December',
    monthlyDkk: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6500],
  },
];

function escapeCsvCell(value: string): string {
  if (/[;,"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatDemoCsvNumber(
  amountDkk: number,
  currency: CurrencyCode,
  eurRate: number
): string {
  const converted = convertFromDkk(amountDkk, currency, eurRate);
  if (currency === 'DKK') {
    // Clean plain integer with zero commas or thousand-separator dots so
    // Apple Numbers, Microsoft Excel, and Google Sheets never split cells
    const roundedInt = Math.round(converted);
    return String(Object.is(roundedInt, -0) ? 0 : roundedInt);
  }
  const roundedEur = Math.round(converted * 100) / 100;
  return Number.isInteger(roundedEur)
    ? String(Object.is(roundedEur, -0) ? 0 : roundedEur)
    : roundedEur.toFixed(2);
}

/**
 * Generates the exact 12-month matrix CSV (`Kategori;Jan;...;Dec;Total;Gns./md.`)
 * with UTF-8 BOM (`\uFEFF`), pure RFC 4180 quoting, consistent 15-column semicolon
 * rows, and clean numbers without unquoted decimal commas so both Apple Numbers
 * and Microsoft Excel open every column cleanly and maybee budget re-imports it
 * with zero double-counting.
 */
export function generateDemoBudgetCsv(
  language: LanguageCode = 'da',
  currency: CurrencyCode = 'DKK',
  eurRate: number = DEFAULT_EUR_RATE
): string {
  const da = language === 'da';
  const fmt = (valDkk: number) => formatDemoCsvNumber(valDkk, currency, eurRate);

  const monthHeaders = da
    ? ['Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec']
    : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const firstColHeader =
    currency === 'EUR'
      ? da
        ? 'Kategori (EUR)'
        : 'Category (EUR)'
      : da
      ? 'Kategori'
      : 'Category';

  const headerCols = [
    firstColHeader,
    ...monthHeaders,
    'Total',
    da ? 'Gns./md.' : 'Avg./mo.',
  ];
  const emptyTrailingCells = new Array<string>(headerCols.length - 1).fill('');

  const incomeRows = DEMO_BUDGET_ROWS.filter((r) => r.type === 'income');
  const expenseRows = DEMO_BUDGET_ROWS.filter((r) => r.type === 'expense');

  const sumByMonth = (rows: readonly DemoRowSpec[]): number[] => {
    const totals = new Array<number>(12).fill(0);
    for (const r of rows) {
      for (let m = 0; m < 12; m++) {
        totals[m] += r.monthlyDkk[m] ?? 0;
      }
    }
    return totals;
  };

  const buildSectionLine = (label: string) =>
    [escapeCsvCell(label), ...emptyTrailingCells].join(';');

  const buildMatrixLine = (
    label: string,
    valuesDkk: number[],
    customTotalDkk?: number
  ) => {
    const totalDkk =
      customTotalDkk !== undefined
        ? customTotalDkk
        : valuesDkk.reduce((s, v) => s + v, 0);
    const avgDkk = totalDkk / 12;
    return [
      escapeCsvCell(label),
      ...valuesDkk.map((v) => escapeCsvCell(fmt(v))),
      escapeCsvCell(fmt(totalDkk)),
      escapeCsvCell(fmt(avgDkk)),
    ].join(';');
  };

  const incomeMonthly = sumByMonth(incomeRows);
  const expenseMonthly = sumByMonth(expenseRows);
  const netMonthly = incomeMonthly.map((inc, m) => inc - expenseMonthly[m]);

  const cumulativeMonthly: number[] = [];
  let running = DEMO_OPENING_BALANCE_DKK;
  for (let m = 0; m < 12; m++) {
    running += netMonthly[m];
    cumulativeMonthly.push(running);
  }
  const yearEndBalance = cumulativeMonthly[11] ?? 0;
  const cumulativeAvg = cumulativeMonthly.reduce((s, v) => s + v, 0) / 12;

  const lines: string[] = [
    headerCols.map(escapeCsvCell).join(';'),
    buildSectionLine(da ? 'INDTÆGTER' : 'INCOME'),
    ...incomeRows.map((r) =>
      buildMatrixLine(da ? r.titleDa : r.titleEn, r.monthlyDkk)
    ),
    buildMatrixLine(da ? 'Samlede indtægter' : 'Total income', incomeMonthly),
    buildSectionLine(da ? 'UDGIFTER' : 'EXPENSES'),
    ...expenseRows.map((r) =>
      buildMatrixLine(da ? r.titleDa : r.titleEn, r.monthlyDkk)
    ),
    buildMatrixLine(da ? 'Samlede udgifter' : 'Total expenses', expenseMonthly),
    buildMatrixLine(
      da ? 'Månedligt resultat (Netto)' : 'Monthly result (Net)',
      netMonthly
    ),
    [
      escapeCsvCell(da ? 'Akkumuleret saldo' : 'Accumulated balance'),
      ...cumulativeMonthly.map((v) => escapeCsvCell(fmt(v))),
      escapeCsvCell(fmt(yearEndBalance)),
      escapeCsvCell(fmt(cumulativeAvg)),
    ].join(';'),
  ];

  // UTF-8 BOM ensures Apple Numbers and Microsoft Excel display Danish æ, ø, å accurately
  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Triggers a 100% local client-side CSV download with UTF-8 BOM.
 */
export function downloadDemoBudgetCsv(
  language: LanguageCode = 'da',
  currency: CurrencyCode = 'DKK',
  eurRate: number = DEFAULT_EUR_RATE
): void {
  const csvContent = generateDemoBudgetCsv(language, currency, eurRate);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download =
    language === 'da'
      ? currency === 'DKK'
        ? `maybee_demo_privatbudget_${DEMO_BUDGET_YEAR}.csv`
        : `maybee_demo_privatbudget_${DEMO_BUDGET_YEAR}_${currency.toLowerCase()}.csv`
      : currency === 'EUR'
      ? `maybee_demo_personal_budget_${DEMO_BUDGET_YEAR}_eur.csv`
      : `maybee_demo_personal_budget_${DEMO_BUDGET_YEAR}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Resolves a non-destructive unique name starting with `Demo · Privatbudget 2026`
 * (or EN equivalent) so loading a demo never overwrites existing user budgets.
 */
function resolveUniqueDemoName(
  language: LanguageCode,
  existingNames: readonly string[]
): string {
  const baseName =
    language === 'da'
      ? `Demo · Privatbudget ${DEMO_BUDGET_YEAR}`
      : `Demo · Personal Budget ${DEMO_BUDGET_YEAR}`;
  const lowerExisting = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  if (!lowerExisting.has(baseName.toLowerCase())) {
    return baseName;
  }
  let counter = 2;
  while (lowerExisting.has(`${baseName} (${counter})`.toLowerCase())) {
    counter++;
  }
  return `${baseName} (${counter})`;
}

/**
 * Creates a separate, non-destructive `Demo · Privatbudget 2026` workspace dataset
 * matching `maybee_demo_privatbudget_2026.csv` exactly, with synced 12-month matrix
 * items, line items/transactions, and matching budget categories.
 */
export function createDemoBudgetWorkspace(params: {
  language?: LanguageCode;
  existingNames?: readonly string[];
}): WorkspaceDataset {
  const language = params.language ?? 'da';
  const da = language === 'da';
  const id = `demo-personal-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const workspaceName = resolveUniqueDemoName(language, params.existingNames ?? []);

  const base = createBudgetTemplate({
    id,
    workspaceName,
    mode: 'personal',
    language,
    entitySubtitle: da
      ? 'Eksempelbudget · 12-mdr. demo (lokalt)'
      : 'Sample budget · 12-mo demo (local)',
    periodLabel: String(DEMO_BUDGET_YEAR),
    builderViewMode: 'full',
    initialOpeningBalanceDkk: DEMO_OPENING_BALANCE_DKK,
  });

  const annualItems: AnnualBudgetLineItem[] = DEMO_BUDGET_ROWS.map((spec) => ({
    id: `${id}-${spec.idKey}`,
    title: da ? spec.titleDa : spec.titleEn,
    category: da ? spec.categoryDa : spec.categoryEn,
    type: spec.type,
    amountInputMode: 'gross',
    vatRateCode: '0',
    taxTag: spec.type === 'income' ? 'personal_income' : 'private_non_deductible',
    frequency: spec.frequency,
    paymentTiming: spec.paymentTiming,
    notes: da ? spec.notesDa : spec.notesEn,
    monthlyAmountsDkk: [...spec.monthlyDkk],
  }));

  const buildDateForMonth = (monthIdx: number, timing: PaymentTiming): string => {
    const mm = String(monthIdx + 1).padStart(2, '0');
    if (timing === 'last_banking_day') {
      const lastDay = new Date(DEMO_BUDGET_YEAR, monthIdx + 1, 0).getDate();
      return `${DEMO_BUDGET_YEAR}-${mm}-${String(Math.min(30, lastDay)).padStart(2, '0')}`;
    }
    const dd = timing === 'mid_month' ? '15' : '01';
    return `${DEMO_BUDGET_YEAR}-${mm}-${dd}`;
  };

  // Populate synced line items / transactions linked to each annual matrix row
  const transactions: Transaction[] = [];
  for (const item of annualItems) {
    item.monthlyAmountsDkk.forEach((amt, mIdx) => {
      if (amt <= 0) return;
      transactions.push({
        id: `${id}-tx-${item.id.slice(-8)}-m${mIdx + 1}`,
        annualItemId: item.id,
        date: buildDateForMonth(mIdx, item.paymentTiming ?? 'first_banking_day'),
        description: item.title,
        category: item.category,
        type: item.type,
        amountDkk: amt,
        enteredAmountDkk: amt,
        amountInputMode: 'gross',
        vatRateCode: '0',
        taxTag: item.taxTag,
        vatApplicable: false,
        paymentTiming: item.paymentTiming ?? 'first_banking_day',
        status: 'scheduled',
      });
    });
  }
  transactions.sort((a, b) => b.date.localeCompare(a.date));

  const expenseBudgets: BudgetCategory[] = DEMO_BUDGET_ROWS.filter(
    (spec) => spec.type === 'expense'
  ).map((spec, idx) => {
    const annualSum = spec.monthlyDkk.reduce((s, v) => s + v, 0);
    return {
      id: `${id}-b${idx + 1}`,
      name: da ? spec.categoryDa : spec.categoryEn,
      group: spec.budgetGroup,
      monthlyLimitDkk: Math.round((annualSum / 12) * 100) / 100,
    };
  });

  return {
    ...base,
    isDemo: true,
    builderViewMode: 'full',
    builderStep: 3,
    matrixViewMode: 'full',
    matrixGroupingMode: 'flat',
    cashBalanceDkk: DEMO_OPENING_BALANCE_DKK,
    budgets: expenseBudgets,
    annualPlan: {
      year: DEMO_BUDGET_YEAR,
      openingBalanceDkk: DEMO_OPENING_BALANCE_DKK,
      targetReserveDkk: DEMO_TARGET_RESERVE_DKK,
      monthlyTransfersDkk: new Array<number>(12).fill(0),
      items: annualItems,
    },
    transactions,
    savingsGoals: [],
  };
}
