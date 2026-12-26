import {
  AnnualBudgetLineItem,
  AnnualBudgetPlan,
  LoanAmortizationType,
  PaymentTiming,
  RecurringSubscription,
  SavingsGoal,
  StartupBudgetData,
  StartupCostCategory,
  Transaction,
  WorkspaceDataset,
} from '../types/budget';
import {
  computeStartupLoanComparison,
  computeStartupLoanSchedule,
  computeVatBreakdown,
  getStartupLiquidityReserveDkk,
  getTransactionBreakdown,
  isTransactionCoveredByAnnualPlan,
  isVatAndTaxEnabled,
  resolveStartupBankLoanDkk,
  resolveStartupCreditLineDkk,
  resolveStartupGrantsOrInvestorDkk,
  resolveStartupLoanOriginationFeeDkk,
  round2,
  StartupLoanComparison,
} from './calculations';

export type AnnualDisplayBasis = 'net' | 'gross';

export type MonthBalanceStatus = 'balanced' | 'below_target' | 'deficit';

export type AnnualBalanceStatus = 'balanced' | 'surplus' | 'below_target' | 'deficit';

export type LiquidityWarningReason = 'none' | 'early_dip' | 'ultimo_termin' | 'both';

const TERMIN_MONTH_INDICES = new Set([2, 5, 8, 11]); // Mar, Jun, Sep, Dec

export function resolveItemPaymentTiming(item: AnnualBudgetLineItem): PaymentTiming {
  if (
    item.paymentTiming === 'first_banking_day' ||
    item.paymentTiming === 'mid_month' ||
    item.paymentTiming === 'last_banking_day'
  ) {
    return item.paymentTiming;
  }
  const lower = `${item.title} ${item.notes}`.toLowerCase();
  if (
    lower.includes('termin') ||
    lower.includes('realkredit') ||
    lower.includes('løn') ||
    lower.includes('salary') ||
    lower.includes('payroll') ||
    lower.includes('ultimo')
  ) {
    return 'last_banking_day';
  }
  return item.type === 'income' ? 'last_banking_day' : 'first_banking_day';
}

export interface MonthlyBalanceRow {
  monthIndex: number; // 0..11
  incomeDkk: number;
  budgetExpenseDkk: number;
  transferDkk: number;
  saldoMaanedDkk: number;
  saldoOverfoertDkk: number;
  saldoIAltDkk: number;
  /** Balance after 1st banking day items + transfer */
  firstDayBalanceDkk: number;
  /** Balance after 15th of month items */
  midMonthBalanceDkk: number;
  /** Lowest intra-month trough across 1. bankdag, 15., and Ultimo */
  intraMonthMinBalanceDkk: number;
  /** Which payment timing stage produced the intra-month trough */
  intraMonthMinStage: PaymentTiming;
  /** Expenses hitting on 1st banking day */
  firstDayExpenseDkk: number;
  /** Expenses hitting on last banking day / Ultimo */
  lastDayExpenseDkk: number;
  /** Intra-month liquidity warning flag for this month */
  intraMonthWarning: LiquidityWarningReason;
  outputVatDkk: number;
  inputVatDkk: number;
  netVatDkk: number;
  status: MonthBalanceStatus;
  /** Dedicated Budgetkonto opening balance entering this month (Startsaldo in Jan) */
  budgetAccountOpeningDkk: number;
  /** Dedicated Budgetkonto monthly net (transferDkk - budgetExpenseDkk) */
  budgetAccountNetDkk: number;
  /** Dedicated Budgetkonto balance after 1st banking day transfer & 1st-day expenses */
  budgetAccountFirstDayDkk: number;
  /** Dedicated Budgetkonto balance after 15th of month expenses */
  budgetAccountMidMonthDkk: number;
  /** Dedicated Budgetkonto month-end balance (Ultimo) */
  budgetAccountEndDkk: number;
  /** Lowest intra-month balance on the dedicated Budgetkonto */
  budgetAccountMinDkk: number;
  /** Payment timing stage that produced the Budgetkonto intra-month trough */
  budgetAccountMinStage: PaymentTiming;
  /** Actual remaining disposable money on Lønkonto (incomeDkk - transferDkk) */
  disposableSalaryDkk: number;
  /** Projected remaining disposable money on Lønkonto if fixedBudgetTransferDkk is applied */
  projectedDisposableSalaryDkk: number;
}

