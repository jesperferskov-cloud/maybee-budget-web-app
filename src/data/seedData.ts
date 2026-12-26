import {
  AnnualBudgetPlan,
  BudgetMode,
  BuilderViewMode,
  BusinessSubType,
  InitialBusinessFundingInput,
  LanguageCode,
  LedgerState,
  ModulePlacement,
  StartupBudgetData,
  WorkspaceDataset,
} from '../types/budget';
import { DEFAULT_EUR_RATE } from '../utils/format';

export function createDefaultStartupBudget(
  funding?: InitialBusinessFundingInput,
  language: LanguageCode = 'da'
): StartupBudgetData {
  const da = language === 'da';
  const equityDkk =
    funding && Number.isFinite(funding.equityDkk)
      ? Math.max(0, Math.round(funding.equityDkk * 100) / 100)
      : 0;
  const bankLoanDkk =
    funding && Number.isFinite(funding.bankLoanDkk)
      ? Math.max(0, Math.round(funding.bankLoanDkk * 100) / 100)
      : 0;
  const creditLineDkk =
    funding && Number.isFinite(funding.creditLineDkk)
      ? Math.max(0, Math.round(funding.creditLineDkk * 100) / 100)
      : 0;
  const grantsOrInvestorDkk =
    funding &&
    typeof funding.grantsOrInvestorDkk === 'number' &&
    Number.isFinite(funding.grantsOrInvestorDkk)
      ? Math.max(0, Math.round(funding.grantsOrInvestorDkk * 100) / 100)
      : 0;
  const reserveDkk =
    funding && Number.isFinite(funding.initialLiquidityReserveDkk)
      ? Math.max(0, Math.round(funding.initialLiquidityReserveDkk * 100) / 100)
      : 0;

  const bankLoanTermMonths =
    funding &&
    typeof funding.bankLoanTermMonths === 'number' &&
    Number.isFinite(funding.bankLoanTermMonths) &&
    funding.bankLoanTermMonths > 0
      ? Math.round(funding.bankLoanTermMonths)
      : bankLoanDkk > 0
      ? 36
      : 36;

  const bankLoanInterestRatePct =
    funding &&
    typeof funding.bankLoanInterestRatePct === 'number' &&
    Number.isFinite(funding.bankLoanInterestRatePct) &&
    funding.bankLoanInterestRatePct >= 0
      ? Math.round(funding.bankLoanInterestRatePct * 100) / 100
      : bankLoanDkk > 0
      ? 5.5
      : 0;

  const bankLoanCadence =
    funding?.bankLoanCadence === 'quarterly' ? 'quarterly' : 'monthly';
  const bankLoanType =
    funding?.bankLoanType === 'serial' ? 'serial' : 'annuity';
  const bankLoanGraceMonths =
    funding &&
    typeof funding.bankLoanGraceMonths === 'number' &&
    Number.isFinite(funding.bankLoanGraceMonths) &&
    funding.bankLoanGraceMonths > 0
      ? Math.min(Math.max(0, Math.round(funding.bankLoanGraceMonths)), Math.max(0, bankLoanTermMonths - 1))
      : 0;
  const bankLoanOriginationFeeDkk =
    funding &&
    typeof funding.bankLoanOriginationFeeDkk === 'number' &&
    Number.isFinite(funding.bankLoanOriginationFeeDkk) &&
    funding.bankLoanOriginationFeeDkk > 0
      ? Math.round(funding.bankLoanOriginationFeeDkk * 100) / 100
      : 0;

  const items =
    reserveDkk > 0
      ? [
          {
            id: `st-reserve-${Date.now().toString(36)}`,
            title: da
              ? 'Likviditetsreserve (kassebeholdning)'
              : 'Liquidity reserve (cash buffer)',
            category: 'reserve' as const,
            enteredAmountDkk: reserveDkk,
            amountInputMode: 'gross' as const,
            vatRateCode: '0' as const,
            notes: da
              ? 'Initial driftsreserve · kobles automatisk til Driftsbudget (Primo)'
              : 'Initial operating buffer · automatically linked to Operating Budget (Opening)',
          },
        ]
      : [];

  return {
    startingCapitalDkk: equityDkk,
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
    items,
  };
}

