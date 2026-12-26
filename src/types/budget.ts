export type BudgetDomain = 'private' | 'business';

export type BudgetMode = 'personal' | 'smb';

export type BusinessSubType = 'operating' | 'startup';

export type PaymentTiming =
  | 'first_banking_day'
  | 'mid_month'
  | 'last_banking_day';

export type LanguageCode = 'da' | 'en';

export type CurrencyCode = 'DKK' | 'EUR';

export type ActiveSection = 'overview' | 'workspace';

export type TransactionType = 'income' | 'expense' | 'savings';

export type TransactionStatus = 'cleared' | 'scheduled' | 'invoiced' | 'overdue';

export type AmountInputMode = 'net' | 'gross';

export type VatRateCode = '25' | '0' | 'reverse_charge';

export type TaxTag =
  | 'private_non_deductible'
  | 'operating_expense'
  | 'vat_settlement'
  | 'tax_reserve'
  | 'taxable_revenue'
  | 'personal_income';

export type BudgetGroup = 'fixed' | 'variable' | 'opex' | 'savings';

export type GridSpan = 4 | 6 | 12;

export type ModuleTier = 'core' | 'growth' | 'smb';

export type BuiltInModuleId =
  | 'transfer-advisor'
  | 'annual-matrix'
  | 'kpi-strip'
  | 'cashflow-chart'
  | 'budget-allocation'
  | 'savings-goals'
  | 'vat-reserve'
  | 'quarterly-projection'
  | 'subscription-audit'
  | 'runway-simulator'
  | 'department-costs'
  | 'ap-ar-summary'
  | 'pnl-statement'
  | 'payroll'
  | 'transactions'
  | 'custom-bucket';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  category: string;
  type: TransactionType;
  /** Canonical net amount in DKK (excl. VAT) for P&L and budget consistency */
  amountDkk: number;
  /** Raw entered amount in DKK in the selected amountInputMode */
  enteredAmountDkk: number;
  amountInputMode: AmountInputMode;
  vatRateCode: VatRateCode;
  taxTag: TaxTag;
  /** Backwards-compatible flag kept in sync with vatRateCode === '25' */
  vatApplicable: boolean;
  status: TransactionStatus;
  counterparty?: string;
  paymentTiming?: PaymentTiming;
  /** Optional link to the parent AnnualBudgetLineItem when synced from the 12-month matrix */
  annualItemId?: string;
}

export interface BudgetCategory {
  id: string;
  name: string;
  group: BudgetGroup;
  monthlyLimitDkk: number;
}

export interface PayrollEntry {
  id: string;
  role: string;
  department: string;
  grossMonthlyDkk: number;
  pensionPct: number;
  atpFerieDkk: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  accountType: string;
  currentDkk: number;
  targetDkk: number;
  monthlyContributionDkk: number;
}

export interface MonthlySnapshot {
  month: string;
  incomeDkk: number;
  expensesDkk: number;
  budgetedExpensesDkk: number;
}

export interface QuarterlyProjectionItem {
  id: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  projectedRevenueDkk: number;
  projectedExpensesDkk: number;
}

export interface RecurringSubscription {
  id: string;
  name: string;
  category: string;
  billingCycle: 'Monthly' | 'Annual';
  monthlyCostDkk: number;
  active: boolean;
}

export interface DepartmentBudget {
  id: string;
  department: string;
  monthlyBudgetDkk: number;
  nonPayrollSpendDkk: number;
}

export interface ApArItem {
  id: string;
  kind: 'receivable' | 'payable';
  counterparty: string;
  reference: string;
  dueDate: string;
  amountDkk: number;
  status: 'open' | 'overdue' | 'paid';
}

export interface PnlAdjustments {
  cogsDkk: number;
  depreciationDkk: number;
  financialItemsDkk: number; // positive = financial income, negative = interest cost
}

export interface CustomBucketItem {
  id: string;
  label: string;
  amountDkk: number;
}

export interface CustomBucket {
  id: string;
  title: string;
  subtitle: string;
  monthlyTargetDkk: number;
  items: CustomBucketItem[];
}

export interface ModulePlacement {
  instanceId: string;
  moduleId: BuiltInModuleId;
  colSpan: GridSpan;
  customBucketId?: string;
}

export type BudgetItemFrequency = 'monthly' | 'one_time' | 'custom_months';

export type WorkspaceSubTab = 'annual' | 'modules';

export type LoanRepaymentCadence = 'monthly' | 'quarterly';

export type LoanAmortizationType = 'annuity' | 'serial';

