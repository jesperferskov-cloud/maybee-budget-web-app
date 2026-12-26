import {
  createBudgetTemplate,
  createDefaultStartupBudget,
  createEmptyAnnualPlan,
  createEmptyLedgerState,
  isBudgetCompletelyEmpty,
  parseBudgetYearOrNull,
} from '../data/seedData';
import {
  AmountInputMode,
  BudgetDomain,
  BudgetMode,
  BuilderStep,
  BuilderViewMode,
  BuiltInModuleId,
  BusinessSubType,
  CurrencyCode,
  ExperienceLevel,
  GridSpan,
  LanguageCode,
  LedgerState,
  PaymentTiming,
  SavedModulePreset,
  StartupBudgetData,
  StartupCostCategory,
  TaxTag,
  Transaction,
  VatRateCode,
  WorkspaceCanvasView,
  WorkspaceDataset,
} from '../types/budget';
import {
  computeVatBreakdown,
  getLinkedAnnualItemId,
  isGeneratedAnnualTransactionId,
} from './calculations';
import { DEFAULT_EUR_RATE } from './format';

export type StoragePartition = 'personal' | 'business';

// Cleanly separated localStorage namespaces: Privat ('private') vs. Virksomhed ('business') + UI preferences
export const PREFS_STORAGE_KEY = 'maybee_budget_prefs_v4';
export const PERSONAL_STORAGE_KEY = 'maybee_budget_personal_v4';
export const BUSINESS_STORAGE_KEY = 'maybee_budget_business_v4';

const LEGACY_KEYS = [
  'ledger_local_budget_state_v3',
  'ledger_local_budget_state_v2',
  'ledger_local_budget_state_v1',
];

const IDB_NAME = 'maybee_budget_local_db';
const IDB_STORE = 'partitions';
const IDB_PREFS_KEY = 'prefs';
const IDB_PERSONAL_KEY = 'partition_personal';
const IDB_BUSINESS_KEY = 'partition_business';

export function getBudgetPartition(
  input: BudgetMode | BudgetDomain | Pick<WorkspaceDataset, 'domain' | 'mode'>
): StoragePartition {
  if (typeof input === 'string') {
    if (input === 'private' || input === 'personal') return 'personal';
    return 'business';
  }
  return input.domain === 'private' ? 'personal' : 'business';
}

export function getPartitionBudgets(
  budgets: WorkspaceDataset[],
  partition: StoragePartition
): WorkspaceDataset[] {
  const targetDomain: BudgetDomain = partition === 'personal' ? 'private' : 'business';
  return budgets.filter((b) => b.domain === targetDomain);
}

interface StoredPrefs {
  language: LanguageCode;
  currency: 'DKK' | 'EUR';
  eurRate: number;
  activeView: 'overview' | 'workspace';
  activeBudgetId: string;
  lastSavedAt: string;
  lastUpdatedAt: string;
  experienceLevel?: ExperienceLevel;
  businessModeEnabled?: boolean;
  businessUnlockedByBypass?: boolean;
  hasTestedScenario?: boolean;
  businessAutoUnlockNotified?: boolean;
  testModeActive?: boolean;
}

interface StoredPartitionPayload {
  partition: StoragePartition;
  updatedAt: string;
  budgets: WorkspaceDataset[];
}

function normalizeSpan(span: number): GridSpan {
  if (span === 4 || span === 6 || span === 12) return span;
  return 6;
}

function normalizePaymentTiming(
  raw: unknown,
  fallbackType: 'income' | 'expense',
  titleHint = ''
): PaymentTiming {
  if (
    raw === 'first_banking_day' ||
    raw === 'mid_month' ||
    raw === 'last_banking_day'
  ) {
    return raw;
  }
  const lower = titleHint.toLowerCase();
  if (
    lower.includes('termin') ||
    lower.includes('løn') ||
    lower.includes('salary') ||
    lower.includes('payroll') ||
    lower.includes('realkredit') ||
    lower.includes('ultimo')
  ) {
    return 'last_banking_day';
  }
  return fallbackType === 'income' ? 'last_banking_day' : 'first_banking_day';
}