export function parseBudgetYearOrNull(input?: string): number | null {
  if (!input || typeof input !== 'string') return null;
  const match = input.match(/(?:^|\D)(20\d{2})(?:\D|$)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 2000 && parsed <= 2099 ? parsed : null;
}

export function parseBudgetYear(
  periodLabel?: string,
  workspaceName?: string,
  fallbackYear: number = new Date().getFullYear()
): number {
  return (
    parseBudgetYearOrNull(periodLabel) ??
    parseBudgetYearOrNull(workspaceName) ??
    (Number.isFinite(fallbackYear) && fallbackYear >= 2000
      ? fallbackYear
      : new Date().getFullYear())
  );
}

export function resolveWorkspaceYear(
  ws: Pick<WorkspaceDataset, 'periodLabel' | 'annualPlan' | 'workspaceName'>
): number {
  const fromPeriod = parseBudgetYearOrNull(ws.periodLabel);
  if (fromPeriod !== null) return fromPeriod;
  if (
    ws.annualPlan &&
    typeof ws.annualPlan.year === 'number' &&
    ws.annualPlan.year >= 2000 &&
    ws.annualPlan.year <= 2099
  ) {
    return ws.annualPlan.year;
  }
  return parseBudgetYear(ws.periodLabel, ws.workspaceName);
}

export function resolveWorkspacePeriodLabel(
  ws: Pick<WorkspaceDataset, 'periodLabel' | 'annualPlan' | 'workspaceName'>
): string {
  const trimmed = ws.periodLabel?.trim();
  if (trimmed) return trimmed;
  return String(resolveWorkspaceYear(ws));
}

export function createEmptyAnnualPlan(
  year: number = new Date().getFullYear(),
  openingBalanceDkk = 0,
  creditLimitDkk = 0
): AnnualBudgetPlan {
  return {
    year,
    openingBalanceDkk: Number.isFinite(openingBalanceDkk) ? openingBalanceDkk : 0,
    creditLimitDkk: Number.isFinite(creditLimitDkk) ? Math.max(0, creditLimitDkk) : 0,
    targetReserveDkk: 0,
    monthlyTransfersDkk: new Array<number>(12).fill(0),
    items: [],
  };
}

export function getDefaultModulesForMode(
  mode: BudgetMode,
  prefix: string
): ModulePlacement[] {
  if (mode === 'personal') {
    return [
      { instanceId: `${prefix}-mod-advisor`, moduleId: 'transfer-advisor', colSpan: 12 },
      { instanceId: `${prefix}-mod-matrix`, moduleId: 'annual-matrix', colSpan: 12 },
      { instanceId: `${prefix}-mod-chart`, moduleId: 'cashflow-chart', colSpan: 6 },
      { instanceId: `${prefix}-mod-savings`, moduleId: 'savings-goals', colSpan: 6 },
      { instanceId: `${prefix}-mod-subs`, moduleId: 'subscription-audit', colSpan: 6 },
      { instanceId: `${prefix}-mod-alloc`, moduleId: 'budget-allocation', colSpan: 6 },
    ];
  }
  return [
    { instanceId: `${prefix}-mod-advisor`, moduleId: 'transfer-advisor', colSpan: 12 },
    { instanceId: `${prefix}-mod-matrix`, moduleId: 'annual-matrix', colSpan: 12 },
    { instanceId: `${prefix}-mod-vat`, moduleId: 'vat-reserve', colSpan: 6 },
    { instanceId: `${prefix}-mod-chart`, moduleId: 'cashflow-chart', colSpan: 6 },
    { instanceId: `${prefix}-mod-pnl`, moduleId: 'pnl-statement', colSpan: 6 },
    { instanceId: `${prefix}-mod-payroll`, moduleId: 'payroll', colSpan: 6 },
  ];
}

export function isBudgetCompletelyEmpty(ws: WorkspaceDataset): boolean {
  return (
    ws.annualPlan.items.length === 0 &&
    ws.transactions.length === 0 &&
    ws.savingsGoals.length === 0 &&
    ws.subscriptions.length === 0 &&
    ws.payroll.length === 0 &&
    (ws.startupBudget?.items.length ?? 0) === 0 &&
    (ws.startupBudget?.startingCapitalDkk ?? 0) === 0 &&
    (ws.startupBudget?.bankLoanDkk ?? 0) === 0 &&
    (ws.startupBudget?.creditLineDkk ?? 0) === 0
  );
}

export function createBudgetTemplate(params: {
  id: string;
  workspaceName: string;
  mode: BudgetMode;
  language?: LanguageCode;
  businessSubType?: BusinessSubType;
  entitySubtitle?: string;
  periodLabel?: string;
  builderViewMode?: BuilderViewMode;
  initialOpeningBalanceDkk?: number;
  initialCreditLimitDkk?: number;
  initialBusinessFunding?: InitialBusinessFundingInput;
}): WorkspaceDataset {
  const nowIso = new Date().toISOString();
  const prefix = params.id.slice(0, 10);
  const da = (params.language ?? 'da') === 'da';
  const initialBuilderMode: BuilderViewMode = params.builderViewMode ?? 'choice';
  const initialOpening =
    typeof params.initialOpeningBalanceDkk === 'number' &&
    Number.isFinite(params.initialOpeningBalanceDkk)
      ? Math.round(params.initialOpeningBalanceDkk * 100) / 100
      : 0;
  const initialCreditLimit =
    typeof params.initialCreditLimitDkk === 'number' &&
    Number.isFinite(params.initialCreditLimitDkk)
      ? Math.max(0, Math.round(params.initialCreditLimitDkk * 100) / 100)
      : 0;
  const resolvedYear = parseBudgetYear(params.periodLabel, params.workspaceName);
  const resolvedPeriodLabel = params.periodLabel?.trim() || String(resolvedYear);

  if (params.mode === 'personal') {
    return {
      id: params.id,
      domain: 'private',
      mode: 'personal',
      builderViewMode: initialBuilderMode,
      builderStep: 1,
      matrixViewMode: 'simplified',
      workspaceName: params.workspaceName,
      entitySubtitle:
        params.entitySubtitle?.trim() ||
        (da ? 'Privat husstand · Netto' : 'Personal household · Net'),
      periodLabel: resolvedPeriodLabel,
      updatedAt: nowIso,
      showVatAndTaxInPersonal: false,
      cashBalanceDkk: initialOpening,
      vatRate: 0,
      taxRate: 0,
      vatNextDueDate: '',
      vatReserveAllocatedDkk: 0,
      budgets: [
        {
          id: `${prefix}-b1`,
          name: da ? 'Bolig & Forbrug' : 'Housing & Utilities',
          group: 'fixed',
          monthlyLimitDkk: 0,
        },
        {
          id: `${prefix}-b2`,
          name: da ? 'Forsikring & A-kasse' : 'Insurance & Union',
          group: 'fixed',
          monthlyLimitDkk: 0,
        },
        {
          id: `${prefix}-b3`,
          name: da ? 'Transport' : 'Transport',
          group: 'fixed',
          monthlyLimitDkk: 0,
        },
        {
          id: `${prefix}-b4`,
          name: da ? 'Dagligvarer' : 'Groceries',
          group: 'variable',
          monthlyLimitDkk: 0,
        },
        {
          id: `${prefix}-b5`,
          name: da ? 'Fritid & Øvrigt' : 'Leisure & Misc',
          group: 'variable',
          monthlyLimitDkk: 0,
        },
      ],
      transactions: [],
      annualPlan: createEmptyAnnualPlan(resolvedYear, initialOpening, initialCreditLimit),
      payroll: [],
      savingsGoals: [],
      historicalMonths: [],
      quarterlyProjection: [
        { id: `${prefix}-q1`, quarter: 'Q1', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
        { id: `${prefix}-q2`, quarter: 'Q2', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
        { id: `${prefix}-q3`, quarter: 'Q3', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
        { id: `${prefix}-q4`, quarter: 'Q4', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
      ],
      subscriptions: [],
      departmentBudgets: [],
      apArItems: [],
      pnlAdjustments: { cogsDkk: 0, depreciationDkk: 0, financialItemsDkk: 0 },
      activeModules: getDefaultModulesForMode('personal', prefix),
      activeModulePresetId: 'standard',
      customBuckets: [],
    };
  }

  const startupBudget = createDefaultStartupBudget(
    params.initialBusinessFunding,
    params.language
  );
  const businessCreditLimit =
    params.initialBusinessFunding !== undefined
      ? Math.max(0, Math.round(params.initialBusinessFunding.creditLineDkk * 100) / 100)
      : initialCreditLimit;
  // When startup funding is configured, Likviditetsreserve flows into Driftsbudget via
  // linked source `'establishment_reserve'` so annualPlan.openingBalanceDkk stays 0 (zero double-counting).
  const businessManualOpening =
    params.initialBusinessFunding !== undefined ? 0 : initialOpening;
  const hasAnyStartupSeed =
    startupBudget.startingCapitalDkk > 0 ||
    (startupBudget.bankLoanDkk ?? 0) > 0 ||
    (startupBudget.creditLineDkk ?? 0) > 0 ||
    startupBudget.items.length > 0;
  const businessBuilderMode: BuilderViewMode =
    params.builderViewMode ??
    (params.businessSubType === 'startup' || hasAnyStartupSeed ? 'full' : 'choice');

  return {
    id: params.id,
    domain: 'business',
    mode: 'smb',
    builderViewMode: businessBuilderMode,
    builderStep: 1,
    matrixViewMode: 'full',
    businessSubType: params.businessSubType ?? 'operating',
    startupBudget,
    workspaceName: params.workspaceName,
    entitySubtitle:
      params.entitySubtitle?.trim() ||
      (da
        ? 'Enkeltmandsvirksomhed / ApS · 25% DK Moms'
        : 'Sole Proprietorship / Company · 25% DK VAT'),
    periodLabel: resolvedPeriodLabel,
    updatedAt: nowIso,
    cashBalanceDkk: businessManualOpening,
    vatRate: 0.25,
    taxRate: 0.22,
    vatNextDueDate: '',
    vatReserveAllocatedDkk: 0,
    budgets: [
      {
        id: `${prefix}-b1`,
        name: da ? 'Kontorleje & Drift' : 'Office Rent & Facilities',
        group: 'fixed',
        monthlyLimitDkk: 0,
      },
      {
        id: `${prefix}-b2`,
        name: da ? 'Cloud & Infrastruktur' : 'Cloud & Infrastructure',
        group: 'opex',
        monthlyLimitDkk: 0,
      },
      {
        id: `${prefix}-b3`,
        name: da ? 'Software & Licenser' : 'Software & Licenses',
        group: 'fixed',
        monthlyLimitDkk: 0,
      },
      {
        id: `${prefix}-b4`,
        name: da ? 'Marketing & Salg' : 'Marketing & Sales',
        group: 'variable',
        monthlyLimitDkk: 0,
      },
      {
        id: `${prefix}-b5`,
        name: da ? 'Revision & Jura' : 'Audit & Legal',
        group: 'opex',
        monthlyLimitDkk: 0,
      },
      {
        id: `${prefix}-b6`,
        name: da ? 'Finansiering & Lån' : 'Financing & Loans',
        group: 'fixed',
        monthlyLimitDkk: 0,
      },
    ],
    transactions: [],
    annualPlan: createEmptyAnnualPlan(
      resolvedYear,
      businessManualOpening,
      businessCreditLimit
    ),
    payroll: [],
    savingsGoals: [],
    historicalMonths: [],
    quarterlyProjection: [
      { id: `${prefix}-q1`, quarter: 'Q1', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
      { id: `${prefix}-q2`, quarter: 'Q2', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
      { id: `${prefix}-q3`, quarter: 'Q3', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
      { id: `${prefix}-q4`, quarter: 'Q4', projectedRevenueDkk: 0, projectedExpensesDkk: 0 },
    ],
    subscriptions: [],
    departmentBudgets: [],
    apArItems: [],
    pnlAdjustments: { cogsDkk: 0, depreciationDkk: 0, financialItemsDkk: 0 },
    activeModules: getDefaultModulesForMode('smb', prefix),
    activeModulePresetId: 'business-vat',
    customBuckets: [],
  };
}

/**
 * Resets all financial figures and line items in an existing budget back to 0,00 kr.
 * while preserving the budget's name, mode, period, and customized module layout.
 */
export function createZeroedBudgetCopy(ws: WorkspaceDataset): WorkspaceDataset {
  const nowIso = new Date().toISOString();
  return {
    ...ws,
    builderViewMode: 'choice',
    builderStep: 1,
    matrixViewMode: ws.mode === 'personal' ? 'simplified' : 'full',
    updatedAt: nowIso,
    cashBalanceDkk: 0,
    vatReserveAllocatedDkk: 0,
    budgets: ws.budgets.map((b) => ({ ...b, monthlyLimitDkk: 0 })),
    transactions: [],
    annualPlan: createEmptyAnnualPlan(resolveWorkspaceYear(ws)),
    payroll: [],
    savingsGoals: [],
    historicalMonths: [],
    quarterlyProjection: ws.quarterlyProjection.map((q) => ({
      ...q,
      projectedRevenueDkk: 0,
      projectedExpensesDkk: 0,
    })),
    subscriptions: [],
    departmentBudgets: [],
    apArItems: [],
    pnlAdjustments: { cogsDkk: 0, depreciationDkk: 0, financialItemsDkk: 0 },
    startupBudget: ws.domain === 'business' ? createDefaultStartupBudget() : undefined,
    customBuckets: ws.customBuckets.map((bucket) => ({
      ...bucket,
      targetDkk: 0,
      items: [],
    })),
  };
}

export function createPracticeTestPersonalBudget(
  language: LanguageCode = 'da'
): WorkspaceDataset {
  const da = language === 'da';
  const currentYear = new Date().getFullYear();
  const id = `test-personal-${Date.now().toString(36)}`;
  const base = createBudgetTemplate({
    id,
    workspaceName: da
      ? `Privat øvelsesbudget ${currentYear}`
      : `Personal Practice Budget ${currentYear}`,
    mode: 'personal',
    language,
    entitySubtitle: da
      ? 'Privat øvelse · Testtilstand'
      : 'Personal practice · Test mode',
    periodLabel: String(currentYear),
    builderViewMode: 'full',
  });

  const fill12 = (val: number) => new Array<number>(12).fill(val);
  const quarterly = (val: number) => [val, 0, 0, val, 0, 0, val, 0, 0, val, 0, 0];
  const biannualMarSep = (val: number) => [0, 0, val, 0, 0, 0, 0, 0, val, 0, 0, 0];
  const oneTimeJul = (val: number) => [0, 0, 0, 0, 0, 0, val, 0, 0, 0, 0, 0];

  return {
    ...base,
    builderViewMode: 'full',
    builderStep: 3,
    cashBalanceDkk: 12000,
    budgets: [
      { id: `${id}-b1`, name: da ? 'Bolig & Forbrug' : 'Housing & Utilities', group: 'fixed', monthlyLimitDkk: 9000 },
      { id: `${id}-b2`, name: da ? 'Forsikring & A-kasse' : 'Insurance & Union', group: 'fixed', monthlyLimitDkk: 1600 },
      { id: `${id}-b3`, name: da ? 'Transport' : 'Transport', group: 'fixed', monthlyLimitDkk: 1200 },
      { id: `${id}-b4`, name: da ? 'Dagligvarer' : 'Groceries', group: 'variable', monthlyLimitDkk: 4500 },
      { id: `${id}-b5`, name: da ? 'Fritid & Øvrigt' : 'Leisure & Misc', group: 'variable', monthlyLimitDkk: 1500 },
    ],
    annualPlan: {
      year: currentYear,
      openingBalanceDkk: 12000,
      targetReserveDkk: 5000,
      monthlyTransfersDkk: new Array<number>(12).fill(0),
      items: [
        {
          id: `${id}-inc-1`,
          title: da ? 'Løn efter skat' : 'Net salary',
          category: da ? 'Lønindkomst' : 'Salary',
          type: 'income',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'personal_income',
          frequency: 'monthly',
          paymentTiming: 'last_banking_day',
          notes: da ? 'Fast månedlig udbetaling' : 'Regular monthly payout',
          monthlyAmountsDkk: fill12(24500),
        },
        {
          id: `${id}-exp-1`,
          title: da ? 'Husleje & varme' : 'Rent & heating',
          category: da ? 'Bolig & Forbrug' : 'Housing & Utilities',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'monthly',
          paymentTiming: 'first_banking_day',
          notes: '',
          monthlyAmountsDkk: fill12(8200),
        },
        {
          id: `${id}-exp-2`,
          title: da ? 'Mad & dagligvarer' : 'Food & groceries',
          category: da ? 'Dagligvarer' : 'Groceries',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'monthly',
          paymentTiming: 'mid_month',
          notes: '',
          monthlyAmountsDkk: fill12(4200),
        },
        {
          id: `${id}-exp-3`,
          title: da ? 'Transport / Pendlerkort' : 'Transport / Commute pass',
          category: da ? 'Transport' : 'Transport',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'monthly',
          paymentTiming: 'first_banking_day',
          notes: '',
          monthlyAmountsDkk: fill12(1150),
        },
        {
          id: `${id}-exp-4`,
          title: da ? 'Mobil, internet & streaming' : 'Mobile, internet & streaming',
          category: da ? 'Bolig & Forbrug' : 'Housing & Utilities',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'monthly',
          paymentTiming: 'first_banking_day',
          notes: '',
          monthlyAmountsDkk: fill12(650),
        },
        {
          id: `${id}-exp-5`,
          title: da ? 'Indbo- & ulykkesforsikring' : 'Home & accident insurance',
          category: da ? 'Forsikring & A-kasse' : 'Insurance & Union',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'custom_months',
          paymentTiming: 'first_banking_day',
          notes: da ? 'Kvartalsregning (Jan, Apr, Jul, Okt)' : 'Quarterly bill (Jan, Apr, Jul, Oct)',
          monthlyAmountsDkk: quarterly(1800),
        },
        {
          id: `${id}-exp-6`,
          title: da ? 'A-kasse & fagforening' : 'Union & unemployment fund',
          category: da ? 'Forsikring & A-kasse' : 'Insurance & Union',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'monthly',
          paymentTiming: 'first_banking_day',
          notes: '',
          monthlyAmountsDkk: fill12(950),
        },
        {
          id: `${id}-exp-7`,
          title: da ? 'Tandlæge & eftersyn' : 'Dentist & checkup',
          category: da ? 'Fritid & Øvrigt' : 'Leisure & Misc',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'custom_months',
          paymentTiming: 'mid_month',
          notes: da ? 'Halvårlig (Mar, Sep)' : 'Bi-annual (Mar, Sep)',
          monthlyAmountsDkk: biannualMarSep(1600),
        },
        {
          id: `${id}-exp-8`,
          title: da ? 'Sommerferie' : 'Summer holiday',
          category: da ? 'Fritid & Øvrigt' : 'Leisure & Misc',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency: 'one_time',
          paymentTiming: 'first_banking_day',
          notes: da ? 'Planlagt ferieudgift i juli' : 'Planned July holiday expense',
          monthlyAmountsDkk: oneTimeJul(6500),
        },
      ],
    },
    savingsGoals: [
      {
        id: `${id}-goal-1`,
        name: da ? 'Nødopsparing' : 'Emergency buffer',
        accountType: da ? 'Opsparingskonto' : 'Savings account',
        currentDkk: 12000,
        targetDkk: 30000,
        monthlyContributionDkk: 1500,
      },
    ],
  };
}

export function createEmptyLedgerState(
  language: LanguageCode = 'da',
  currency?: 'DKK' | 'EUR'
): LedgerState {
  const nowIso = new Date().toISOString();
  const resolvedCurrency: 'DKK' | 'EUR' =
    currency === 'EUR' || currency === 'DKK'
      ? currency
      : language === 'en'
      ? 'EUR'
      : 'DKK';
  return {
    language,
    currency: resolvedCurrency,
    eurRate: DEFAULT_EUR_RATE,
    activeView: 'overview',
    activeBudgetId: '',
    lastSavedAt: nowIso,
    lastUpdatedAt: nowIso,
    budgets: [],
    businessModeEnabled: false,
    businessUnlockedByBypass: false,
    hasTestedScenario: false,
    businessAutoUnlockNotified: false,
    testModeActive: false,
  };
}

export const INITIAL_LEDGER_STATE: LedgerState = createEmptyLedgerState('da', 'DKK');