export type AnnualBudgetItemSource =
  | 'manual'
  | 'establishment_loan'
  | 'establishment_reserve';

export interface AnnualBudgetLineItem {
  id: string;
  title: string;
  category: string;
  type: 'income' | 'expense';
  amountInputMode: AmountInputMode;
  vatRateCode: VatRateCode;
  taxTag: TaxTag;
  frequency: BudgetItemFrequency;
  paymentTiming?: PaymentTiming;
  notes: string;
  /** Optional explicit savings classification for personal/household savings items */
  isSavings?: boolean;
  /** Origin of line item — linked establishment items are synthesized read-only to prevent double-counting */
  source?: AnnualBudgetItemSource;
  /** When true, item is managed from its linked source (e.g. Etableringsbudget) */
  readOnly?: boolean;
  /** Length-12 array [Jan..Dec] of entered amounts in DKK (0 = inactive in that month) */
  monthlyAmountsDkk: number[];
}

export interface AnnualBudgetPlan {
  year: number;
  /** Starting carried-over balance entering January ("Startsaldo / Primo") */
  openingBalanceDkk: number;
  /** Optional agreed credit/overdraft limit in DKK ("Kreditramme / budgetkredit", >= 0) */
  creditLimitDkk?: number;
  /** Minimum target reserve/buffer across all 12 months ("Målbuffer") */
  targetReserveDkk: number;
  /** Length-12 array [Jan..Dec] of planned/actual monthly transfers ("Overførsel") */
  monthlyTransfersDkk: number[];
  items: AnnualBudgetLineItem[];
}

export type StartupDebitGroup = 'fixed_assets' | 'current_assets';

export type StartupCostItemSource = 'manual' | 'establishment_loan_fee';

export type StartupCostCategory =
  | 'deposit'
  | 'interior'
  | 'it'
  | 'equipment'
  | 'inventory'
  | 'marketing'
  | 'legal'
  | 'reserve'
  | 'other';

export interface StartupCostItem {
  id: string;
  title: string;
  category: StartupCostCategory;
  /** Entered amount in DKK according to amountInputMode */
  enteredAmountDkk: number;
  amountInputMode: AmountInputMode;
  vatRateCode: VatRateCode;
  notes?: string;
  source?: StartupCostItemSource;
  readOnly?: boolean;
}

export interface StartupBudgetData {
  /** Eget indskud / egenkapital ("Egenkapital / egen opsparing") */
  startingCapitalDkk: number;
  /** Backwards-compatible external debt aggregate (bankLoanDkk + creditLineDkk + grantsOrInvestorDkk) */
  externalFinancingDkk: number;
  /** Erhvervslån / virksomhedslån i banken (Hovedstol) */
  bankLoanDkk?: number;
  /** Repayment horizon in months ("Løbetid (md.)") */
  bankLoanTermMonths?: number;
  /** Annual interest rate in % ("Rente p.a.") */
  bankLoanInterestRatePct?: number;
  /** Repayment cadence ("Terminsrytme"): monthly or quarterly */
  bankLoanCadence?: LoanRepaymentCadence;
  /** Amortization profile ("Lånetype"): Annuitet ('annuity') or Serielån ('serial') */
  bankLoanType?: LoanAmortizationType;
  /** Optional interest-only grace period in months ("Afdragsfrihed (md.)") */
  bankLoanGraceMonths?: number;
  /** Optional one-time loan origination fee in DKK ("Stiftelsesomkostning / gebyr") */
  bankLoanOriginationFeeDkk?: number;
  /** Kassekredit / aftalt kreditramme */
  creditLineDkk?: number;
  /** Optional Tilskud / investorindskud */
  grantsOrInvestorDkk?: number;
  items: StartupCostItem[];
}

export interface InitialBusinessFundingInput {
  equityDkk: number;
  bankLoanDkk: number;
  bankLoanTermMonths?: number;
  bankLoanInterestRatePct?: number;
  bankLoanCadence?: LoanRepaymentCadence;
  bankLoanType?: LoanAmortizationType;
  bankLoanGraceMonths?: number;
  bankLoanOriginationFeeDkk?: number;
  creditLineDkk: number;
  grantsOrInvestorDkk?: number;
  initialLiquidityReserveDkk: number;
}

export type BuilderViewMode = 'choice' | 'guided' | 'full';
export type BuilderStep = 1 | 2 | 3;
export type MatrixViewMode = 'simplified' | 'full';
export type MatrixGroupingMode = 'grouped' | 'flat';
export type WorkspaceCanvasView = 'matrix' | 'modules' | 'split';