function hydrateStartupBudget(
  raw: StartupBudgetData | undefined,
  prefix: string
): StartupBudgetData {
  if (!raw || typeof raw !== 'object') {
    return createDefaultStartupBudget();
  }
  const validCats: StartupCostCategory[] = [
    'deposit',
    'interior',
    'it',
    'equipment',
    'inventory',
    'marketing',
    'legal',
    'reserve',
    'other',
  ];
  const startingCapitalDkk =
    typeof raw.startingCapitalDkk === 'number' && Number.isFinite(raw.startingCapitalDkk)
      ? Math.max(0, raw.startingCapitalDkk)
      : 0;
  const legacyExternal =
    typeof raw.externalFinancingDkk === 'number' &&
    Number.isFinite(raw.externalFinancingDkk)
      ? Math.max(0, raw.externalFinancingDkk)
      : 0;
  const hasStructuredExternal =
    typeof raw.bankLoanDkk === 'number' ||
    typeof raw.creditLineDkk === 'number' ||
    typeof raw.grantsOrInvestorDkk === 'number';
  const bankLoanDkk =
    typeof raw.bankLoanDkk === 'number' && Number.isFinite(raw.bankLoanDkk)
      ? Math.max(0, raw.bankLoanDkk)
      : hasStructuredExternal
      ? 0
      : legacyExternal;
  const creditLineDkk =
    typeof raw.creditLineDkk === 'number' && Number.isFinite(raw.creditLineDkk)
      ? Math.max(0, raw.creditLineDkk)
      : 0;
  const grantsOrInvestorDkk =
    typeof raw.grantsOrInvestorDkk === 'number' && Number.isFinite(raw.grantsOrInvestorDkk)
      ? Math.max(0, raw.grantsOrInvestorDkk)
      : 0;
  const bankLoanTermMonths =
    typeof raw.bankLoanTermMonths === 'number' &&
    Number.isFinite(raw.bankLoanTermMonths) &&
    raw.bankLoanTermMonths > 0
      ? Math.round(raw.bankLoanTermMonths)
      : 36;
  const bankLoanInterestRatePct =
    typeof raw.bankLoanInterestRatePct === 'number' &&
    Number.isFinite(raw.bankLoanInterestRatePct) &&
    raw.bankLoanInterestRatePct >= 0
      ? Math.round(raw.bankLoanInterestRatePct * 100) / 100
      : 0;
  const bankLoanCadence =
    raw.bankLoanCadence === 'quarterly' ? 'quarterly' : 'monthly';
  const bankLoanType = raw.bankLoanType === 'serial' ? 'serial' : 'annuity';
  const bankLoanGraceMonths =
    typeof raw.bankLoanGraceMonths === 'number' &&
    Number.isFinite(raw.bankLoanGraceMonths) &&
    raw.bankLoanGraceMonths > 0
      ? Math.min(Math.round(raw.bankLoanGraceMonths), Math.max(0, bankLoanTermMonths - 1))
      : 0;
  const bankLoanOriginationFeeDkk =
    typeof raw.bankLoanOriginationFeeDkk === 'number' &&
    Number.isFinite(raw.bankLoanOriginationFeeDkk) &&
    raw.bankLoanOriginationFeeDkk > 0
      ? Math.round(raw.bankLoanOriginationFeeDkk * 100) / 100
      : 0;

  return {
    startingCapitalDkk,
    externalFinancingDkk:
      Math.round((bankLoanDkk + creditLineDkk + grantsOrInvestorDkk) * 100) / 100,
    bankLoanDkk,
    bankLoanTermMonths,
    bankLoanInterestRatePct,
    bankLoanCadence,
    bankLoanType,
    bankLoanGraceMonths,
    bankLoanOriginationFeeDkk,
    creditLineDkk,
    grantsOrInvestorDkk,
    items: Array.isArray(raw.items)
      ? raw.items
          .filter((it) => it && it.source !== 'establishment_loan_fee')
          .map((it, idx) => {
            const category = validCats.includes(it.category) ? it.category : 'other';
            const isReserve = category === 'reserve';
            return {
              id: it.id || `${prefix}-st-${idx}`,
              title: it.title || 'CAPEX',
              category,
              enteredAmountDkk:
                typeof it.enteredAmountDkk === 'number' && Number.isFinite(it.enteredAmountDkk)
                  ? Math.max(0, it.enteredAmountDkk)
                  : 0,
              amountInputMode: isReserve
                ? 'gross'
                : it.amountInputMode === 'gross'
                ? 'gross'
                : 'net',
              vatRateCode: isReserve
                ? '0'
                : it.vatRateCode === '25' ||
                  it.vatRateCode === '0' ||
                  it.vatRateCode === 'reverse_charge'
                ? it.vatRateCode
                : '25',
              notes: typeof it.notes === 'string' ? it.notes : '',
            };
          })
      : [],
  };
}

function hydrateTransaction(raw: Partial<Transaction>, mode: BudgetMode): Transaction {
  const type = raw.type === 'income' || raw.type === 'savings' ? raw.type : 'expense';
  const vatRateCode: VatRateCode =
    raw.vatRateCode === '25' ||
    raw.vatRateCode === '0' ||
    raw.vatRateCode === 'reverse_charge'
      ? raw.vatRateCode
      : raw.vatApplicable
      ? '25'
      : '0';

  const amountInputMode: AmountInputMode =
    raw.amountInputMode === 'gross' || raw.amountInputMode === 'net'
      ? raw.amountInputMode
      : mode === 'personal'
      ? 'gross'
      : 'net';

  const enteredAmountDkk =
    typeof raw.enteredAmountDkk === 'number' && !Number.isNaN(raw.enteredAmountDkk)
      ? raw.enteredAmountDkk
      : typeof raw.amountDkk === 'number' && !Number.isNaN(raw.amountDkk)
      ? raw.amountDkk
      : 0;

  const breakdown = computeVatBreakdown(enteredAmountDkk, amountInputMode, vatRateCode);

  const defaultTaxTag: TaxTag =
    type === 'income'
      ? mode === 'personal'
        ? 'personal_income'
        : 'taxable_revenue'
      : mode === 'personal'
      ? 'private_non_deductible'
      : 'operating_expense';

  const validTags: TaxTag[] = [
    'private_non_deductible',
    'operating_expense',
    'vat_settlement',
    'tax_reserve',
    'taxable_revenue',
    'personal_income',
  ];

  const taxTag: TaxTag =
    raw.taxTag && validTags.includes(raw.taxTag) ? raw.taxTag : defaultTaxTag;

  const resolvedId = raw.id || `tx-${Math.random().toString(36).slice(2, 8)}`;
  const resolvedAnnualItemId = getLinkedAnnualItemId({
    id: resolvedId,
    annualItemId: raw.annualItemId,
  });

  return {
    id: resolvedId,
    annualItemId: resolvedAnnualItemId,
    date: raw.date || new Date().toISOString().slice(0, 10),
    description: raw.description || 'Postering',
    category: raw.category || 'Drift',
    type,
    amountDkk: breakdown.netDkk,
    enteredAmountDkk,
    amountInputMode,
    vatRateCode,
    taxTag,
    vatApplicable: vatRateCode === '25',
    status:
      raw.status === 'cleared' ||
      raw.status === 'scheduled' ||
      raw.status === 'invoiced' ||
      raw.status === 'overdue'
        ? raw.status
        : 'cleared',
    counterparty: raw.counterparty,
    paymentTiming: raw.paymentTiming
      ? normalizePaymentTiming(
          raw.paymentTiming,
          type === 'income' ? 'income' : 'expense',
          raw.description || ''
        )
      : undefined,
  };
}