export interface AnnualBudgetSummary {
  months: MonthlyBalanceRow[];
  totalIncomeDkk: number;
  totalBudgetExpenseDkk: number;
  totalTransferDkk: number;
  totalSaldoMaanedDkk: number;
  openingBalanceDkk: number;
  /** Agreed optional overdraft/credit limit ("Kreditramme / budgetkredit", >= 0) */
  creditLimitDkk: number;
  /** Available liquidity buffer = openingBalanceDkk + creditLimitDkk ("Disponibel buffer") */
  availableBufferDkk: number;
  yearEndBalanceDkk: number;
  totalOutputVatDkk: number;
  totalInputVatDkk: number;
  totalNetVatDkk: number;
  /** Lowest end-of-month balance across the year */
  minBalanceDkk: number;
  lowestMonthIndex: number;
  /** Lowest intra-month trough balance ("Laveste saldo i måneden") across all 12 months */
  intraMonthMinBalanceDkk: number;
  intraMonthLowestMonthIndex: number;
  intraMonthLowestStage: PaymentTiming;
  /** True when early-month expenses hit before income/transfer OR Ultimo termin causes a trough warning */
  hasLiquidityWarning: boolean;
  liquidityWarningReason: LiquidityWarningReason;
  earlyDipMonthsCount: number;
  ultimoTerminWarningMonths: number[];
  deficitMonthsCount: number;
  belowTargetMonthsCount: number;
  annualStatus: AnnualBalanceStatus;
  /**
   * Suggested uniform monthly transfer ("Foreslået månedlig overførsel")
   * so that every month's intra-month trough stays >= targetReserveDkk (and never dips below zero).
   */
  suggestedMonthlyTransferDkk: number;
  /**
   * Pure expense-coverage monthly transfer (for Danish budgetkonto reference
   * when expenses are funded solely via monthly transfers).
   */
  expenseCoverageMonthlyTransferDkk: number;
  currentAvgMonthlyTransferDkk: number;
  /** True when clicking "Anvend forslag" will change monthlyTransfersDkk */
  suggestionDiffersFromCurrent: boolean;
  /** Highest total monthly expense across the 12 months (for optional buffer suggestion) */
  peakMonthlyExpenseDkk: number;
  /** Suggested target buffer based on peak monthly expense (rounded up to nearest 500 kr., 0 when no expenses) */
  suggestedBufferDkk: number;
  /** Minimum Startsaldo (Primo) so Jan-Dec cumulative & intra-month balance stays >= 0 kr. (with 0 monthly transfers) */
  suggestedOpeningBalanceForZeroDkk: number;
  /** Minimum Startsaldo (Primo) so Jan-Dec cumulative & intra-month balance stays >= targetReserveDkk (with 0 monthly transfers) */
  suggestedOpeningBalanceForReserveDkk: number;
  /** Additional one-time deposit needed on top of current Startsaldo (Primo) to reach suggestedOpeningBalanceForZeroDkk */
  additionalOpeningForZeroDkk: number;
  /** Additional one-time deposit needed on top of current Startsaldo (Primo) to reach suggestedOpeningBalanceForReserveDkk */
  additionalOpeningForReserveDkk: number;
  /** Deepest intra-month cash trough across Jan-Dec when starting from 0 kr. and 0 transfers */
  zeroStartWorstBalanceDkk: number;
  /** Month index (0..11) of the deepest cash dip when starting from 0 kr. and 0 transfers */
  zeroStartWorstMonthIndex: number;
  /** Intra-month timing stage of the deepest cash dip when starting from 0 kr. and 0 transfers */
  zeroStartWorstStage: PaymentTiming;
  /** Dec year-end cumulative balance when starting from 0 kr. and 0 transfers */
  zeroStartYearEndBalanceDkk: number;
  /** Suggested uniform monthly transfer from current Startsaldo so Jan-Dec stays >= 0 kr. */
  suggestedTransferForZeroDkk: number;
  /** Pure Scenario B: uniform monthly transfer from 0 kr. Startsaldo so Jan-Dec stays >= 0 kr. */
  zeroOpeningTransferForZeroDkk: number;
  /** Pure Scenario B: uniform monthly transfer from 0 kr. Startsaldo so Jan-Dec stays >= targetReserveDkk */
  zeroOpeningTransferForReserveDkk: number;
  /** Average monthly income across 12 months (totalIncomeDkk / 12) */
  avgMonthlyIncomeDkk: number;
  /** Average monthly budget expenses across 12 months (totalBudgetExpenseDkk / 12) */
  avgMonthlyExpenseDkk: number;
  /** Month index (0..11) with the highest single-month expense */
  peakExpenseMonthIndex: number;
  /** Month indices (0..11) whose expenses exceed 105% of the 12-month average (e.g. Mar, Jun, Sep, Dec) */
  peakExpenseMonthIndices: number[];
  /** Exact fixed monthly transfer from Lønkonto to Budgetkonto so Budgetkonto stays >= 0 kr. across Jan-Dec */
  fixedBudgetTransferForZeroDkk: number;
  /** Exact fixed monthly transfer from Lønkonto to Budgetkonto so Budgetkonto stays >= targetReserveDkk across Jan-Dec */
  fixedBudgetTransferForReserveDkk: number;
  /** Primary recommended fixed monthly transfer to Budgetkonto (respects targetReserveDkk if > 0, else >= 0 kr.) */
  fixedBudgetTransferDkk: number;
  /** Month index (0..11) that drove the required fixedBudgetTransferDkk peak requirement */
  fixedBudgetTransferPeakMonthIndex: number;
  /** True when monthlyTransfersDkk across Jan-Dec already matches fixedBudgetTransferDkk */
  fixedBudgetTransferApplied: boolean;
  /** True when user has non-zero transfers entered in monthlyTransfersDkk */
  hasActiveBudgetTransfer: boolean;
  /** Lowest intra-month Budgetkonto balance across Jan-Dec with current monthlyTransfersDkk */
  budgetAccountMinBalanceDkk: number;
  /** Month index (0..11) of lowest Budgetkonto intra-month balance */
  budgetAccountLowestMonthIndex: number;
  /** Payment timing stage of lowest Budgetkonto intra-month balance */
  budgetAccountLowestStage: PaymentTiming;
  /** Lowest end-of-month Budgetkonto balance across Jan-Dec with current monthlyTransfersDkk */
  budgetAccountMinEndBalanceDkk: number;
  /** Month index (0..11) of lowest end-of-month Budgetkonto balance */
  budgetAccountLowestEndMonthIndex: number;
  /** Budgetkonto Dec year-end balance with current monthlyTransfersDkk */
  budgetAccountYearEndDkk: number;
  /** Number of months where Budgetkonto dips below 0 kr. with current monthlyTransfersDkk */
  budgetAccountDeficitMonthsCount: number;
  /** Number of months where Budgetkonto dips below targetReserveDkk (but >= 0 kr.) */
  budgetAccountBelowTargetMonthsCount: number;
  /** True when current monthlyTransfersDkk + openingBalanceDkk covers all 12 months >= 0 kr. */
  budgetAccountIsCovered: boolean;
  /** Projected Budgetkonto Dec year-end balance if fixedBudgetTransferDkk is applied every month */
  projectedBudgetAccountYearEndDkk: number;
  /** Actual monthly average remaining on Lønkonto (avgMonthlyIncomeDkk - currentAvgMonthlyTransferDkk) */
  actualDisposableSalaryMonthlyAvgDkk: number;
  /** Actual annual remaining on Lønkonto (totalIncomeDkk - totalTransferDkk) */
  actualDisposableSalaryAnnualDkk: number;
  /** Projected monthly average remaining on Lønkonto after fixedBudgetTransferDkk */
  projectedDisposableSalaryMonthlyAvgDkk: number;
  /** Projected annual remaining on Lønkonto after fixedBudgetTransferDkk */
  projectedDisposableSalaryAnnualDkk: number;
  /** Display-ready monthly remaining on Lønkonto: actual if active transfer is set, else projected after fixedBudgetTransferDkk */
  disposableSalaryMonthlyAvgDkk: number;
}

export function getLineItemMonthlyValues(
  item: AnnualBudgetLineItem,
  basis: AnnualDisplayBasis
): {
  values: number[];
  vatValues: number[];
  annualTotal: number;
  annualVatTotal: number;
} {
  const values: number[] = [];
  const vatValues: number[] = [];
  let annualTotal = 0;
  let annualVatTotal = 0;

  for (let m = 0; m < 12; m++) {
    const raw = item.monthlyAmountsDkk[m] ?? 0;
    const breakdown = computeVatBreakdown(raw, item.amountInputMode, item.vatRateCode);
    const val = basis === 'gross' ? breakdown.grossDkk : breakdown.netDkk;
    values.push(val);
    vatValues.push(breakdown.vatDkk);
    annualTotal += val;
    annualVatTotal += breakdown.vatDkk;
  }

  return {
    values,
    vatValues,
    annualTotal: round2(annualTotal),
    annualVatTotal: round2(annualVatTotal),
  };
}

