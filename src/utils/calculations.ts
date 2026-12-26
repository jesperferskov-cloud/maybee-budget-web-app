import {
  AmountInputMode,
  AnnualBudgetLineItem,
  LoanAmortizationType,
  LoanRepaymentCadence,
  PayrollEntry,
  StartupBudgetData,
  Transaction,
  VatRateCode,
  WorkspaceDataset,
} from '../types/budget';

export interface StartupLoanSchedule {
  principalDkk: number;
  termMonths: number;
  graceMonths: number;
  annualInterestRatePct: number;
  cadence: LoanRepaymentCadence;
  loanType: LoanAmortizationType;
  originationFeeDkk: number;
  totalPeriods: number;
  gracePeriods: number;
  /** First scheduled period payment (Afdrag + Renter) */
  firstPeriodPaymentDkk: number;
  firstPeriodPrincipalDkk: number;
  firstPeriodInterestDkk: number;
  /** Final scheduled period payment (Afdrag + Renter) */
  lastPeriodPaymentDkk: number;
  lastPeriodPrincipalDkk: number;
  lastPeriodInterestDkk: number;
  /** Peak single-period payment across the loan's life */
  peakPeriodPaymentDkk: number;
  /** Convenience alias equal to firstPeriodPaymentDkk */
  periodicPaymentDkk: number;
  /** Total interest paid across the entire loan term */
  totalLifetimeInterestDkk: number;
  /** Total repayment (principal + lifetime interest) */
  totalLifetimeRepaymentDkk: number;
  /** Year-1 12-month Afdrag schedule (0% VAT, balance-sheet principal repayment) */
  monthlyPrincipalAmountsDkk: number[];
  /** Year-1 12-month Renter schedule (0% VAT, tax-deductible interest expense) */
  monthlyInterestAmountsDkk: number[];
  /** Year-1 12-month combined Ydelse (Afdrag + Renter) */
  monthlyAmountsDkk: number[];
  annualPrincipalDkk: number;
  annualInterestDkk: number;
  annualPaymentDkk: number;
  monthlyEquivalentDkk: number;
  monthlyInterestEquivalentDkk: number;
}

export interface StartupLoanComparison {
  selected: StartupLoanSchedule;
  annuity: StartupLoanSchedule;
  serial: StartupLoanSchedule;
  /** Positive when Serielån has lower total lifetime interest than Annuitet */
  interestSavingsSerialDkk: number;
  /** First-period payment difference (serial minus annuity; > 0 means Serielån starts higher) */
  firstPeriodDiffSerialVsAnnuityDkk: number;
  /** Final-period payment difference (serial minus annuity; < 0 means Serielån ends lower) */
  lastPeriodDiffSerialVsAnnuityDkk: number;
}

export function resolveStartupBankLoanDkk(startup?: StartupBudgetData): number {
  if (!startup) return 0;
  if (typeof startup.bankLoanDkk === 'number' && Number.isFinite(startup.bankLoanDkk)) {
    return round2(Math.max(0, startup.bankLoanDkk));
  }
  if (
    startup.creditLineDkk === undefined &&
    startup.grantsOrInvestorDkk === undefined &&
    typeof startup.externalFinancingDkk === 'number' &&
    Number.isFinite(startup.externalFinancingDkk)
  ) {
    return round2(Math.max(0, startup.externalFinancingDkk));
  }
  return 0;
}

export function resolveStartupCreditLineDkk(startup?: StartupBudgetData): number {
  if (!startup) return 0;
  if (typeof startup.creditLineDkk === 'number' && Number.isFinite(startup.creditLineDkk)) {
    return round2(Math.max(0, startup.creditLineDkk));
  }
  return 0;
}

export function resolveStartupGrantsOrInvestorDkk(startup?: StartupBudgetData): number {
  if (!startup) return 0;
  if (
    typeof startup.grantsOrInvestorDkk === 'number' &&
    Number.isFinite(startup.grantsOrInvestorDkk)
  ) {
    return round2(Math.max(0, startup.grantsOrInvestorDkk));
  }
  return 0;
}

export function resolveStartupLoanOriginationFeeDkk(startup?: StartupBudgetData): number {
  if (!startup) return 0;
  if (
    typeof startup.bankLoanOriginationFeeDkk === 'number' &&
    Number.isFinite(startup.bankLoanOriginationFeeDkk)
  ) {
    return round2(Math.max(0, startup.bankLoanOriginationFeeDkk));
  }
  return 0;
}