function normalize12Array(arr?: unknown): number[] {
  if (!Array.isArray(arr)) return new Array<number>(12).fill(0);
  const out = new Array<number>(12).fill(0);
  for (let i = 0; i < 12; i++) {
    const val = Number(arr[i]);
    out[i] = Number.isFinite(val) && val >= 0 ? val : 0;
  }
  return out;
}

function hydrateAnnualPlan(
  rawPlan: WorkspaceDataset['annualPlan'] | undefined,
  fallbackYear: number = new Date().getFullYear()
): WorkspaceDataset['annualPlan'] {
  if (!rawPlan || typeof rawPlan !== 'object') {
    return createEmptyAnnualPlan(fallbackYear);
  }

  return {
    year:
      typeof rawPlan.year === 'number' && rawPlan.year >= 2000
        ? rawPlan.year
        : fallbackYear,
    openingBalanceDkk:
      typeof rawPlan.openingBalanceDkk === 'number' &&
      Number.isFinite(rawPlan.openingBalanceDkk)
        ? rawPlan.openingBalanceDkk
        : 0,
    creditLimitDkk:
      typeof rawPlan.creditLimitDkk === 'number' &&
      Number.isFinite(rawPlan.creditLimitDkk)
        ? Math.max(0, rawPlan.creditLimitDkk)
        : 0,
    targetReserveDkk:
      typeof rawPlan.targetReserveDkk === 'number' &&
      Number.isFinite(rawPlan.targetReserveDkk)
        ? Math.max(0, rawPlan.targetReserveDkk)
        : 0,
    monthlyTransfersDkk: normalize12Array(rawPlan.monthlyTransfersDkk),
    items: Array.isArray(rawPlan.items)
      ? rawPlan.items
          .filter(
            (item) =>
              item &&
              item.source !== 'establishment_loan' &&
              item.source !== 'establishment_reserve'
          )
          .map((item, i) => ({
            id: item.id || `ann-${i}-${Math.random().toString(36).slice(2, 6)}`,
            title: item.title || 'Budgetpost',
            category: item.category || 'Drift',
            type: item.type === 'income' ? 'income' : 'expense',
            amountInputMode: item.amountInputMode === 'net' ? 'net' : 'gross',
            vatRateCode:
              item.vatRateCode === '25' ||
              item.vatRateCode === '0' ||
              item.vatRateCode === 'reverse_charge'
                ? item.vatRateCode
                : '0',
            taxTag:
              item.taxTag ||
              (item.type === 'income' ? 'personal_income' : 'private_non_deductible'),
            frequency:
              item.frequency === 'monthly' ||
              item.frequency === 'one_time' ||
              item.frequency === 'custom_months'
                ? item.frequency
                : 'monthly',
            paymentTiming: normalizePaymentTiming(
              item.paymentTiming,
              item.type === 'income' ? 'income' : 'expense',
              item.title || ''
            ),
            notes: typeof item.notes === 'string' ? item.notes : '',
            isSavings: typeof item.isSavings === 'boolean' ? item.isSavings : undefined,
            monthlyAmountsDkk: normalize12Array(item.monthlyAmountsDkk),
          }))
      : [],
  };
}

const BUSINESS_ONLY_MODULES = new Set([
  'vat-reserve',
  'quarterly-projection',
  'runway-simulator',
  'department-costs',
  'ap-ar-summary',
  'pnl-statement',
  'payroll',
]);