export interface SavedModulePreset {
  id: string;
  name: string;
  placements: ModulePlacement[];
  updatedAt: string;
}

export interface BudgetEncryptedPayload {
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  lockedAt: string;
}

export interface WorkspaceDataset {
  id: string;
  /** Immutable domain assigned at budget creation: strictly separates Privat ('private') and Virksomhed ('business') */
  domain: BudgetDomain;
  mode: BudgetMode;
  /** True when the budget was created as a sample/demo budget (enables Demo badge and one-click delete) */
  isDemo?: boolean;
  /** True when the budget has been moved to the local archive */
  archived?: boolean;
  /** ISO timestamp of when the budget was archived */
  archivedAt?: string;
  /** When present, all sensitive financial fields are encrypted at rest with PBKDF2 + AES-256-GCM */
  encryptedPayload?: BudgetEncryptedPayload;
  /** Preserved budget year displayed while encryptedPayload is locked */
  lockedYear?: number;
  /** Controls progressive onboarding & 3-step Budgetbygger vs full modular workspace */
  builderViewMode?: BuilderViewMode;
  /** Active step (1..3) when in 'guided' mode */
  builderStep?: BuilderStep;
  /** Active workspace canvas mode: primary 12-month Matrix, dedicated Budgetmoduler workspace, or Side-by-Side split */
  workspaceCanvasView?: WorkspaceCanvasView;
  /** Currently selected built-in or user-saved Modul-workspace preset ID */
  activeModulePresetId?: string;
  /** User-saved Modul-workspace layout presets persisted locally per budget */
  savedModulePresets?: SavedModulePreset[];
  /** Display level for the 12-Month Budget Matrix ('simplified' 4-row overview vs 'full' line-item matrix) */
  matrixViewMode?: MatrixViewMode;
  /** Expense layout inside the Full 12-Month Matrix ('grouped' by category vs 'flat' all line items) */
  matrixGroupingMode?: MatrixGroupingMode;
  /** For SMB/Business budgets: switch between Operating (Driftsbudget) and Startup (Etableringsbudget) */
  businessSubType?: BusinessSubType;
  /** Linked Startup / CAPEX budget for SMB workspaces */
  startupBudget?: StartupBudgetData;
  workspaceName: string;
  entitySubtitle: string;
  periodLabel: string;
  updatedAt: string;
  /** In Personal mode, VAT & tax calculations stay hidden unless explicitly enabled */
  showVatAndTaxInPersonal?: boolean;
  cashBalanceDkk: number;
  vatRate: number;
  taxRate: number;
  vatNextDueDate: string;
  vatReserveAllocatedDkk: number;
  budgets: BudgetCategory[];
  transactions: Transaction[];
  annualPlan: AnnualBudgetPlan;
  payroll: PayrollEntry[];
  savingsGoals: SavingsGoal[];
  historicalMonths: MonthlySnapshot[];
  quarterlyProjection: QuarterlyProjectionItem[];
  subscriptions: RecurringSubscription[];
  departmentBudgets: DepartmentBudget[];
  apArItems: ApArItem[];
  pnlAdjustments: PnlAdjustments;
  activeModules: ModulePlacement[];
  customBuckets: CustomBucket[];
}

export type ExperienceLevel = 'beginner' | 'experienced';

export interface LedgerState {
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  activeView: ActiveSection;
  activeBudgetId: string;
  lastSavedAt: string;
  lastUpdatedAt: string;
  budgets: WorkspaceDataset[];
  /** Explicit complexity preference ('beginner' keeps business modules gated in Personal mode; 'experienced' unlocks them) */
  experienceLevel?: ExperienceLevel;
  /** Explicit local preference: shows the separated Virksomhed section on Overblik (default false for new users) */
  businessModeEnabled?: boolean;
  /** True when user explicitly bypassed the Privat-first learning gate for Virksomhed */
  businessUnlockedByBypass?: boolean;
  /** True once user has tested a transfer, start-balance, or what-if scenario */
  hasTestedScenario?: boolean;
  /** Tracks whether the auto-unlock notification has been shown */
  businessAutoUnlockNotified?: boolean;
  /** True while creator Test Mode sample data is active */
  testModeActive?: boolean;
}

export interface ModuleDefinition {
  id: BuiltInModuleId;
  title: string;
  description: string;
  defaultSpan: GridSpan;
  allowedSpans: GridSpan[];
  tier: ModuleTier;
  recommendedModes: BudgetMode[];
}