export function getStartupLiquidityReserveDkk(startup?: StartupBudgetData): number {
  if (!startup || !Array.isArray(startup.items)) return 0;
  let total = 0;
  for (const item of startup.items) {
    if (item.category !== 'reserve') continue;
    total += Math.max(0, item.enteredAmountDkk || 0);
  }
  return round2(total);
}

function buildLoanScheduleForProfile(params: {
  principalDkk: number;
  termMonths: number;
  graceMonths: number;
  annualInterestRatePct: number;
  cadence: LoanRepaymentCadence;
  loanType: LoanAmortizationType;
  originationFeeDkk: number;
}): StartupLoanSchedule {
  const {
    principalDkk,
    termMonths,
    annualInterestRatePct,
    cadence,
    loanType,
    originationFeeDkk,
  } = params;

  const monthlyPrincipalAmountsDkk = new Array<number>(12).fill(0);
  const monthlyInterestAmountsDkk = new Array<number>(12).fill(0);
  const monthlyAmountsDkk = new Array<number>(12).fill(0);

  const clampedGraceMonths =
    termMonths > 0
      ? Math.min(Math.max(0, Math.round(params.graceMonths)), Math.max(0, termMonths - 1))
      : 0;

  if (principalDkk <= 0) {
    return {
      principalDkk: 0,
      termMonths,
      graceMonths: clampedGraceMonths,
      annualInterestRatePct,
      cadence,
      loanType,
      originationFeeDkk,
      totalPeriods: 0,
      gracePeriods: 0,
      firstPeriodPaymentDkk: 0,
      firstPeriodPrincipalDkk: 0,
      firstPeriodInterestDkk: 0,
      lastPeriodPaymentDkk: 0,
      lastPeriodPrincipalDkk: 0,
      lastPeriodInterestDkk: 0,
      peakPeriodPaymentDkk: 0,
      periodicPaymentDkk: 0,
      totalLifetimeInterestDkk: 0,
      totalLifetimeRepaymentDkk: 0,
      monthlyPrincipalAmountsDkk,
      monthlyInterestAmountsDkk,
      monthlyAmountsDkk,
      annualPrincipalDkk: 0,
      annualInterestDkk: 0,
      annualPaymentDkk: 0,
      monthlyEquivalentDkk: 0,
      monthlyInterestEquivalentDkk: 0,
    };
  }

  const periodsPerYear = cadence === 'quarterly' ? 4 : 12;
  const monthsPerPeriod = cadence === 'quarterly' ? 3 : 1;
  const quarterMonths = [2, 5, 8, 11]; // Mar, Jun, Sep, Dec

  const hasAmortizingTerm = termMonths > 0;
  const totalPeriods = hasAmortizingTerm
    ? Math.max(1, Math.ceil(termMonths / monthsPerPeriod))
    : periodsPerYear;
  const gracePeriods = hasAmortizingTerm
    ? Math.min(Math.floor(clampedGraceMonths / monthsPerPeriod), Math.max(0, totalPeriods - 1))
    : totalPeriods;
  const amortizingPeriods = Math.max(0, totalPeriods - gracePeriods);
  const r = annualInterestRatePct / 100 / periodsPerYear;

  let annuityPayment = 0;
  if (amortizingPeriods > 0) {
    if (r > 0) {
      const factor = Math.pow(1 + r, amortizingPeriods);
      annuityPayment = (principalDkk * (r * factor)) / (factor - 1);
    } else {
      annuityPayment = principalDkk / amortizingPeriods;
    }
  }
  const serialFixedPrincipal =
    amortizingPeriods > 0 ? principalDkk / amortizingPeriods : 0;

  let remaining = principalDkk;
  let totalLifetimeInterestDkk = 0;
  let totalLifetimePrincipalDkk = 0;
  let firstPeriodPaymentDkk = 0;
  let firstPeriodPrincipalDkk = 0;
  let firstPeriodInterestDkk = 0;
  let lastPeriodPaymentDkk = 0;
  let lastPeriodPrincipalDkk = 0;
  let lastPeriodInterestDkk = 0;
  let peakPeriodPaymentDkk = 0;

  for (let p = 0; p < totalPeriods; p++) {
    const interest = round2(remaining * r);
    let principalPaid = 0;

    if (p < gracePeriods || amortizingPeriods === 0) {
      principalPaid = 0;
    } else if (p === totalPeriods - 1) {
      principalPaid = round2(remaining);
    } else if (loanType === 'serial') {
      principalPaid = round2(Math.min(remaining, serialFixedPrincipal));
    } else {
      principalPaid = round2(Math.min(remaining, Math.max(0, annuityPayment - interest)));
    }

    const payment = round2(principalPaid + interest);
    remaining = round2(Math.max(0, remaining - principalPaid));

    totalLifetimeInterestDkk = round2(totalLifetimeInterestDkk + interest);
    totalLifetimePrincipalDkk = round2(totalLifetimePrincipalDkk + principalPaid);

    if (p === 0) {
      firstPeriodPaymentDkk = payment;
      firstPeriodPrincipalDkk = principalPaid;
      firstPeriodInterestDkk = interest;
    }
    if (p === totalPeriods - 1) {
      lastPeriodPaymentDkk = payment;
      lastPeriodPrincipalDkk = principalPaid;
      lastPeriodInterestDkk = interest;
    }
    if (payment > peakPeriodPaymentDkk) {
      peakPeriodPaymentDkk = payment;
    }

    // Map into Year-1 12-month Driftsbudget schedule
    if (cadence === 'quarterly') {
      if (p < 4) {
        const mIdx = quarterMonths[p];
        monthlyPrincipalAmountsDkk[mIdx] = principalPaid;
        monthlyInterestAmountsDkk[mIdx] = interest;
        monthlyAmountsDkk[mIdx] = payment;
      }
    } else if (p < 12) {
      monthlyPrincipalAmountsDkk[p] = principalPaid;
      monthlyInterestAmountsDkk[p] = interest;
      monthlyAmountsDkk[p] = payment;
    }
  }

  const annualPrincipalDkk = round2(
    monthlyPrincipalAmountsDkk.reduce((sum, v) => sum + v, 0)
  );
  const annualInterestDkk = round2(
    monthlyInterestAmountsDkk.reduce((sum, v) => sum + v, 0)
  );
  const annualPaymentDkk = round2(annualPrincipalDkk + annualInterestDkk);
  const monthlyEquivalentDkk = round2(annualPaymentDkk / 12);
  const monthlyInterestEquivalentDkk = round2(annualInterestDkk / 12);

  return {
    principalDkk,
    termMonths,
    graceMonths: clampedGraceMonths,
    annualInterestRatePct,
    cadence,
    loanType,
    originationFeeDkk,
    totalPeriods,
    gracePeriods,
    firstPeriodPaymentDkk,
    firstPeriodPrincipalDkk,
    firstPeriodInterestDkk,
    lastPeriodPaymentDkk,
    lastPeriodPrincipalDkk,
    lastPeriodInterestDkk,
    peakPeriodPaymentDkk,
    periodicPaymentDkk: firstPeriodPaymentDkk,
    totalLifetimeInterestDkk,
    totalLifetimeRepaymentDkk: round2(totalLifetimePrincipalDkk + totalLifetimeInterestDkk),
    monthlyPrincipalAmountsDkk,
    monthlyInterestAmountsDkk,
    monthlyAmountsDkk,
    annualPrincipalDkk,
    annualInterestDkk,
    annualPaymentDkk,
    monthlyEquivalentDkk,
    monthlyInterestEquivalentDkk,
  };
}