export function hydrateBudget(
  raw: Partial<WorkspaceDataset>,
  fallbackIndex: number,
  language: LanguageCode = 'da'
): WorkspaceDataset {
  const rawModeString = (raw as { mode?: string }).mode;
  const isLegacyOrCurrentBusiness =
    raw.domain === 'business' ||
    rawModeString === 'smb' ||
    rawModeString === 'freelance';
  const domain: BudgetDomain = isLegacyOrCurrentBusiness ? 'business' : 'private';
  const mode: BudgetMode = domain === 'business' ? 'smb' : 'personal';

  const template = createBudgetTemplate({
    id: raw.id || `budget-${domain}-${fallbackIndex}`,
    workspaceName: raw.workspaceName || `Budget ${fallbackIndex + 1}`,
    mode,
    language,
    entitySubtitle: raw.entitySubtitle,
    periodLabel: raw.periodLabel,
  });

  const businessSubType: BusinessSubType | undefined =
    domain === 'business'
      ? raw.businessSubType === 'startup'
        ? 'startup'
        : 'operating'
      : undefined;

  const resolvedPeriodLabel = raw.periodLabel?.trim() || template.periodLabel;
  const explicitPeriodYear =
    parseBudgetYearOrNull(resolvedPeriodLabel) ??
    parseBudgetYearOrNull(raw.workspaceName);
  const hydratedAnnualPlan = hydrateAnnualPlan(
    raw.annualPlan,
    explicitPeriodYear ?? template.annualPlan.year
  );
  if (explicitPeriodYear && hydratedAnnualPlan.year !== explicitPeriodYear) {
    hydratedAnnualPlan.year = explicitPeriodYear;
  }
  const annualItemIdSet = new Set(hydratedAnnualPlan.items.map((item) => item.id));
  const hydratedTransactions = Array.isArray(raw.transactions)
    ? raw.transactions
        .map((t) => hydrateTransaction(t, mode))
        .filter((tx) => {
          // Prune orphaned auto-generated annual mirror rows whose parent was deleted
          if (isGeneratedAnnualTransactionId(tx.id)) {
            const parentId = getLinkedAnnualItemId(tx);
            return Boolean(parentId && annualItemIdSet.has(parentId));
          }
          return true;
        })
    : [];
  const hydratedSavingsGoals = Array.isArray(raw.savingsGoals) ? raw.savingsGoals : [];
  const hydratedSubscriptions = Array.isArray(raw.subscriptions) ? raw.subscriptions : [];
  const hydratedPayroll =
    domain === 'business' && Array.isArray(raw.payroll) ? raw.payroll : [];
  const hydratedStartup =
    domain === 'business'
      ? hydrateStartupBudget(raw.startupBudget, (raw.id || template.id).slice(0, 8))
      : undefined;

  const hasEncryptedPayload = Boolean(
    raw.encryptedPayload &&
      typeof raw.encryptedPayload === 'object' &&
      typeof raw.encryptedPayload.ciphertext === 'string' &&
      typeof raw.encryptedPayload.salt === 'string' &&
      typeof raw.encryptedPayload.iv === 'string'
  );

  const tentative: WorkspaceDataset = {
    ...template,
    ...raw,
    id: raw.id || template.id,
    domain,
    mode,
    isDemo: Boolean(raw.isDemo) || undefined,
    archived: Boolean(raw.archived),
    archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : undefined,
    encryptedPayload: hasEncryptedPayload ? raw.encryptedPayload : undefined,
    lockedYear:
      typeof raw.lockedYear === 'number' && raw.lockedYear >= 2000
        ? raw.lockedYear
        : undefined,
    businessSubType,
    startupBudget: hydratedStartup,
    updatedAt: raw.updatedAt || new Date().toISOString(),
    showVatAndTaxInPersonal: false,
    vatRate: domain === 'business' ? (typeof raw.vatRate === 'number' && raw.vatRate > 0 ? raw.vatRate : 0.25) : 0,
    taxRate: domain === 'business' ? (typeof raw.taxRate === 'number' && raw.taxRate > 0 ? raw.taxRate : 0.22) : 0,
    vatNextDueDate: domain === 'business' ? (raw.vatNextDueDate || '') : '',
    cashBalanceDkk:
      typeof raw.cashBalanceDkk === 'number' && Number.isFinite(raw.cashBalanceDkk)
        ? raw.cashBalanceDkk
        : 0,
    vatReserveAllocatedDkk:
      domain === 'business' &&
      typeof raw.vatReserveAllocatedDkk === 'number' &&
      Number.isFinite(raw.vatReserveAllocatedDkk)
        ? Math.max(0, raw.vatReserveAllocatedDkk)
        : 0,
    transactions: hydratedTransactions,
    annualPlan: hydratedAnnualPlan,
    budgets: Array.isArray(raw.budgets) ? raw.budgets : template.budgets,
    payroll: hydratedPayroll,
    savingsGoals: hydratedSavingsGoals,
    historicalMonths: Array.isArray(raw.historicalMonths) ? raw.historicalMonths : [],
    quarterlyProjection: Array.isArray(raw.quarterlyProjection)
      ? raw.quarterlyProjection
      : template.quarterlyProjection,
    subscriptions: hydratedSubscriptions,
    departmentBudgets:
      domain === 'business' && Array.isArray(raw.departmentBudgets)
        ? raw.departmentBudgets
        : [],
    apArItems:
      domain === 'business' && Array.isArray(raw.apArItems) ? raw.apArItems : [],
    pnlAdjustments:
      domain === 'business' ? raw.pnlAdjustments ?? template.pnlAdjustments : { cogsDkk: 0, depreciationDkk: 0, financialItemsDkk: 0 },
    customBuckets: Array.isArray(raw.customBuckets) ? raw.customBuckets : [],
    activeModules: (Array.isArray(raw.activeModules)
      ? raw.activeModules
      : template.activeModules
    )
      .filter((m) => domain === 'business' || !BUSINESS_ONLY_MODULES.has(m.moduleId))
      .map((m) => ({
        ...m,
        colSpan: normalizeSpan(m.colSpan),
      })),
  };

  const resolvedBuilderMode: BuilderViewMode =
    raw.builderViewMode === 'choice' ||
    raw.builderViewMode === 'guided' ||
    raw.builderViewMode === 'full'
      ? raw.builderViewMode
      : hasEncryptedPayload
      ? 'full'
      : isBudgetCompletelyEmpty(tentative)
      ? 'choice'
      : 'full';

  const resolvedBuilderStep: BuilderStep =
    raw.builderStep === 1 || raw.builderStep === 2 || raw.builderStep === 3
      ? raw.builderStep
      : 1;

  const resolvedCanvasView: WorkspaceCanvasView =
    raw.workspaceCanvasView === 'matrix' ||
    raw.workspaceCanvasView === 'modules' ||
    raw.workspaceCanvasView === 'split'
      ? raw.workspaceCanvasView
      : 'matrix';

  const resolvedSavedPresets: SavedModulePreset[] = Array.isArray(raw.savedModulePresets)
    ? raw.savedModulePresets
        .filter(
          (p): p is SavedModulePreset =>
            Boolean(p) &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            Array.isArray(p.placements)
        )
        .map((p) => ({
          id: p.id,
          name: p.name.trim() || 'Gemt visning',
          updatedAt:
            typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
          placements: p.placements
            .filter((m) => domain === 'business' || !BUSINESS_ONLY_MODULES.has(m.moduleId))
            .map((m) => ({
              ...m,
              colSpan: normalizeSpan(m.colSpan),
            })),
        }))
    : [];

  const prefix = (raw.id || template.id).slice(0, 10);
  const defaultPresetId = domain === 'business' ? 'business-vat' : 'standard';
  const defaultVisibleModuleIds: BuiltInModuleId[] =
    domain === 'business'
      ? ['vat-reserve', 'cashflow-chart', 'pnl-statement', 'payroll']
      : ['cashflow-chart', 'savings-goals', 'subscription-audit', 'budget-allocation'];
  const rawPresetId =
    typeof raw.activeModulePresetId === 'string' && raw.activeModulePresetId.trim()
      ? raw.activeModulePresetId.trim()
      : undefined;

  // Migrate legacy default layouts so old saved budgets do not keep
  // Saldooverførsel & Forslag or Posteringer & Budgetlinjer stuck open in Budgetmoduler.
  let normalizedModules = tentative.activeModules;

  // 1. Strip legacy auto-seeded `-mod-tx` placement unless user explicitly saved a custom non-default preset
  if (!rawPresetId || rawPresetId === defaultPresetId) {
    normalizedModules = normalizedModules.filter(
      (m) =>
        !(
          m.moduleId === 'transactions' &&
          typeof m.instanceId === 'string' &&
          m.instanceId.endsWith('-mod-tx')
        )
    );
  }

  // 2. If the saved layout already uses the default preset, ensure transfer-advisor
  // stays matrix-pinned (`-mod-advisor`) and hidden in Budgetmoduler, and transactions is hidden.
  if (rawPresetId === defaultPresetId) {
    normalizedModules = normalizedModules
      .filter((m) => m.moduleId !== 'transactions')
      .map((m) =>
        m.moduleId === 'transfer-advisor'
          ? { ...m, instanceId: `${prefix}-mod-advisor`, colSpan: 12 as GridSpan }
          : m
      );
  }

  // 3. For legacy budgets without `activeModulePresetId`, check whether their non-matrix
  // modules (ignoring legacy transfer-advisor / transactions) match the standard default set.
  const visibleWithoutLegacyDefaults = normalizedModules
    .filter(
      (m) =>
        m.moduleId !== 'annual-matrix' &&
        m.moduleId !== 'transfer-advisor' &&
        m.moduleId !== 'transactions'
    )
    .map((m) => m.moduleId);
  const isLegacyDefaultMatch =
    !rawPresetId &&
    visibleWithoutLegacyDefaults.length === defaultVisibleModuleIds.length &&
    defaultVisibleModuleIds.every((id) => visibleWithoutLegacyDefaults.includes(id));

  if (isLegacyDefaultMatch) {
    normalizedModules = normalizedModules
      .filter((m) => m.moduleId !== 'transactions')
      .map((m) =>
        m.moduleId === 'transfer-advisor'
          ? { ...m, instanceId: `${prefix}-mod-advisor`, colSpan: 12 as GridSpan }
          : m
      );
  }

  const hydratedVisibleModuleIds = normalizedModules
    .filter(
      (m) =>
        m.moduleId !== 'annual-matrix' &&
        !(
          m.moduleId === 'transfer-advisor' &&
          typeof m.instanceId === 'string' &&
          m.instanceId.endsWith('-mod-advisor')
        )
    )
    .map((m) => m.moduleId);
  const matchesDefaultLayout =
    hydratedVisibleModuleIds.length === defaultVisibleModuleIds.length &&
    defaultVisibleModuleIds.every((id) => hydratedVisibleModuleIds.includes(id));

  return {
    ...tentative,
    activeModules: normalizedModules,
    periodLabel: resolvedPeriodLabel,
    builderViewMode: resolvedBuilderMode,
    builderStep: resolvedBuilderStep,
    workspaceCanvasView: resolvedCanvasView,
    activeModulePresetId: rawPresetId
      ? rawPresetId
      : matchesDefaultLayout
      ? defaultPresetId
      : undefined,
    savedModulePresets: resolvedSavedPresets,
  };
}