export function computeAnnualBudgetSummary(
  plan: AnnualBudgetPlan,
  basis: AnnualDisplayBasis = 'net'
): AnnualBudgetSummary {
  const incFirst = new Array<number>(12).fill(0);
  const incMid = new Array<number>(12).fill(0);
  const incLast = new Array<number>(12).fill(0);

  const expFirst = new Array<number>(12).fill(0);
  const expMid = new Array<number>(12).fill(0);
  const expLast = new Array<number>(12).fill(0);

  const outputVatByMonth = new Array<number>(12).fill(0);
  const inputVatByMonth = new Array<number>(12).fill(0);

  for (const item of plan.items) {
    const { values, vatValues } = getLineItemMonthlyValues(item, basis);
    const timing = resolveItemPaymentTiming(item);

    for (let m = 0; m < 12; m++) {
      if (item.type === 'income') {
        if (timing === 'first_banking_day') incFirst[m] += values[m];
        else if (timing === 'mid_month') incMid[m] += values[m];
        else incLast[m] += values[m];
        outputVatByMonth[m] += vatValues[m];
      } else {
        if (timing === 'first_banking_day') expFirst[m] += values[m];
        else if (timing === 'mid_month') expMid[m] += values[m];
        else expLast[m] += values[m];
        inputVatByMonth[m] += vatValues[m];
      }
    }
  }

  const opening = round2(plan.openingBalanceDkk || 0);
  const creditLimit = Math.max(0, round2(plan.creditLimitDkk || 0));
  const creditFloor = round2(-creditLimit);
  const availableBufferDkk = round2(opening + creditLimit);
  const targetReserve = Math.max(0, round2(plan.targetReserveDkk || 0));

  const months: MonthlyBalanceRow[] = [];
  let runningBalance = opening;
  let minBalanceDkk = Infinity;
  let lowestMonthIndex = 0;

  let intraMonthMinBalanceDkk = Infinity;
  let intraMonthLowestMonthIndex = 0;
  let intraMonthLowestStage: PaymentTiming = 'first_banking_day';

  let deficitMonthsCount = 0;
  let belowTargetMonthsCount = 0;
  let earlyDipMonthsCount = 0;
  const ultimoTerminWarningMonths: number[] = [];

  // Base cumulative balance WITHOUT any monthly transfer, tracking all 3 intra-month stages
  let baseRunningEnd = opening;
  let requiredTransferForSpikes = 0;
  let requiredTransferForZeroFloor = 0;
  let pureExpenseRunning = opening;
  let requiredExpenseCoverageTransfer = 0;

  // Zero-start simulation (Startsaldo = 0, Transfers = 0) for Start Balance Simulator & Scenario A vs B
  let zeroStartRunning = 0;
  let zeroStartWorstBalanceDkk = Infinity;
  let zeroStartWorstMonthIndex = 0;
  let zeroStartWorstStage: PaymentTiming = 'first_banking_day';
  let zeroOpeningReqTransferForZero = 0;
  let zeroOpeningReqTransferForReserve = 0;

  // Dedicated Budgetkonto (2-account model: Startsaldo + Fast overførsel - Budgetudgifter)
  let budgetAccountRunning = opening;
  let budgetAccountMinBalanceDkk = Infinity;
  let budgetAccountLowestMonthIndex = 0;
  let budgetAccountLowestStage: PaymentTiming = 'last_banking_day';
  let budgetAccountMinEndBalanceDkk = Infinity;
  let budgetAccountLowestEndMonthIndex = 0;
  let budgetAccountDeficitMonthsCount = 0;
  let budgetAccountBelowTargetMonthsCount = 0;

  let cumExpRunning = 0;
  let rawFixedTransferForZero = 0;
  let rawFixedTransferForReserve = 0;
  let fixedBudgetTransferPeakMonthIndex = 0;

  let totalIncomeDkk = 0;
  let totalBudgetExpenseDkk = 0;
  let totalTransferDkk = 0;
  let totalSaldoMaanedDkk = 0;
  let totalOutputVatDkk = 0;
  let totalInputVatDkk = 0;
  let peakMonthlyExpenseDkk = 0;
  let peakExpenseMonthIndex = 0;

  for (let m = 0; m < 12; m++) {
    const iFirst = round2(incFirst[m]);
    const iMid = round2(incMid[m]);
    const iLast = round2(incLast[m]);
    const eFirst = round2(expFirst[m]);
    const eMid = round2(expMid[m]);
    const eLast = round2(expLast[m]);

    const inc = round2(iFirst + iMid + iLast);
    const exp = round2(eFirst + eMid + eLast);
    if (exp > peakMonthlyExpenseDkk) {
      peakMonthlyExpenseDkk = exp;
      peakExpenseMonthIndex = m;
    }
    const transfer = round2(plan.monthlyTransfersDkk[m] ?? 0);
    const outVat = round2(outputVatByMonth[m]);
    const inVat = round2(inputVatByMonth[m]);

    const saldoOverfoertDkk = round2(runningBalance);
    const saldoMaanedDkk = round2(inc + transfer - exp);
    const saldoIAltDkk = round2(saldoOverfoertDkk + saldoMaanedDkk);
    runningBalance = saldoIAltDkk;

    // Exact intra-month balance path:
    // Stage 1 (1. bankdag): opening + transfer + 1st-day income - 1st-day expenses
    const firstDayBalanceDkk = round2(saldoOverfoertDkk + transfer + iFirst - eFirst);
    // Stage 2 (15. i måneden): stage 1 + mid-month income - mid-month expenses
    const midMonthBalanceDkk = round2(firstDayBalanceDkk + iMid - eMid);
    // Stage 3 (Sidste bankdag / Ultimo): stage 2 + ultimo income - ultimo expenses (= saldoIAltDkk)
    const ultimoBalanceDkk = saldoIAltDkk;

    let monthTrough = firstDayBalanceDkk;
    let monthTroughStage: PaymentTiming = 'first_banking_day';
    if (midMonthBalanceDkk < monthTrough) {
      monthTrough = midMonthBalanceDkk;
      monthTroughStage = 'mid_month';
    }
    if (ultimoBalanceDkk < monthTrough) {
      monthTrough = ultimoBalanceDkk;
      monthTroughStage = 'last_banking_day';
    }

    // Detect specific Danish intra-month liquidity hazards:
    // 1. Heavy 1st banking day expenses hit before mid/ultimo income arrives (dipping below -creditLimit or targetReserve while EOM recovers)
    const isEarlyDip =
      eFirst > 0 &&
      (firstDayBalanceDkk < creditFloor - 0.005 ||
        (targetReserve > 0 &&
          firstDayBalanceDkk < targetReserve - 0.005 &&
          firstDayBalanceDkk < saldoIAltDkk - 100));

    // 2. Quarterly Danish Termin (Mar/Jun/Sep/Dec, e.g. 30/12) hits on Sidste bankdag without sufficient buffer
    const isTerminMonth = TERMIN_MONTH_INDICES.has(m);
    const isUltimoTerminHazard =
      isTerminMonth &&
      eLast > 0 &&
      (ultimoBalanceDkk < creditFloor - 0.005 ||
        (targetReserve > 0 && ultimoBalanceDkk < targetReserve - 0.005) ||
        round2(midMonthBalanceDkk - eLast) < creditFloor - 0.005);

    let intraMonthWarning: LiquidityWarningReason = 'none';
    if (isEarlyDip && isUltimoTerminHazard) {
      intraMonthWarning = 'both';
    } else if (isEarlyDip) {
      intraMonthWarning = 'early_dip';
    } else if (isUltimoTerminHazard) {
      intraMonthWarning = 'ultimo_termin';
    }

    if (isEarlyDip) earlyDipMonthsCount += 1;
    if (isUltimoTerminHazard) ultimoTerminWarningMonths.push(m);

    let status: MonthBalanceStatus = 'balanced';
    if (monthTrough < creditFloor - 0.005 || saldoIAltDkk < creditFloor - 0.005) {
      status = 'deficit';
      deficitMonthsCount += 1;
    } else if (
      targetReserve > 0 &&
      (monthTrough < targetReserve - 0.005 || saldoIAltDkk < targetReserve - 0.005)
    ) {
      status = 'below_target';
      belowTargetMonthsCount += 1;
    }

    if (saldoIAltDkk < minBalanceDkk) {
      minBalanceDkk = saldoIAltDkk;
      lowestMonthIndex = m;
    }

    if (monthTrough < intraMonthMinBalanceDkk) {
      intraMonthMinBalanceDkk = monthTrough;
      intraMonthLowestMonthIndex = m;
      intraMonthLowestStage = monthTroughStage;
    }

    // Base path WITHOUT transfers across ALL 3 intra-month checkpoints:
    // Ensures (m + 1) * T covers the worst intra-month trough so account never dips below targetReserve (or 0)
    const baseFirst = round2(baseRunningEnd + iFirst - eFirst);
    const baseMid = round2(baseFirst + iMid - eMid);
    const baseUltimo = round2(baseMid + iLast - eLast);
    const baseWorstInMonth = Math.min(baseFirst, baseMid, baseUltimo);

    const neededByMonthM = (targetReserve - baseWorstInMonth) / (m + 1);
    if (neededByMonthM > requiredTransferForSpikes) {
      requiredTransferForSpikes = neededByMonthM;
    }
    const neededForZeroByMonthM = (0 - baseWorstInMonth) / (m + 1);
    if (neededForZeroByMonthM > requiredTransferForZeroFloor) {
      requiredTransferForZeroFloor = neededForZeroByMonthM;
    }
    baseRunningEnd = baseUltimo;

    // Zero-start path (Startsaldo = 0, Transfers = 0) across all 3 intra-month checkpoints
    const zFirst = round2(zeroStartRunning + iFirst - eFirst);
    const zMid = round2(zFirst + iMid - eMid);
    const zUltimo = round2(zMid + iLast - eLast);
    let zMonthWorst = zFirst;
    let zMonthWorstStage: PaymentTiming = 'first_banking_day';
    if (zMid < zMonthWorst) {
      zMonthWorst = zMid;
      zMonthWorstStage = 'mid_month';
    }
    if (zUltimo < zMonthWorst) {
      zMonthWorst = zUltimo;
      zMonthWorstStage = 'last_banking_day';
    }
    if (zMonthWorst < zeroStartWorstBalanceDkk) {
      zeroStartWorstBalanceDkk = zMonthWorst;
      zeroStartWorstMonthIndex = m;
      zeroStartWorstStage = zMonthWorstStage;
    }
    const zTransferForZeroM = (0 - zMonthWorst) / (m + 1);
    if (zTransferForZeroM > zeroOpeningReqTransferForZero) {
      zeroOpeningReqTransferForZero = zTransferForZeroM;
    }
    const zTransferForReserveM = (targetReserve - zMonthWorst) / (m + 1);
    if (zTransferForReserveM > zeroOpeningReqTransferForReserve) {
      zeroOpeningReqTransferForReserve = zTransferForReserveM;
    }
    zeroStartRunning = zUltimo;

    // Dedicated Budgetkonto path (Startsaldo + Fast overførsel - Budgetudgifter)
    const budgetAccountOpeningDkk = round2(budgetAccountRunning);
    const budgetAccountNetDkk = round2(transfer - exp);
    const budgetAccountFirstDayDkk = round2(budgetAccountOpeningDkk + transfer - eFirst);
    const budgetAccountMidMonthDkk = round2(budgetAccountFirstDayDkk - eMid);
    const budgetAccountEndDkk = round2(budgetAccountOpeningDkk + budgetAccountNetDkk);
    budgetAccountRunning = budgetAccountEndDkk;

    let budgetAccountMinDkk = budgetAccountFirstDayDkk;
    let budgetAccountMinStage: PaymentTiming = 'first_banking_day';
    if (budgetAccountMidMonthDkk < budgetAccountMinDkk) {
      budgetAccountMinDkk = budgetAccountMidMonthDkk;
      budgetAccountMinStage = 'mid_month';
    }
    if (budgetAccountEndDkk < budgetAccountMinDkk) {
      budgetAccountMinDkk = budgetAccountEndDkk;
      budgetAccountMinStage = 'last_banking_day';
    }

    if (
      budgetAccountMinDkk < creditFloor - 0.005 ||
      budgetAccountEndDkk < creditFloor - 0.005
    ) {
      budgetAccountDeficitMonthsCount += 1;
    } else if (
      targetReserve > 0 &&
      (budgetAccountMinDkk < targetReserve - 0.005 ||
        budgetAccountEndDkk < targetReserve - 0.005)
    ) {
      budgetAccountBelowTargetMonthsCount += 1;
    }

    if (budgetAccountMinDkk < budgetAccountMinBalanceDkk) {
      budgetAccountMinBalanceDkk = budgetAccountMinDkk;
      budgetAccountLowestMonthIndex = m;
      budgetAccountLowestStage = budgetAccountMinStage;
    }
    if (budgetAccountEndDkk < budgetAccountMinEndBalanceDkk) {
      budgetAccountMinEndBalanceDkk = budgetAccountEndDkk;
      budgetAccountLowestEndMonthIndex = m;
    }

    cumExpRunning = round2(cumExpRunning + exp);
    const reqFixedZeroM = (cumExpRunning - opening) / (m + 1);
    if (reqFixedZeroM > rawFixedTransferForZero) {
      rawFixedTransferForZero = reqFixedZeroM;
    }
    const reqFixedReserveM = (cumExpRunning + targetReserve - opening) / (m + 1);
    if (reqFixedReserveM > rawFixedTransferForReserve) {
      rawFixedTransferForReserve = reqFixedReserveM;
      fixedBudgetTransferPeakMonthIndex = m;
    }

    // Pure expense-coverage path (for Danish budgetkonto transfer reference)
    pureExpenseRunning = round2(pureExpenseRunning - exp);
    const neededForExpensesM = (targetReserve - pureExpenseRunning) / (m + 1);
    if (neededForExpensesM > requiredExpenseCoverageTransfer) {
      requiredExpenseCoverageTransfer = neededForExpensesM;
    }

    totalIncomeDkk += inc;
    totalBudgetExpenseDkk += exp;
    totalTransferDkk += transfer;
    totalSaldoMaanedDkk += saldoMaanedDkk;
    totalOutputVatDkk += outVat;
    totalInputVatDkk += inVat;

    months.push({
      monthIndex: m,
      incomeDkk: inc,
      budgetExpenseDkk: exp,
      transferDkk: transfer,
      saldoMaanedDkk,
      saldoOverfoertDkk,
      saldoIAltDkk,
      firstDayBalanceDkk,
      midMonthBalanceDkk,
      intraMonthMinBalanceDkk: monthTrough,
      intraMonthMinStage: monthTroughStage,
      firstDayExpenseDkk: eFirst,
      lastDayExpenseDkk: eLast,
      intraMonthWarning,
      outputVatDkk: outVat,
      inputVatDkk: inVat,
      netVatDkk: round2(outVat - inVat),
      status,
      budgetAccountOpeningDkk,
      budgetAccountNetDkk,
      budgetAccountFirstDayDkk,
      budgetAccountMidMonthDkk,
      budgetAccountEndDkk,
      budgetAccountMinDkk,
      budgetAccountMinStage,
      disposableSalaryDkk: round2(inc - transfer),
      projectedDisposableSalaryDkk: 0, // populated below once fixedBudgetTransferDkk is finalized
    });
  }

  totalIncomeDkk = round2(totalIncomeDkk);
  totalBudgetExpenseDkk = round2(totalBudgetExpenseDkk);
  totalTransferDkk = round2(totalTransferDkk);
  totalSaldoMaanedDkk = round2(totalSaldoMaanedDkk);
  totalOutputVatDkk = round2(totalOutputVatDkk);
  totalInputVatDkk = round2(totalInputVatDkk);

  const yearEndBalanceDkk = months[11]?.saldoIAltDkk ?? opening;

  // Steady-state annual balance requirement so year-end doesn't erode below opening
  const steadyStateTransfer = Math.max(0, (totalBudgetExpenseDkk - totalIncomeDkk) / 12);
  const rawSuggested = Math.max(0, requiredTransferForSpikes, steadyStateTransfer);
  // Round up to nearest whole krone so applying the suggestion always guarantees intra-month balance >= targetReserve & >= 0
  const suggestedMonthlyTransferDkk = rawSuggested > 0 ? Math.ceil(rawSuggested) : 0;

  const steadyExpenseCoverage = totalBudgetExpenseDkk / 12;
  const expenseCoverageMonthlyTransferDkk = Math.ceil(
    Math.max(0, steadyExpenseCoverage, requiredExpenseCoverageTransfer)
  );

  const currentAvgMonthlyTransferDkk = round2(totalTransferDkk / 12);

  let annualStatus: AnnualBalanceStatus = 'balanced';
  if (deficitMonthsCount > 0) {
    annualStatus = 'deficit';
  } else if (belowTargetMonthsCount > 0) {
    annualStatus = 'below_target';
  } else if (yearEndBalanceDkk > targetReserve + 100) {
    annualStatus = 'surplus';
  }

  const suggestionDiffersFromCurrent = plan.monthlyTransfersDkk.some(
    (v) => Math.abs((v ?? 0) - suggestedMonthlyTransferDkk) > 0.5
  );

  let liquidityWarningReason: LiquidityWarningReason = 'none';
  if (earlyDipMonthsCount > 0 && ultimoTerminWarningMonths.length > 0) {
    liquidityWarningReason = 'both';
  } else if (earlyDipMonthsCount > 0) {
    liquidityWarningReason = 'early_dip';
  } else if (ultimoTerminWarningMonths.length > 0) {
    liquidityWarningReason = 'ultimo_termin';
  }

  peakMonthlyExpenseDkk = round2(peakMonthlyExpenseDkk);
  const suggestedBufferDkk =
    peakMonthlyExpenseDkk > 0 ? Math.ceil(peakMonthlyExpenseDkk / 500) * 500 : 0;

  const resolvedZeroStartWorst =
    zeroStartWorstBalanceDkk === Infinity ? 0 : round2(zeroStartWorstBalanceDkk);
  const zeroStartYearEndBalanceDkk = round2(zeroStartRunning);

  // Start Balance Simulator recommendations (with 0 monthly transfers)
  const suggestedOpeningBalanceForZeroDkk =
    resolvedZeroStartWorst < 0 ? Math.ceil(-resolvedZeroStartWorst) : 0;
  const suggestedOpeningBalanceForReserveDkk =
    resolvedZeroStartWorst < targetReserve
      ? Math.ceil(targetReserve - resolvedZeroStartWorst)
      : 0;

  // Additional deposit needed on top of current signed opening balance (- deficit or + surplus)
  const additionalOpeningForZeroDkk = Math.max(
    0,
    Math.ceil(suggestedOpeningBalanceForZeroDkk - opening)
  );
  const additionalOpeningForReserveDkk = Math.max(
    0,
    Math.ceil(suggestedOpeningBalanceForReserveDkk - opening)
  );

  const rawTransferForZero = Math.max(0, requiredTransferForZeroFloor, steadyStateTransfer);
  const suggestedTransferForZeroDkk =
    rawTransferForZero > 0 ? Math.ceil(rawTransferForZero) : 0;

  const rawZeroOpeningTransferForZero = Math.max(
    0,
    zeroOpeningReqTransferForZero,
    steadyStateTransfer
  );
  const zeroOpeningTransferForZeroDkk =
    rawZeroOpeningTransferForZero > 0 ? Math.ceil(rawZeroOpeningTransferForZero) : 0;

  const rawZeroOpeningTransferForReserve = Math.max(
    0,
    zeroOpeningReqTransferForReserve,
    steadyStateTransfer
  );
  const zeroOpeningTransferForReserveDkk =
    rawZeroOpeningTransferForReserve > 0
      ? Math.ceil(rawZeroOpeningTransferForReserve)
      : 0;

  const avgMonthlyIncomeDkk = round2(totalIncomeDkk / 12);
  const avgMonthlyExpenseDkk = round2(totalBudgetExpenseDkk / 12);

  const peakExpenseMonthIndices =
    avgMonthlyExpenseDkk > 0
      ? months
          .filter((mRow) => mRow.budgetExpenseDkk > avgMonthlyExpenseDkk * 1.05)
          .map((mRow) => mRow.monthIndex)
      : [];

  const fixedBudgetTransferForZeroDkk =
    rawFixedTransferForZero > 0 ? Math.ceil(rawFixedTransferForZero) : 0;
  const fixedBudgetTransferForReserveDkk =
    rawFixedTransferForReserve > 0 ? Math.ceil(rawFixedTransferForReserve) : 0;
  const fixedBudgetTransferDkk =
    targetReserve > 0
      ? fixedBudgetTransferForReserveDkk
      : fixedBudgetTransferForZeroDkk;

  for (const mRow of months) {
    mRow.projectedDisposableSalaryDkk = round2(
      mRow.incomeDkk - fixedBudgetTransferDkk
    );
  }

  const hasActiveBudgetTransfer = totalTransferDkk > 0.5;
  const fixedBudgetTransferApplied = plan.monthlyTransfersDkk.every(
    (v) => Math.abs((v ?? 0) - fixedBudgetTransferDkk) <= 0.5
  );

  const resolvedBudgetAccountMin =
    budgetAccountMinBalanceDkk === Infinity ? opening : budgetAccountMinBalanceDkk;
  const resolvedBudgetAccountMinEnd =
    budgetAccountMinEndBalanceDkk === Infinity
      ? opening
      : budgetAccountMinEndBalanceDkk;
  const budgetAccountYearEndDkk = months[11]?.budgetAccountEndDkk ?? opening;
  const budgetAccountIsCovered = resolvedBudgetAccountMin >= creditFloor - 0.005;
  const projectedBudgetAccountYearEndDkk = round2(
    opening + fixedBudgetTransferDkk * 12 - totalBudgetExpenseDkk
  );

  const actualDisposableSalaryAnnualDkk = round2(totalIncomeDkk - totalTransferDkk);
  const actualDisposableSalaryMonthlyAvgDkk = round2(
    actualDisposableSalaryAnnualDkk / 12
  );
  const projectedDisposableSalaryAnnualDkk = round2(
    totalIncomeDkk - fixedBudgetTransferDkk * 12
  );
  const projectedDisposableSalaryMonthlyAvgDkk = round2(
    projectedDisposableSalaryAnnualDkk / 12
  );
  const disposableSalaryMonthlyAvgDkk = hasActiveBudgetTransfer
    ? actualDisposableSalaryMonthlyAvgDkk
    : projectedDisposableSalaryMonthlyAvgDkk;

  return {
    months,
    totalIncomeDkk,
    totalBudgetExpenseDkk,
    totalTransferDkk,
    totalSaldoMaanedDkk,
    openingBalanceDkk: opening,
    creditLimitDkk: creditLimit,
    availableBufferDkk,
    yearEndBalanceDkk,
    totalOutputVatDkk,
    totalInputVatDkk,
    totalNetVatDkk: round2(totalOutputVatDkk - totalInputVatDkk),
    minBalanceDkk: minBalanceDkk === Infinity ? opening : minBalanceDkk,
    lowestMonthIndex,
    intraMonthMinBalanceDkk:
      intraMonthMinBalanceDkk === Infinity ? opening : intraMonthMinBalanceDkk,
    intraMonthLowestMonthIndex,
    intraMonthLowestStage,
    hasLiquidityWarning: liquidityWarningReason !== 'none',
    liquidityWarningReason,
    earlyDipMonthsCount,
    ultimoTerminWarningMonths,
    deficitMonthsCount,
    belowTargetMonthsCount,
    annualStatus,
    suggestedMonthlyTransferDkk,
    expenseCoverageMonthlyTransferDkk,
    currentAvgMonthlyTransferDkk,
    suggestionDiffersFromCurrent,
    peakMonthlyExpenseDkk,
    suggestedBufferDkk,
    suggestedOpeningBalanceForZeroDkk,
    suggestedOpeningBalanceForReserveDkk,
    additionalOpeningForZeroDkk,
    additionalOpeningForReserveDkk,
    zeroStartWorstBalanceDkk: resolvedZeroStartWorst,
    zeroStartWorstMonthIndex,
    zeroStartWorstStage,
    zeroStartYearEndBalanceDkk,
    suggestedTransferForZeroDkk,
    zeroOpeningTransferForZeroDkk,
    zeroOpeningTransferForReserveDkk,
    avgMonthlyIncomeDkk,
    avgMonthlyExpenseDkk,
    peakExpenseMonthIndex,
    peakExpenseMonthIndices,
    fixedBudgetTransferForZeroDkk,
    fixedBudgetTransferForReserveDkk,
    fixedBudgetTransferDkk,
    fixedBudgetTransferPeakMonthIndex,
    fixedBudgetTransferApplied,
    hasActiveBudgetTransfer,
    budgetAccountMinBalanceDkk: resolvedBudgetAccountMin,
    budgetAccountLowestMonthIndex,
    budgetAccountLowestStage,
    budgetAccountMinEndBalanceDkk: resolvedBudgetAccountMinEnd,
    budgetAccountLowestEndMonthIndex,
    budgetAccountYearEndDkk,
    budgetAccountDeficitMonthsCount,
    budgetAccountBelowTargetMonthsCount,
    budgetAccountIsCovered,
    projectedBudgetAccountYearEndDkk,
    actualDisposableSalaryMonthlyAvgDkk,
    actualDisposableSalaryAnnualDkk,
    projectedDisposableSalaryMonthlyAvgDkk,
    projectedDisposableSalaryAnnualDkk,
    disposableSalaryMonthlyAvgDkk,
  };
}