/**
 * Computes exact Annuitet or Serielån amortization schedule (including grace periods
 * and separate year-1 Afdrag / Renter rows) for a business bank loan.
 */
export function computeStartupLoanSchedule(
  startup?: StartupBudgetData,
  overrideLoanType?: LoanAmortizationType
): StartupLoanSchedule {
  const principalDkk = resolveStartupBankLoanDkk(startup);
  const termMonths =
    startup &&
    typeof startup.bankLoanTermMonths === 'number' &&
    Number.isFinite(startup.bankLoanTermMonths) &&
    startup.bankLoanTermMonths > 0
      ? Math.round(startup.bankLoanTermMonths)
      : 0;
  const graceMonths =
    startup &&
    typeof startup.bankLoanGraceMonths === 'number' &&
    Number.isFinite(startup.bankLoanGraceMonths) &&
    startup.bankLoanGraceMonths > 0
      ? Math.round(startup.bankLoanGraceMonths)
      : 0;
  const annualInterestRatePct =
    startup &&
    typeof startup.bankLoanInterestRatePct === 'number' &&
    Number.isFinite(startup.bankLoanInterestRatePct) &&
    startup.bankLoanInterestRatePct >= 0
      ? round2(startup.bankLoanInterestRatePct)
      : 0;
  const cadence: LoanRepaymentCadence =
    startup?.bankLoanCadence === 'quarterly' ? 'quarterly' : 'monthly';
  const loanType: LoanAmortizationType =
    overrideLoanType ?? (startup?.bankLoanType === 'serial' ? 'serial' : 'annuity');
  const originationFeeDkk = resolveStartupLoanOriginationFeeDkk(startup);

  return buildLoanScheduleForProfile({
    principalDkk,
    termMonths,
    graceMonths,
    annualInterestRatePct,
    cadence,
    loanType,
    originationFeeDkk,
  });
}