export function hydratePartitionBudgets(
  rawBudgets: unknown,
  partition: StoragePartition,
  language: LanguageCode = 'da'
): WorkspaceDataset[] {
  if (!Array.isArray(rawBudgets)) return [];
  const targetDomain: BudgetDomain = partition === 'personal' ? 'private' : 'business';
  return rawBudgets
    .map((b, i) => hydrateBudget(b as Partial<WorkspaceDataset>, i, language))
    .filter((b) => b.domain === targetDomain);
}

export function hydrateLedgerState(raw: unknown): LedgerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Record<string, unknown>;
  const language: LanguageCode = parsed.language === 'en' ? 'en' : 'da';

  // Standard multi-budget schema (supports empty budgets array cleanly)
  if (Array.isArray(parsed.budgets)) {
    const budgets = parsed.budgets.map((b, i) =>
      hydrateBudget(b as Partial<WorkspaceDataset>, i, language)
    );
    const findPreferredActive = (list: WorkspaceDataset[]): WorkspaceDataset | undefined =>
      list.find((b) => !b.archived && !b.encryptedPayload) ??
      list.find((b) => !b.archived) ??
      list[0];

    const matchedSaved =
      typeof parsed.activeBudgetId === 'string'
        ? budgets.find((b) => b.id === parsed.activeBudgetId)
        : undefined;
    const activeBudget =
      matchedSaved && !matchedSaved.encryptedPayload
        ? matchedSaved
        : findPreferredActive(budgets);
    const activeBudgetId = activeBudget?.id ?? '';

    const activeView =
      activeBudget &&
      !activeBudget.encryptedPayload &&
      parsed.activeView === 'workspace'
        ? 'workspace'
        : 'overview';

    return {
      language,
      currency: parsed.currency === 'EUR' ? 'EUR' : 'DKK',
      eurRate:
        typeof parsed.eurRate === 'number' && parsed.eurRate > 0
          ? parsed.eurRate
          : DEFAULT_EUR_RATE,
      activeView,
      activeBudgetId,
      lastSavedAt:
        typeof parsed.lastSavedAt === 'string'
          ? parsed.lastSavedAt
          : typeof parsed.lastUpdatedAt === 'string'
          ? parsed.lastUpdatedAt
          : new Date().toISOString(),
      lastUpdatedAt:
        typeof parsed.lastUpdatedAt === 'string'
          ? parsed.lastUpdatedAt
          : new Date().toISOString(),
      budgets,
      experienceLevel:
        parsed.experienceLevel === 'beginner' || parsed.experienceLevel === 'experienced'
          ? parsed.experienceLevel
          : undefined,
      businessModeEnabled:
        typeof parsed.businessModeEnabled === 'boolean'
          ? parsed.businessModeEnabled
          : budgets.some((b) => b.domain === 'business'),
      businessUnlockedByBypass: Boolean(parsed.businessUnlockedByBypass),
    };
  }

  // Legacy V1 backup schema compatibility
  if (parsed.workspaces && typeof parsed.workspaces === 'object') {
    const legacyWorkspaces = parsed.workspaces as Record<string, Partial<WorkspaceDataset>>;
    const legacyKeys = ['personal', 'freelance', 'smb'] as const;
    const migrated: WorkspaceDataset[] = legacyKeys
      .filter((m) => legacyWorkspaces[m])
      .map((m, idx) =>
        hydrateBudget(
          {
            ...legacyWorkspaces[m],
            id: `migrated-${m}`,
            domain: m === 'personal' ? 'private' : 'business',
            mode: m === 'personal' ? 'personal' : 'smb',
          },
          idx,
          language
        )
      );

    if (migrated.length === 0) return null;

    const legacyActive =
      typeof parsed.activeMode === 'string' ? `migrated-${parsed.activeMode}` : migrated[0].id;
    const activeBudgetId = migrated.some((b) => b.id === legacyActive)
      ? legacyActive
      : migrated[0].id;

    return {
      language,
      currency: parsed.currency === 'EUR' ? 'EUR' : 'DKK',
      eurRate:
        typeof parsed.eurRate === 'number' && parsed.eurRate > 0
          ? parsed.eurRate
          : DEFAULT_EUR_RATE,
      activeView: 'overview',
      activeBudgetId,
      lastSavedAt:
        typeof parsed.lastUpdatedAt === 'string'
          ? parsed.lastUpdatedAt
          : new Date().toISOString(),
      lastUpdatedAt:
        typeof parsed.lastUpdatedAt === 'string'
          ? parsed.lastUpdatedAt
          : new Date().toISOString(),
      budgets: migrated,
    };
  }

  return null;
}