export function getDefaultAnnualBasis(workspace: WorkspaceDataset): AnnualDisplayBasis {
  return isVatAndTaxEnabled(workspace) ? 'net' : 'gross';
}

function parseTransactionMonthAndTiming(tx: Transaction): {
  monthIndex: number;
  paymentTiming: PaymentTiming;
} {
  let monthIndex = new Date().getMonth();
  let dayOfMonth = 15;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(tx.date?.trim() ?? '');
  if (match) {
    const parsedMonth = parseInt(match[2], 10);
    const parsedDay = parseInt(match[3], 10);
    if (!Number.isNaN(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
      monthIndex = parsedMonth - 1;
    }
    if (!Number.isNaN(parsedDay) && parsedDay >= 1 && parsedDay <= 31) {
      dayOfMonth = parsedDay;
    }
  }

  if (
    tx.paymentTiming === 'first_banking_day' ||
    tx.paymentTiming === 'mid_month' ||
    tx.paymentTiming === 'last_banking_day'
  ) {
    return { monthIndex, paymentTiming: tx.paymentTiming };
  }

  if (dayOfMonth <= 5) {
    return { monthIndex, paymentTiming: 'first_banking_day' };
  }
  if (dayOfMonth >= 25) {
    return { monthIndex, paymentTiming: 'last_banking_day' };
  }
  return {
    monthIndex,
    paymentTiming: tx.type === 'income' ? 'last_banking_day' : 'mid_month',
  };
}

export interface SyncedSubscriptionMatrixItem {
  subscription: RecurringSubscription;
  lineItem: AnnualBudgetLineItem;
}

export interface SyncedTransactionMatrixItem {
  transaction: Transaction;
  monthIndex: number;
  lineItem: AnnualBudgetLineItem;
}

export interface SyncedSavingsGoalMatrixItem {
  goal: SavingsGoal;
  lineItem: AnnualBudgetLineItem;
}

export interface EffectiveAnnualPlanResult {
  effectivePlan: AnnualBudgetPlan;
  activeSubscriptionItems: SyncedSubscriptionMatrixItem[];
  activeSavingsGoalItems: SyncedSavingsGoalMatrixItem[];
  ledgerIncomeItems: SyncedTransactionMatrixItem[];
  ledgerExpenseItems: SyncedTransactionMatrixItem[];
  /** Synthesized read-only loan Afdrag & Renter rows from Etableringsbudget (source: 'establishment_loan') */
  establishmentLoanItems: AnnualBudgetLineItem[];
  /** Synthesized read-only initial liquidity reserve item from Etableringsbudget (source: 'establishment_reserve') */
  establishmentReserveItem: AnnualBudgetLineItem | null;
  /** Initial liquidity reserve amount contributing to Jan opening balance without double-counting */
  linkedEstablishmentReserveDkk: number;
  /** Linked credit line / kassekredit facility from Etableringsbudget */
  linkedCreditLineDkk: number;
}

/**
 * Single source of truth for the 12-Month Budget Matrix and Balance Advisor:
 * merges manual annualPlan items with every Active subscription, monthly savings goal
 * contribution, linked Establishment Budget loan repayments & liquidity reserve
 * (with zero double-counting), and non-duplicated dated income/expense entries.
 */
export function buildEffectiveAnnualPlan(
  workspace: WorkspaceDataset
): EffectiveAnnualPlanResult {
  const vatEnabled = isVatAndTaxEnabled(workspace);

  // Strip any legacy/stale persisted items tagged with establishment sources so linked items are never double-counted
  const manualAnnualItems = workspace.annualPlan.items.filter(
    (it) =>
      it.source !== 'establishment_loan' &&
      it.source !== 'establishment_reserve'
  );

  // 1. Active Subscriptions -> 12-month recurring expense items
  const activeSubscriptionItems: SyncedSubscriptionMatrixItem[] = [];
  for (const sub of workspace.subscriptions) {
    if (!sub.active || sub.monthlyCostDkk <= 0) continue;
    const monthly = round2(sub.monthlyCostDkk);
    const lineItem: AnnualBudgetLineItem = {
      id: `__sub__${sub.id}`,
      title: sub.name,
      category: sub.category || 'Abonnementer',
      type: 'expense',
      amountInputMode: vatEnabled ? 'net' : 'gross',
      vatRateCode: vatEnabled ? '25' : '0',
      taxTag: vatEnabled ? 'operating_expense' : 'private_non_deductible',
      frequency: 'monthly',
      paymentTiming: 'first_banking_day',
      notes: sub.billingCycle === 'Annual' ? 'Årlig aftale (fordelt / md.)' : 'Aktivt abonnement',
      monthlyAmountsDkk: new Array<number>(12).fill(monthly),
    };
    activeSubscriptionItems.push({ subscription: sub, lineItem });
  }

  // 2. Individual dated ledger entries (skip any rows already represented in annualPlan)
  const ledgerIncomeItems: SyncedTransactionMatrixItem[] = [];
  const ledgerExpenseItems: SyncedTransactionMatrixItem[] = [];

  for (const tx of workspace.transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    if (isTransactionCoveredByAnnualPlan(tx, manualAnnualItems)) continue;

    const breakdown = getTransactionBreakdown(tx);
    const entered =
      typeof tx.enteredAmountDkk === 'number' && !Number.isNaN(tx.enteredAmountDkk)
        ? tx.enteredAmountDkk
        : tx.amountDkk;
    if (entered <= 0 && breakdown.grossDkk <= 0) continue;

    const { monthIndex, paymentTiming } = parseTransactionMonthAndTiming(tx);
    const monthlyAmounts = new Array<number>(12).fill(0);
    monthlyAmounts[monthIndex] = round2(entered > 0 ? entered : breakdown.netDkk);

    const lineItem: AnnualBudgetLineItem = {
      id: `__tx__${tx.id}`,
      title: tx.description,
      category: tx.category,
      type: tx.type,
      amountInputMode: tx.amountInputMode ?? 'net',
      vatRateCode: tx.vatRateCode ?? (tx.vatApplicable ? '25' : '0'),
      taxTag:
        tx.taxTag ??
        (tx.type === 'income'
          ? vatEnabled
            ? 'taxable_revenue'
            : 'personal_income'
          : vatEnabled
          ? 'operating_expense'
          : 'private_non_deductible'),
      frequency: 'one_time',
      paymentTiming,
      notes: tx.date,
      monthlyAmountsDkk: monthlyAmounts,
    };

    const syncedEntry: SyncedTransactionMatrixItem = {
      transaction: tx,
      monthIndex,
      lineItem,
    };

    if (tx.type === 'income') {
      ledgerIncomeItems.push(syncedEntry);
    } else {
      ledgerExpenseItems.push(syncedEntry);
    }
  }

  // 3. Monthly Savings Goal contributions -> 12-month recurring savings items
  //    (skip if an annualPlan item with the same normalized title already exists)
  const existingAnnualTitles = new Set(
    manualAnnualItems.map((it) => it.title.trim().toLowerCase())
  );
  const activeSavingsGoalItems: SyncedSavingsGoalMatrixItem[] = [];
  for (const goal of workspace.savingsGoals) {
    if (!goal || goal.monthlyContributionDkk <= 0) continue;
    const normTitle = goal.name.trim().toLowerCase();
    if (normTitle && existingAnnualTitles.has(normTitle)) continue;
    const monthly = round2(goal.monthlyContributionDkk);
    const lineItem: AnnualBudgetLineItem = {
      id: `__goal__${goal.id}`,
      title: goal.name,
      category: 'Opsparing',
      type: 'expense',
      isSavings: true,
      amountInputMode: 'gross',
      vatRateCode: '0',
      taxTag: 'private_non_deductible',
      frequency: 'monthly',
      paymentTiming: 'first_banking_day',
      notes: goal.accountType || 'Opsparingsmål',
      monthlyAmountsDkk: new Array<number>(12).fill(monthly),
    };
    activeSavingsGoalItems.push({ goal, lineItem });
  }

  // 4. Linked Establishment Budget items for Business budgets (zero double-counting):
  //    - `source: 'establishment_loan'` -> read-only derived Afdrag (principal) and Renter (interest) rows
  //    - `source: 'establishment_reserve'` -> read-only initial Likviditetsreserve flowing into Jan opening cash
  const establishmentLoanItems: AnnualBudgetLineItem[] = [];
  let establishmentReserveItem: AnnualBudgetLineItem | null = null;
  let linkedEstablishmentReserveDkk = 0;
  let linkedCreditLineDkk = 0;

  if (workspace.domain === 'business' && workspace.startupBudget) {
    const loanSchedule = computeStartupLoanSchedule(workspace.startupBudget);
    linkedCreditLineDkk = resolveStartupCreditLineDkk(workspace.startupBudget);
    linkedEstablishmentReserveDkk = getStartupLiquidityReserveDkk(
      workspace.startupBudget
    );

    if (loanSchedule.principalDkk > 0 && loanSchedule.annualPaymentDkk > 0) {
      const loanTypeLabel =
        loanSchedule.loanType === 'serial' ? 'Serielån' : 'Annuitet';
      const termPart =
        loanSchedule.termMonths > 0
          ? `${loanSchedule.termMonths} md.`
          : 'Afdragsfrit';
      const gracePart =
        loanSchedule.graceMonths > 0
          ? ` · ${loanSchedule.graceMonths} md. afdragsfri`
          : '';
      const ratePart =
        loanSchedule.annualInterestRatePct > 0
          ? `${loanSchedule.annualInterestRatePct}% p.a.`
          : '0% rente';
      const sharedNotes = `${loanTypeLabel} · ${termPart}${gracePart} · ${ratePart}`;
      const frequency =
        loanSchedule.cadence === 'quarterly' ? 'custom_months' : 'monthly';

      if (loanSchedule.annualPrincipalDkk > 0) {
        establishmentLoanItems.push({
          id: '__est_loan_principal__',
          title: 'Erhvervslån · Afdrag',
          category: 'Finansiering & Lån',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'private_non_deductible',
          frequency,
          paymentTiming: 'last_banking_day',
          notes: sharedNotes,
          source: 'establishment_loan',
          readOnly: true,
          monthlyAmountsDkk: loanSchedule.monthlyPrincipalAmountsDkk,
        });
      }

      if (loanSchedule.annualInterestDkk > 0) {
        establishmentLoanItems.push({
          id: '__est_loan_interest__',
          title: 'Erhvervslån · Renter',
          category: 'Finansiering & Lån',
          type: 'expense',
          amountInputMode: 'gross',
          vatRateCode: '0',
          taxTag: 'operating_expense',
          frequency,
          paymentTiming: 'last_banking_day',
          notes: sharedNotes,
          source: 'establishment_loan',
          readOnly: true,
          monthlyAmountsDkk: loanSchedule.monthlyInterestAmountsDkk,
        });
      }
    }

    if (linkedEstablishmentReserveDkk > 0) {
      const reserveMonths = new Array<number>(12).fill(0);
      reserveMonths[0] = linkedEstablishmentReserveDkk;
      establishmentReserveItem = {
        id: '__est_reserve__',
        title: 'Likviditetsreserve (kassebeholdning)',
        category: 'Etablering & Likviditet',
        type: 'income',
        amountInputMode: 'gross',
        vatRateCode: '0',
        taxTag: 'personal_income',
        frequency: 'one_time',
        paymentTiming: 'first_banking_day',
        notes: 'Initial likviditetsreserve synkroniseret som Primo-likviditet',
        source: 'establishment_reserve',
        readOnly: true,
        monthlyAmountsDkk: reserveMonths,
      };
    }
  }

  const effectiveOpeningBalanceDkk = round2(
    (workspace.annualPlan.openingBalanceDkk || 0) + linkedEstablishmentReserveDkk
  );
  const effectiveCreditLimitDkk = Math.max(
    0,
    round2(workspace.annualPlan.creditLimitDkk || 0),
    linkedCreditLineDkk
  );

  const effectivePlan: AnnualBudgetPlan = {
    ...workspace.annualPlan,
    openingBalanceDkk: effectiveOpeningBalanceDkk,
    creditLimitDkk: effectiveCreditLimitDkk,
    items: [
      ...manualAnnualItems,
      ...establishmentLoanItems,
      ...activeSubscriptionItems.map((s) => s.lineItem),
      ...activeSavingsGoalItems.map((g) => g.lineItem),
      ...ledgerIncomeItems.map((t) => t.lineItem),
      ...ledgerExpenseItems.map((t) => t.lineItem),
    ],
  };

  return {
    effectivePlan,
    activeSubscriptionItems,
    activeSavingsGoalItems,
    ledgerIncomeItems,
    ledgerExpenseItems,
    establishmentLoanItems,
    establishmentReserveItem,
    linkedEstablishmentReserveDkk,
    linkedCreditLineDkk,
  };
}

export function computeWorkspaceAnnualSummary(
  workspace: WorkspaceDataset,
  basis?: AnnualDisplayBasis
): AnnualBudgetSummary {
  const effectiveBasis = basis ?? getDefaultAnnualBasis(workspace);
  const { effectivePlan } = buildEffectiveAnnualPlan(workspace);
  return computeAnnualBudgetSummary(effectivePlan, effectiveBasis);
}

export interface StartupBudgetSummary {
  startingCapitalDkk: number;
  grantsOrInvestorDkk: number;
  externalFinancingDkk: number;
  bankLoanDkk: number;
  creditLineDkk: number;
  totalAvailableCapitalDkk: number;
  totalNetCapexDkk: number;
  totalInputVatDkk: number;
  /** Total Debet / Anvendelse incl. 25% Danish VAT, linked loan origination fee & Likviditetsreserve */
  totalGrossRequiredDkk: number;
  /** Group 1: Anlægsaktiver & indretning */
  fixedAssetsNetDkk: number;
  fixedAssetsVatDkk: number;
  fixedAssetsGrossDkk: number;
  /** Group 2: Omsætningsaktiver & opstart (incl. linked loan origination fee & Likviditetsreserve) */
  currentAssetsNetDkk: number;
  currentAssetsVatDkk: number;
  currentAssetsGrossDkk: number;
  /** Auto-linked loan origination fee (source: 'establishment_loan_fee', 0% VAT) */
  loanOriginationFeeDkk: number;
  /** Earmarked initial liquidity reserve (category: 'reserve', 0% VAT) */
  liquidityReserveDkk: number;
  /** Signed balance: Kredit (Finansiering) minus Debet (Anvendelse) */
  remainingOperatingCapitalDkk: number;
  /** Positive surplus liquidity when Kredit >= Debet ("Overskydende likviditet") */
  surplusLiquidityDkk: number;
  /** Positive shortfall when Debet > Kredit ("Manglende finansiering") */
  fundingGapDkk: number;
  /** Linked bank loan repayment metrics & Annuitet vs. Serielån comparison */
  loanType: LoanAmortizationType;
  loanGraceMonths: number;
  loanPeriodicPaymentDkk: number;
  loanMonthlyEquivalentDkk: number;
  loanAnnualPrincipalDkk: number;
  loanAnnualInterestDkk: number;
  loanAnnualPaymentDkk: number;
  loanCadence: 'monthly' | 'quarterly';
  loanTermMonths: number;
  loanInterestRatePct: number;
  loanComparison: StartupLoanComparison;
  byCategoryNetDkk: Record<StartupCostCategory, number>;
  itemCount: number;
}

export function computeStartupBudgetSummary(
  startup?: StartupBudgetData
): StartupBudgetSummary {
  const byCategoryNetDkk: Record<StartupCostCategory, number> = {
    deposit: 0,
    interior: 0,
    it: 0,
    equipment: 0,
    inventory: 0,
    marketing: 0,
    legal: 0,
    reserve: 0,
    other: 0,
  };

  const loanComparison = computeStartupLoanComparison(startup);
  const loanSchedule = loanComparison.selected;

  if (!startup) {
    return {
      startingCapitalDkk: 0,
      grantsOrInvestorDkk: 0,
      externalFinancingDkk: 0,
      bankLoanDkk: 0,
      creditLineDkk: 0,
      totalAvailableCapitalDkk: 0,
      totalNetCapexDkk: 0,
      totalInputVatDkk: 0,
      totalGrossRequiredDkk: 0,
      fixedAssetsNetDkk: 0,
      fixedAssetsVatDkk: 0,
      fixedAssetsGrossDkk: 0,
      currentAssetsNetDkk: 0,
      currentAssetsVatDkk: 0,
      currentAssetsGrossDkk: 0,
      loanOriginationFeeDkk: 0,
      liquidityReserveDkk: 0,
      remainingOperatingCapitalDkk: 0,
      surplusLiquidityDkk: 0,
      fundingGapDkk: 0,
      loanType: 'annuity',
      loanGraceMonths: 0,
      loanPeriodicPaymentDkk: 0,
      loanMonthlyEquivalentDkk: 0,
      loanAnnualPrincipalDkk: 0,
      loanAnnualInterestDkk: 0,
      loanAnnualPaymentDkk: 0,
      loanCadence: 'monthly',
      loanTermMonths: 36,
      loanInterestRatePct: 0,
      loanComparison,
      byCategoryNetDkk,
      itemCount: 0,
    };
  }

  let totalNetCapexDkk = 0;
  let totalInputVatDkk = 0;
  let totalGrossRequiredDkk = 0;
  let fixedAssetsNetDkk = 0;
  let fixedAssetsVatDkk = 0;
  let fixedAssetsGrossDkk = 0;
  let currentAssetsNetDkk = 0;
  let currentAssetsVatDkk = 0;
  let currentAssetsGrossDkk = 0;
  let liquidityReserveDkk = 0;

  const manualItems = startup.items.filter(
    (it) => it && it.source !== 'establishment_loan_fee'
  );

  for (const item of manualItems) {
    const isReserve = item.category === 'reserve';
    const bd = isReserve
      ? computeVatBreakdown(item.enteredAmountDkk, 'gross', '0')
      : computeVatBreakdown(
          item.enteredAmountDkk,
          item.amountInputMode,
          item.vatRateCode
        );
    totalNetCapexDkk += bd.netDkk;
    totalInputVatDkk += bd.vatDkk;
    totalGrossRequiredDkk += bd.grossDkk;

    if (
      item.category === 'deposit' ||
      item.category === 'interior' ||
      item.category === 'it' ||
      item.category === 'equipment'
    ) {
      fixedAssetsNetDkk += bd.netDkk;
      fixedAssetsVatDkk += bd.vatDkk;
      fixedAssetsGrossDkk += bd.grossDkk;
    } else {
      currentAssetsNetDkk += bd.netDkk;
      currentAssetsVatDkk += bd.vatDkk;
      currentAssetsGrossDkk += bd.grossDkk;
      if (isReserve) {
        liquidityReserveDkk += bd.grossDkk;
      }
    }

    byCategoryNetDkk[item.category] = round2(
      (byCategoryNetDkk[item.category] ?? 0) + bd.netDkk
    );
  }

  // Auto-linked loan origination fee (source: 'establishment_loan_fee', 0% Danish VAT, counted once)
  const loanOriginationFeeDkk = resolveStartupLoanOriginationFeeDkk(startup);
  if (loanOriginationFeeDkk > 0) {
    totalNetCapexDkk += loanOriginationFeeDkk;
    totalGrossRequiredDkk += loanOriginationFeeDkk;
    currentAssetsNetDkk += loanOriginationFeeDkk;
    currentAssetsGrossDkk += loanOriginationFeeDkk;
    byCategoryNetDkk.legal = round2((byCategoryNetDkk.legal ?? 0) + loanOriginationFeeDkk);
  }

  const startingCapitalDkk = round2(Math.max(0, startup.startingCapitalDkk || 0));
  const grantsOrInvestorDkk = resolveStartupGrantsOrInvestorDkk(startup);
  const bankLoanDkk = resolveStartupBankLoanDkk(startup);
  const creditLineDkk = resolveStartupCreditLineDkk(startup);
  const externalFinancingDkk = round2(bankLoanDkk + creditLineDkk + grantsOrInvestorDkk);
  const totalAvailableCapitalDkk = round2(startingCapitalDkk + externalFinancingDkk);

  totalNetCapexDkk = round2(totalNetCapexDkk);
  totalInputVatDkk = round2(totalInputVatDkk);
  totalGrossRequiredDkk = round2(totalGrossRequiredDkk);
  fixedAssetsNetDkk = round2(fixedAssetsNetDkk);
  fixedAssetsVatDkk = round2(fixedAssetsVatDkk);
  fixedAssetsGrossDkk = round2(fixedAssetsGrossDkk);
  currentAssetsNetDkk = round2(currentAssetsNetDkk);
  currentAssetsVatDkk = round2(currentAssetsVatDkk);
  currentAssetsGrossDkk = round2(currentAssetsGrossDkk);
  liquidityReserveDkk = round2(liquidityReserveDkk);

  const remainingOperatingCapitalDkk = round2(
    totalAvailableCapitalDkk - totalGrossRequiredDkk
  );
  const surplusLiquidityDkk = round2(Math.max(0, remainingOperatingCapitalDkk));
  const fundingGapDkk = round2(
    Math.max(0, totalGrossRequiredDkk - totalAvailableCapitalDkk)
  );

  return {
    startingCapitalDkk,
    grantsOrInvestorDkk,
    externalFinancingDkk,
    bankLoanDkk,
    creditLineDkk,
    totalAvailableCapitalDkk,
    totalNetCapexDkk,
    totalInputVatDkk,
    totalGrossRequiredDkk,
    fixedAssetsNetDkk,
    fixedAssetsVatDkk,
    fixedAssetsGrossDkk,
    currentAssetsNetDkk,
    currentAssetsVatDkk,
    currentAssetsGrossDkk,
    loanOriginationFeeDkk,
    liquidityReserveDkk,
    remainingOperatingCapitalDkk,
    surplusLiquidityDkk,
    fundingGapDkk,
    loanType: loanSchedule.loanType,
    loanGraceMonths: loanSchedule.graceMonths,
    loanPeriodicPaymentDkk: loanSchedule.periodicPaymentDkk,
    loanMonthlyEquivalentDkk: loanSchedule.monthlyEquivalentDkk,
    loanAnnualPrincipalDkk: loanSchedule.annualPrincipalDkk,
    loanAnnualInterestDkk: loanSchedule.annualInterestDkk,
    loanAnnualPaymentDkk: loanSchedule.annualPaymentDkk,
    loanCadence: loanSchedule.cadence,
    loanTermMonths: loanSchedule.termMonths,
    loanInterestRatePct: loanSchedule.annualInterestRatePct,
    loanComparison,
    byCategoryNetDkk,
    itemCount: manualItems.length + (loanOriginationFeeDkk > 0 ? 1 : 0),
  };
}