/**
 * Computes side-by-side Annuitet vs. Serielån schedules for instant liquidity & total-interest comparison.
 */
export function computeStartupLoanComparison(
  startup?: StartupBudgetData
): StartupLoanComparison {
  const selectedType: LoanAmortizationType =
    startup?.bankLoanType === 'serial' ? 'serial' : 'annuity';
  const annuity = computeStartupLoanSchedule(startup, 'annuity');
  const serial = computeStartupLoanSchedule(startup, 'serial');
  const selected = selectedType === 'serial' ? serial : annuity;

  return {
    selected,
    annuity,
    serial,
    interestSavingsSerialDkk: round2(
      annuity.totalLifetimeInterestDkk - serial.totalLifetimeInterestDkk
    ),
    firstPeriodDiffSerialVsAnnuityDkk: round2(
      serial.firstPeriodPaymentDkk - annuity.firstPeriodPaymentDkk
    ),
    lastPeriodDiffSerialVsAnnuityDkk: round2(
      serial.lastPeriodPaymentDkk - annuity.lastPeriodPaymentDkk
    ),
  };
}

export interface VatBreakdown {
  netDkk: number;
  vatDkk: number;
  grossDkk: number;
  reverseChargeBaseDkk: number;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Exact Danish VAT (Moms) math:
 * - 25% standard Danish VAT:
 *   - Net -> Gross: net * 1.25 = gross; vat = net * 0.25
 *   - Gross -> Net: vat = gross * 0.20; net = gross - vat (gross * 0.80)
 * - 0% / Momsfri: net = gross, vat = 0
 * - Reverse Charge / EU: net = gross cashflow (vatCash = 0), reverseChargeBaseDkk = net
 */
export function computeVatBreakdown(
  enteredAmountDkk: number,
  inputMode: AmountInputMode,
  vatRateCode: VatRateCode
): VatBreakdown {
  const amt = Math.max(0, enteredAmountDkk);
  if (vatRateCode === '25') {
    if (inputMode === 'gross') {
      const grossDkk = round2(amt);
      const vatDkk = round2(grossDkk * 0.2);
      const netDkk = round2(grossDkk - vatDkk);
      return { netDkk, vatDkk, grossDkk, reverseChargeBaseDkk: 0 };
    }
    const netDkk = round2(amt);
    const vatDkk = round2(netDkk * 0.25);
    const grossDkk = round2(netDkk + vatDkk);
    return { netDkk, vatDkk, grossDkk, reverseChargeBaseDkk: 0 };
  }

  const netDkk = round2(amt);
  if (vatRateCode === 'reverse_charge') {
    return {
      netDkk,
      vatDkk: 0,
      grossDkk: netDkk,
      reverseChargeBaseDkk: netDkk,
    };
  }

  return {
    netDkk,
    vatDkk: 0,
    grossDkk: netDkk,
    reverseChargeBaseDkk: 0,
  };
}

export function getTransactionBreakdown(tx: Transaction): VatBreakdown {
  const inputMode: AmountInputMode = tx.amountInputMode ?? 'net';
  const vatRateCode: VatRateCode = tx.vatRateCode ?? (tx.vatApplicable ? '25' : '0');
  const entered =
    typeof tx.enteredAmountDkk === 'number' && !Number.isNaN(tx.enteredAmountDkk)
      ? tx.enteredAmountDkk
      : tx.amountDkk;

  return computeVatBreakdown(entered, inputMode, vatRateCode);
}

export function isVatAndTaxEnabled(workspace: WorkspaceDataset): boolean {
  return workspace.domain === 'business' && workspace.mode === 'smb';
}

const GENERATED_ANNUAL_TX_RE = /^ann-tx-(.+)-m(?:1[0-2]|[1-9])$/;

/** Returns true when a transaction ID was auto-generated from an annualPlan matrix row. */
export function isGeneratedAnnualTransactionId(txId?: string): boolean {
  return typeof txId === 'string' && GENERATED_ANNUAL_TX_RE.test(txId);
}

/**
 * Extracts the linked AnnualBudgetLineItem ID from a Transaction—either from
 * its explicit `annualItemId` field or, as a self-healing fallback for legacy
 * persisted entries, from the generated `ann-tx-<annualItemId>-m<1..12>` ID.
 */
export function getLinkedAnnualItemId(
  tx: Pick<Transaction, 'id' | 'annualItemId'>
): string | undefined {
  if (typeof tx.annualItemId === 'string' && tx.annualItemId.trim().length > 0) {
    return tx.annualItemId;
  }
  if (typeof tx.id === 'string') {
    const match = GENERATED_ANNUAL_TX_RE.exec(tx.id);
    if (match?.[1]) {
      return match[1];
    }
  }
  return undefined;
}

/**
 * Single-source-of-truth deduplication guard: returns true when a ledger
 * Transaction is already represented by a row in `annualPlan.items` (via
 * explicit/recovered parent link, generated `ann-tx-*` ID, CSV sync, or exact
 * title + type + month + amount match) so it is never double-counted in the
 * 12-Month Budget Matrix, Balance & Transfer Advisor, charts, or KPIs.
 */
export function isTransactionCoveredByAnnualPlan(
  tx: Transaction,
  annualItems: AnnualBudgetLineItem[]
): boolean {
  // Auto-generated `ann-tx-*` child rows are mirror rows of recurring matrix items
  // and must never be counted separately on top of the matrix.
  if (isGeneratedAnnualTransactionId(tx.id)) {
    return true;
  }

  if (annualItems.length === 0) return false;

  // 1. Explicit parent link (or recovered parent ID)
  const linkedId = getLinkedAnnualItemId(tx);
  if (linkedId && annualItems.some((item) => item.id === linkedId)) {
    return true;
  }

  // 2. CSV-imported ledger rows already synced into `ann-csv*` matrix rows
  if (
    tx.id.startsWith('csv-') &&
    annualItems.some((item) => item.id.startsWith('ann-csv'))
  ) {
    return true;
  }

  // 3. Semantic deduplication guard for unlinked/legacy duplicate rows
  const monthMatch = /^\d{4}-(\d{2})-\d{2}/.exec(tx.date || '');
  const monthIndex = monthMatch
    ? Math.max(0, Math.min(11, parseInt(monthMatch[1], 10) - 1))
    : 0;
  const txDesc = tx.description.trim().toLowerCase();
  if (!txDesc) return false;

  const breakdown = getTransactionBreakdown(tx);
  const entered =
    typeof tx.enteredAmountDkk === 'number' && !Number.isNaN(tx.enteredAmountDkk)
      ? tx.enteredAmountDkk
      : tx.amountDkk;
  const txCandidateAmounts = [entered, breakdown.netDkk, breakdown.grossDkk].filter(
    (v) => v > 0
  );
  if (txCandidateAmounts.length === 0) return false;

  for (const item of annualItems) {
    const typesCompatible =
      item.type === tx.type || (tx.type === 'savings' && item.type === 'expense');
    if (!typesCompatible) continue;
    if (item.title.trim().toLowerCase() !== txDesc) continue;

    const itemMonthAmt = item.monthlyAmountsDkk[monthIndex] ?? 0;
    if (itemMonthAmt <= 0) continue;

    const itemBd = computeVatBreakdown(
      itemMonthAmt,
      item.amountInputMode,
      item.vatRateCode
    );
    const matchesAmount = txCandidateAmounts.some(
      (amt) =>
        Math.abs(itemMonthAmt - amt) < 0.05 ||
        Math.abs(itemBd.netDkk - amt) < 0.05 ||
        Math.abs(itemBd.grossDkk - amt) < 0.05
    );
    if (matchesAmount) {
      return true;
    }
  }

  return false;
}

export interface DerivedMetrics {
  totalIncomeDkk: number;
  totalExpensesExclPayrollDkk: number;
  totalFixedCostsDkk: number;
  totalVariableCostsDkk: number;
  totalOpexDkk: number;
  totalPayrollDkk: number;
  totalOutflowDkk: number;
  totalSavingsDkk: number;
  netOperatingCashflowDkk: number;
  freeCashflowAfterSavingsDkk: number;
  savingsRatePct: number;
  outputVatDkk: number;
  inputVatDkk: number;
  /** Signed VAT balance: > 0 means VAT payable (skyldig), < 0 means VAT receivable (til gode) */
  netVatBalanceDkk: number;
  /** Positive payable amount (0 if receivable) */
  netVatPayableDkk: number;
  /** Positive receivable amount (0 if payable) */
  vatReceivableDkk: number;
  reverseChargeSalesDkk: number;
  reverseChargePurchasesDkk: number;
  reverseChargeTotalDkk: number;
  deductibleExpensesDkk: number;
  nonDeductibleExpensesDkk: number;
  taxReserveTaggedDkk: number;
  vatSettlementTaggedDkk: number;
  vatCoveragePct: number;
  estimatedTaxProvisionDkk: number;
  safeOwnerDrawDkk: number;
  grossRunwayMonths: number;
  netRunwayMonths: number | null; // null indicates cashflow positive (infinite runway)
  monthlyBudgetLimitDkk: number;
  budgetUtilizationPct: number;
  overdueReceivablesDkk: number;
  pendingReceivablesDkk: number;
  categoryActuals: Record<string, number>;
}

export function calculatePayrollEntryTotal(entry: PayrollEntry): number {
  const pension = Math.round(entry.grossMonthlyDkk * (entry.pensionPct / 100));
  return entry.grossMonthlyDkk + pension + entry.atpFerieDkk;
}

export function computeWorkspaceMetrics(workspace: WorkspaceDataset): DerivedMetrics {
  const categoryActuals: Record<string, number> = {};
  const budgetGroupByCategory: Record<string, string> = {};

  for (const b of workspace.budgets) {
    budgetGroupByCategory[b.name] = b.group;
  }

  let totalIncomeDkk = 0;
  let totalExpensesExclPayrollDkk = 0;
  let totalFixedCostsDkk = 0;
  let totalVariableCostsDkk = 0;
  let totalOpexDkk = 0;
  let totalSavingsDkk = 0;
  let outputVatDkk = 0;
  let inputVatDkk = 0;
  let reverseChargeSalesDkk = 0;
  let reverseChargePurchasesDkk = 0;
  let deductibleExpensesDkk = 0;
  let nonDeductibleExpensesDkk = 0;
  let taxReserveTaggedDkk = 0;
  let vatSettlementTaggedDkk = 0;
  let overdueReceivablesDkk = 0;
  let pendingReceivablesDkk = 0;

  // 1. Aggregate 12-month budget plan items (skip any legacy synthesized establishment rows to prevent double-counting)
  for (const item of workspace.annualPlan.items) {
    if (
      item.source === 'establishment_loan' ||
      item.source === 'establishment_reserve'
    ) {
      continue;
    }
    let annualNet = 0;
    let annualVat = 0;
    let annualReverseCharge = 0;

    for (let m = 0; m < 12; m++) {
      const raw = item.monthlyAmountsDkk[m] ?? 0;
      if (raw <= 0) continue;
      const bd = computeVatBreakdown(raw, item.amountInputMode, item.vatRateCode);
      annualNet += bd.netDkk;
      annualVat += bd.vatDkk;
      annualReverseCharge += bd.reverseChargeBaseDkk;
    }

    const monthlyNet = annualNet / 12;
    const monthlyVat = annualVat / 12;
    const monthlyReverseCharge = annualReverseCharge / 12;

    if (item.taxTag === 'tax_reserve') {
      taxReserveTaggedDkk += monthlyNet;
    } else if (item.taxTag === 'vat_settlement') {
      vatSettlementTaggedDkk += monthlyNet;
    }

    if (item.type === 'income') {
      totalIncomeDkk += monthlyNet;
      outputVatDkk += monthlyVat;
      reverseChargeSalesDkk += monthlyReverseCharge;
    } else {
      totalExpensesExclPayrollDkk += monthlyNet;
      categoryActuals[item.category] = (categoryActuals[item.category] ?? 0) + monthlyNet;

      const group = budgetGroupByCategory[item.category];
      if (group === 'fixed') {
        totalFixedCostsDkk += monthlyNet;
      } else if (group === 'opex') {
        totalOpexDkk += monthlyNet;
      } else {
        totalVariableCostsDkk += monthlyNet;
      }

      inputVatDkk += monthlyVat;
      reverseChargePurchasesDkk += monthlyReverseCharge;

      if (item.taxTag === 'operating_expense') {
        deductibleExpensesDkk += monthlyNet;
      } else if (item.taxTag === 'private_non_deductible') {
        nonDeductibleExpensesDkk += monthlyNet;
      }
    }
  }

  // 2. Aggregate standalone ledger transactions (skip any rows already represented in annualPlan)
  for (const tx of workspace.transactions) {
    if (isTransactionCoveredByAnnualPlan(tx, workspace.annualPlan.items)) {
      continue;
    }
    const breakdown = getTransactionBreakdown(tx);
    const netAmt = breakdown.netDkk;

    if (tx.taxTag === 'tax_reserve') {
      taxReserveTaggedDkk += netAmt;
    } else if (tx.taxTag === 'vat_settlement') {
      vatSettlementTaggedDkk += netAmt;
    }

    if (tx.type === 'income') {
      totalIncomeDkk += netAmt;
      outputVatDkk += breakdown.vatDkk;
      reverseChargeSalesDkk += breakdown.reverseChargeBaseDkk;

      if (tx.status === 'overdue') {
        overdueReceivablesDkk += netAmt;
      } else if (tx.status === 'invoiced' || tx.status === 'scheduled') {
        pendingReceivablesDkk += netAmt;
      }
    } else if (tx.type === 'expense') {
      totalExpensesExclPayrollDkk += netAmt;
      categoryActuals[tx.category] = (categoryActuals[tx.category] ?? 0) + netAmt;

      const group = budgetGroupByCategory[tx.category];
      if (group === 'fixed') {
        totalFixedCostsDkk += netAmt;
      } else if (group === 'opex') {
        totalOpexDkk += netAmt;
      } else {
        totalVariableCostsDkk += netAmt;
      }

      inputVatDkk += breakdown.vatDkk;
      reverseChargePurchasesDkk += breakdown.reverseChargeBaseDkk;

      if (tx.taxTag === 'operating_expense') {
        deductibleExpensesDkk += netAmt;
      } else if (tx.taxTag === 'private_non_deductible') {
        nonDeductibleExpensesDkk += netAmt;
      }
    } else if (tx.type === 'savings') {
      totalSavingsDkk += netAmt;
      categoryActuals[tx.category] = (categoryActuals[tx.category] ?? 0) + netAmt;
    }
  }

  // 3. Aggregate active recurring subscriptions so KPIs, Overview & P&L match the 12-Month Matrix
  const vatEnabledForSubs = isVatAndTaxEnabled(workspace);
  for (const sub of workspace.subscriptions) {
    if (!sub.active || sub.monthlyCostDkk <= 0) continue;
    const subBreakdown = computeVatBreakdown(
      sub.monthlyCostDkk,
      vatEnabledForSubs ? 'net' : 'gross',
      vatEnabledForSubs ? '25' : '0'
    );
    const subNet = subBreakdown.netDkk;
    totalExpensesExclPayrollDkk += subNet;
    totalFixedCostsDkk += subNet;
    const subCat = sub.category || 'Abonnementer';
    categoryActuals[subCat] = (categoryActuals[subCat] ?? 0) + subNet;
    inputVatDkk += subBreakdown.vatDkk;
    if (vatEnabledForSubs) {
      deductibleExpensesDkk += subNet;
    } else {
      nonDeductibleExpensesDkk += subNet;
    }
  }

  const isBusiness = isVatAndTaxEnabled(workspace);

  // 4. Synthesize linked establishment loan repayment (Afdrag + Renter, source: 'establishment_loan') once with 0% VAT
  if (isBusiness && workspace.startupBudget) {
    const loanSchedule = computeStartupLoanSchedule(workspace.startupBudget);
    if (loanSchedule.principalDkk > 0 && loanSchedule.monthlyEquivalentDkk > 0) {
      totalExpensesExclPayrollDkk += loanSchedule.monthlyEquivalentDkk;
      totalFixedCostsDkk += loanSchedule.monthlyEquivalentDkk;
      const loanCat = 'Finansiering & Lån';
      categoryActuals[loanCat] =
        (categoryActuals[loanCat] ?? 0) + loanSchedule.monthlyEquivalentDkk;
      // Only actual year-1 interest (Renter) is tax-deductible; principal (Afdrag) is balance-sheet repayment
      if (loanSchedule.monthlyInterestEquivalentDkk > 0) {
        deductibleExpensesDkk += loanSchedule.monthlyInterestEquivalentDkk;
      }
    }
  }

  const totalPayrollDkk = isBusiness
    ? workspace.payroll.reduce((sum, item) => sum + calculatePayrollEntryTotal(item), 0)
    : 0;

  // Payroll is a deductible business operating cost
  if (isBusiness) {
    deductibleExpensesDkk += totalPayrollDkk;
  }

  const totalOutflowDkk = round2(totalExpensesExclPayrollDkk + totalPayrollDkk);
  const netOperatingCashflowDkk = round2(totalIncomeDkk - totalOutflowDkk);
  const freeCashflowAfterSavingsDkk = round2(netOperatingCashflowDkk - totalSavingsDkk);

  const effectiveSavingsDkk = !isBusiness
    ? Math.max(0, totalSavingsDkk + Math.max(0, freeCashflowAfterSavingsDkk))
    : Math.max(0, netOperatingCashflowDkk);

  const savingsRatePct =
    totalIncomeDkk > 0 ? (effectiveSavingsDkk / totalIncomeDkk) * 100 : 0;

  // Strict zero-leakage isolation: private budgets never emit VAT, reverse charge, or tax reserves
  outputVatDkk = isBusiness ? round2(outputVatDkk) : 0;
  inputVatDkk = isBusiness ? round2(inputVatDkk) : 0;
  if (!isBusiness) {
    reverseChargeSalesDkk = 0;
    reverseChargePurchasesDkk = 0;
    deductibleExpensesDkk = 0;
    taxReserveTaggedDkk = 0;
    vatSettlementTaggedDkk = 0;
  }

  const netVatBalanceDkk = isBusiness ? round2(outputVatDkk - inputVatDkk) : 0;
  const netVatPayableDkk = isBusiness ? Math.max(0, netVatBalanceDkk) : 0;
  const vatReceivableDkk = isBusiness ? Math.max(0, round2(-netVatBalanceDkk)) : 0;

  const vatCoveragePct =
    isBusiness && netVatPayableDkk > 0
      ? Math.min(100, (workspace.vatReserveAllocatedDkk / netVatPayableDkk) * 100)
      : 100;

  const effectiveTaxRate = !isBusiness
    ? 0
    : workspace.taxRate > 0
    ? workspace.taxRate
    : 0.22;

  const taxableProfitDkk = !isBusiness
    ? 0
    : Math.max(0, totalIncomeDkk - deductibleExpensesDkk);

  const estimatedTaxProvisionDkk = isBusiness
    ? round2(taxableProfitDkk * effectiveTaxRate)
    : 0;
  const safeOwnerDrawDkk = isBusiness
    ? Math.max(0, round2(taxableProfitDkk - estimatedTaxProvisionDkk))
    : 0;

  const linkedReserveDkk = isBusiness
    ? getStartupLiquidityReserveDkk(workspace.startupBudget)
    : 0;
  const effectiveCashForRunwayDkk = round2(workspace.cashBalanceDkk + linkedReserveDkk);

  const grossRunwayMonths =
    totalOutflowDkk > 0 ? effectiveCashForRunwayDkk / totalOutflowDkk : 99;

  const monthlyNetBurn = totalOutflowDkk - totalIncomeDkk;
  const netRunwayMonths =
    monthlyNetBurn > 0 ? effectiveCashForRunwayDkk / monthlyNetBurn : null;

  const monthlyBudgetLimitDkk = workspace.budgets
    .filter((b) => b.group !== 'savings')
    .reduce((sum, b) => sum + b.monthlyLimitDkk, 0);

  const budgetUtilizationPct =
    monthlyBudgetLimitDkk > 0
      ? (totalExpensesExclPayrollDkk / monthlyBudgetLimitDkk) * 100
      : 0;

  return {
    totalIncomeDkk: round2(totalIncomeDkk),
    totalExpensesExclPayrollDkk: round2(totalExpensesExclPayrollDkk),
    totalFixedCostsDkk: round2(totalFixedCostsDkk),
    totalVariableCostsDkk: round2(totalVariableCostsDkk),
    totalOpexDkk: round2(totalOpexDkk + totalFixedCostsDkk),
    totalPayrollDkk: round2(totalPayrollDkk),
    totalOutflowDkk,
    totalSavingsDkk: round2(totalSavingsDkk),
    netOperatingCashflowDkk,
    freeCashflowAfterSavingsDkk,
    savingsRatePct,
    outputVatDkk,
    inputVatDkk,
    netVatBalanceDkk,
    netVatPayableDkk,
    vatReceivableDkk,
    reverseChargeSalesDkk: round2(reverseChargeSalesDkk),
    reverseChargePurchasesDkk: round2(reverseChargePurchasesDkk),
    reverseChargeTotalDkk: round2(reverseChargeSalesDkk + reverseChargePurchasesDkk),
    deductibleExpensesDkk: round2(deductibleExpensesDkk),
    nonDeductibleExpensesDkk: round2(nonDeductibleExpensesDkk),
    taxReserveTaggedDkk: round2(taxReserveTaggedDkk),
    vatSettlementTaggedDkk: round2(vatSettlementTaggedDkk),
    vatCoveragePct,
    estimatedTaxProvisionDkk,
    safeOwnerDrawDkk,
    grossRunwayMonths,
    netRunwayMonths,
    monthlyBudgetLimitDkk,
    budgetUtilizationPct,
    overdueReceivablesDkk: round2(overdueReceivablesDkk),
    pendingReceivablesDkk: round2(pendingReceivablesDkk),
    categoryActuals,
  };
}