function mirrorPartitionsToIndexedDb(
  prefs: StoredPrefs,
  personalPayload: StoredPartitionPayload,
  businessPayload: StoredPartitionPayload
): void {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(prefs, IDB_PREFS_KEY);
        store.put(personalPayload, IDB_PERSONAL_KEY);
        store.put(businessPayload, IDB_BUSINESS_KEY);
      } catch {
        // Ignore IndexedDB write errors silently
      }
    };
  } catch {
    // Ignore IndexedDB unavailability
  }
}

function clearIndexedDb(): void {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    window.indexedDB.deleteDatabase(IDB_NAME);
    window.indexedDB.deleteDatabase('ledger_local_first_db');
  } catch {
    // Ignore
  }
}

function readStoredPartition(
  storageKey: string,
  partition: StoragePartition,
  language: LanguageCode
): WorkspaceDataset[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<StoredPartitionPayload>;
    return hydratePartitionBudgets(parsed?.budgets, partition, language);
  } catch {
    return [];
  }
}

export interface StartupLocaleOverride {
  language: LanguageCode | null;
  currency: CurrencyCode | null;
}

/**
 * Parses startup locale & currency overrides from URL query parameters:
 * - `lang`: accepts "en" or "da" (case-insensitive)
 * - `currency`: accepts "EUR" or "DKK" (case-insensitive)
 */
export function parseStartupLocaleParams(
  search: string = typeof window !== 'undefined' ? window.location.search : ''
): StartupLocaleOverride {
  if (!search) return { language: null, currency: null };
  try {
    const params = new URLSearchParams(search);
    const rawLang = params.get('lang')?.trim().toLowerCase();
    const language: LanguageCode | null =
      rawLang === 'en' ? 'en' : rawLang === 'da' ? 'da' : null;

    const rawCurrency = params.get('currency')?.trim().toUpperCase();
    const currency: CurrencyCode | null =
      rawCurrency === 'EUR' ? 'EUR' : rawCurrency === 'DKK' ? 'DKK' : null;

    return { language, currency };
  } catch {
    return { language: null, currency: null };
  }
}

/**
 * Resolves initial language & currency before rendering the workspace:
 * - `lang`: URL param ("en" | "da") -> saved preference -> "da"
 * - `currency`: URL param ("EUR" | "DKK") -> if URL lang was given, "EUR" for "en" / "DKK" for "da"
 *   -> saved preference -> "EUR" if lang === "en" else "DKK"
 */
export function resolveStartupLocaleAndCurrency(
  savedLanguage?: LanguageCode,
  savedCurrency?: CurrencyCode,
  search?: string
): { language: LanguageCode; currency: CurrencyCode; hasUrlOverride: boolean } {
  const { language: urlLang, currency: urlCurrency } = parseStartupLocaleParams(search);
  const language: LanguageCode = urlLang ?? savedLanguage ?? 'da';
  const currency: CurrencyCode =
    urlCurrency ??
    (urlLang !== null
      ? urlLang === 'en'
        ? 'EUR'
        : 'DKK'
      : savedCurrency ?? (language === 'en' ? 'EUR' : 'DKK'));

  return {
    language,
    currency,
    hasUrlOverride: urlLang !== null || urlCurrency !== null,
  };
}

function persistPrefsOnly(prefs: StoredPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private mode errors
  }
  if (!('indexedDB' in window)) return;
  try {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(prefs, IDB_PREFS_KEY);
      } catch {
        // Ignore IndexedDB write errors silently
      }
    };
  } catch {
    // Ignore IndexedDB unavailability
  }
}

export function loadLedgerState(): LedgerState {
  try {
    const rawPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
    const rawPersonal = window.localStorage.getItem(PERSONAL_STORAGE_KEY);
    const rawBusiness = window.localStorage.getItem(BUSINESS_STORAGE_KEY);

    const parsedPrefs = rawPrefs ? (JSON.parse(rawPrefs) as Partial<StoredPrefs>) : {};
    const savedLanguage: LanguageCode | undefined =
      parsedPrefs.language === 'en' || parsedPrefs.language === 'da'
        ? parsedPrefs.language
        : undefined;
    const savedCurrency: CurrencyCode | undefined =
      parsedPrefs.currency === 'EUR' || parsedPrefs.currency === 'DKK'
        ? parsedPrefs.currency
        : undefined;

    const { language, currency, hasUrlOverride } = resolveStartupLocaleAndCurrency(
      savedLanguage,
      savedCurrency
    );

    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }

    if (!rawPrefs && !rawPersonal && !rawBusiness) {
      const emptyState = createEmptyLedgerState(language, currency);
      if (hasUrlOverride) {
        persistPrefsOnly({
          language,
          currency,
          eurRate: emptyState.eurRate,
          activeView: emptyState.activeView,
          activeBudgetId: emptyState.activeBudgetId,
          lastSavedAt: emptyState.lastSavedAt,
          lastUpdatedAt: emptyState.lastUpdatedAt,
          businessModeEnabled: false,
          businessUnlockedByBypass: false,
          hasTestedScenario: false,
          businessAutoUnlockNotified: false,
          testModeActive: false,
        });
      }
      return emptyState;
    }

    const personalBudgets = readStoredPartition(
      PERSONAL_STORAGE_KEY,
      'personal',
      language
    );
    const businessBudgets = readStoredPartition(
      BUSINESS_STORAGE_KEY,
      'business',
      language
    );
    const budgets = [...personalBudgets, ...businessBudgets];

    const matchedSaved =
      typeof parsedPrefs.activeBudgetId === 'string'
        ? budgets.find((b) => b.id === parsedPrefs.activeBudgetId)
        : undefined;
    const preferredActive =
      (matchedSaved && !matchedSaved.encryptedPayload ? matchedSaved : undefined) ??
      budgets.find((b) => !b.archived && !b.encryptedPayload) ??
      budgets.find((b) => !b.archived) ??
      budgets[0];
    const activeBudgetId = preferredActive?.id ?? '';

    const activeView =
      preferredActive &&
      !preferredActive.encryptedPayload &&
      !preferredActive.archived &&
      parsedPrefs.activeView === 'workspace'
        ? 'workspace'
        : 'overview';

    const nowIso = new Date().toISOString();
    const resolvedEurRate =
      typeof parsedPrefs.eurRate === 'number' && parsedPrefs.eurRate > 0
        ? parsedPrefs.eurRate
        : DEFAULT_EUR_RATE;
    const resolvedLastSavedAt =
      typeof parsedPrefs.lastSavedAt === 'string' ? parsedPrefs.lastSavedAt : nowIso;
    const resolvedLastUpdatedAt =
      typeof parsedPrefs.lastUpdatedAt === 'string' ? parsedPrefs.lastUpdatedAt : nowIso;
    const resolvedBusinessModeEnabled =
      typeof parsedPrefs.businessModeEnabled === 'boolean'
        ? parsedPrefs.businessModeEnabled
        : businessBudgets.length > 0;

    // Persist startup URL locale/currency to prefs ONLY — never overwrite existing budget partitions
    if (
      hasUrlOverride &&
      (savedLanguage !== language || savedCurrency !== currency)
    ) {
      persistPrefsOnly({
        language,
        currency,
        eurRate: resolvedEurRate,
        activeView,
        activeBudgetId,
        lastSavedAt: resolvedLastSavedAt,
        lastUpdatedAt: resolvedLastUpdatedAt,
        experienceLevel:
          parsedPrefs.experienceLevel === 'beginner' ||
          parsedPrefs.experienceLevel === 'experienced'
            ? parsedPrefs.experienceLevel
            : undefined,
        businessModeEnabled: resolvedBusinessModeEnabled,
        businessUnlockedByBypass: Boolean(parsedPrefs.businessUnlockedByBypass),
        hasTestedScenario: Boolean(parsedPrefs.hasTestedScenario),
        businessAutoUnlockNotified: Boolean(parsedPrefs.businessAutoUnlockNotified),
        testModeActive: Boolean(parsedPrefs.testModeActive),
      });
    }

    return {
      language,
      currency,
      eurRate: resolvedEurRate,
      activeView,
      activeBudgetId,
      lastSavedAt: resolvedLastSavedAt,
      lastUpdatedAt: resolvedLastUpdatedAt,
      budgets,
      experienceLevel:
        parsedPrefs.experienceLevel === 'beginner' ||
        parsedPrefs.experienceLevel === 'experienced'
          ? parsedPrefs.experienceLevel
          : undefined,
      businessModeEnabled: resolvedBusinessModeEnabled,
      businessUnlockedByBypass: Boolean(parsedPrefs.businessUnlockedByBypass),
      hasTestedScenario: Boolean(parsedPrefs.hasTestedScenario),
      businessAutoUnlockNotified: Boolean(parsedPrefs.businessAutoUnlockNotified),
      testModeActive: Boolean(parsedPrefs.testModeActive),
    };
  } catch {
    const { language, currency } = resolveStartupLocaleAndCurrency();
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
    return createEmptyLedgerState(language, currency);
  }
}

export function saveLedgerState(state: LedgerState): void {
  try {
    const personalBudgets = getPartitionBudgets(state.budgets, 'personal');
    const businessBudgets = getPartitionBudgets(state.budgets, 'business');

    const prefs: StoredPrefs = {
      language: state.language,
      currency: state.currency,
      eurRate: state.eurRate,
      activeView: state.budgets.length > 0 ? state.activeView : 'overview',
      activeBudgetId: state.budgets.some((b) => b.id === state.activeBudgetId)
        ? state.activeBudgetId
        : state.budgets[0]?.id ?? '',
      lastSavedAt: state.lastSavedAt,
      lastUpdatedAt: state.lastUpdatedAt,
      experienceLevel: state.experienceLevel,
      businessModeEnabled: Boolean(state.businessModeEnabled),
      businessUnlockedByBypass: Boolean(state.businessUnlockedByBypass),
      hasTestedScenario: Boolean(state.hasTestedScenario),
      businessAutoUnlockNotified: Boolean(state.businessAutoUnlockNotified),
      testModeActive: Boolean(state.testModeActive),
    };

    const personalPayload: StoredPartitionPayload = {
      partition: 'personal',
      updatedAt: state.lastUpdatedAt,
      budgets: personalBudgets,
    };

    const businessPayload: StoredPartitionPayload = {
      partition: 'business',
      updatedAt: state.lastUpdatedAt,
      budgets: businessBudgets,
    };

    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    window.localStorage.setItem(PERSONAL_STORAGE_KEY, JSON.stringify(personalPayload));
    window.localStorage.setItem(BUSINESS_STORAGE_KEY, JSON.stringify(businessPayload));

    mirrorPartitionsToIndexedDb(prefs, personalPayload, businessPayload);
  } catch {
    // Ignore storage quota errors silently
  }
}

export function wipePartitionLocalData(
  currentState: LedgerState,
  partition: StoragePartition
): LedgerState {
  const targetDomain: BudgetDomain = partition === 'personal' ? 'private' : 'business';
  const remaining = currentState.budgets.filter((b) => b.domain !== targetDomain);
  const nowIso = new Date().toISOString();
  const nextActiveCandidate =
    remaining.find((b) => b.id === currentState.activeBudgetId && !b.encryptedPayload) ??
    remaining.find((b) => !b.archived && !b.encryptedPayload) ??
    remaining.find((b) => !b.archived) ??
    remaining[0];
  const nextActiveId = nextActiveCandidate?.id ?? '';

  const nextState: LedgerState = {
    ...currentState,
    budgets: remaining,
    activeBudgetId: nextActiveId,
    activeView:
      nextActiveCandidate && !nextActiveCandidate.encryptedPayload
        ? currentState.activeView
        : 'overview',
    lastSavedAt: nowIso,
    lastUpdatedAt: nowIso,
  };

  try {
    window.localStorage.removeItem(
      partition === 'personal' ? PERSONAL_STORAGE_KEY : BUSINESS_STORAGE_KEY
    );
  } catch {
    // Ignore
  }

  saveLedgerState(nextState);
  return nextState;
}

export function wipeAllLocalData(
  language: LanguageCode = 'da',
  currency?: CurrencyCode
): LedgerState {
  try {
    window.localStorage.removeItem(PREFS_STORAGE_KEY);
    window.localStorage.removeItem(PERSONAL_STORAGE_KEY);
    window.localStorage.removeItem(BUSINESS_STORAGE_KEY);
    for (const legacyKey of LEGACY_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
    clearIndexedDb();
  } catch {
    // Ignore
  }

  return createEmptyLedgerState(language, currency);
}

export function getPartitionStorageUsageBytes(partition: StoragePartition): number {
  try {
    const key = partition === 'personal' ? PERSONAL_STORAGE_KEY : BUSINESS_STORAGE_KEY;
    const raw = window.localStorage.getItem(key);
    if (!raw) return 0;
    return new Blob([raw]).size;
  } catch {
    return 0;
  }
}

export function getLocalStorageUsageBytes(): number {
  try {
    const keys = [PREFS_STORAGE_KEY, PERSONAL_STORAGE_KEY, BUSINESS_STORAGE_KEY];
    let total = 0;
    for (const k of keys) {
      const raw = window.localStorage.getItem(k);
      if (raw) total += new Blob([raw]).size;
    }
    return total;
  } catch {
    return 0;
  }
}
