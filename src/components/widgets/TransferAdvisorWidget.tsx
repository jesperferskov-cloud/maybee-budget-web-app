import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Compass, RotateCcw } from 'lucide-react';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../../types/budget';
import {
  computeWorkspaceAnnualSummary,
  getDefaultAnnualBasis,
} from '../../utils/annualCalculations';
import { convertFromDkk, formatMoney } from '../../utils/format';
import {
  getMonthFullNames,
  getMonthShortNames,
  getPaymentTimingShortLabel,
  t,
} from '../../utils/i18n';
import { InlineEditableAmount } from '../InlineEditableAmount';
import { SignedBalanceInput } from '../SignedBalanceInput';

interface TransferAdvisorWidgetProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onApplySuggestedTransfer: (monthlyTransferDkk: number, resetOpeningBalance?: boolean) => void;
  onApplySuggestedOpeningBalance?: (openingBalanceDkk: number, resetTransfers?: boolean) => void;
  onResetTransfers: () => void;
  onUpdateOpeningBalance: (newOpeningDkk: number) => void;
  onUpdateCreditLimit?: (newCreditLimitDkk: number) => void;
  onUpdateTargetReserve: (newTargetReserveDkk: number) => void;
  onOpenAssistant?: () => void;
  plainBeginnerMode?: boolean;
}

function formatStripNum(
  amountDkk: number,
  currency: CurrencyCode,
  eurRate: number
): string {
  const converted = Math.round(convertFromDkk(amountDkk, currency, eurRate));
  const absVal = Math.abs(converted);
  const sign = converted < 0 ? '−' : '';
  const locale = currency === 'DKK' ? 'da-DK' : 'en-US';
  return `${sign}${absVal.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export const TransferAdvisorWidget: React.FC<TransferAdvisorWidgetProps> = ({
  workspace,
  language,
  currency,
  eurRate,
  onApplySuggestedTransfer,
  onApplySuggestedOpeningBalance,
  onResetTransfers,
  onUpdateOpeningBalance,
  onUpdateCreditLimit,
  onUpdateTargetReserve,
  onOpenAssistant,
  plainBeginnerMode = false,
}) => {
  const da = language === 'da';
  const usePlainLabels = plainBeginnerMode || workspace.mode === 'personal';
  const basis = getDefaultAnnualBasis(workspace);
  const monthShorts = getMonthShortNames(language);
  const monthFulls = getMonthFullNames(language);

  const openingLabel = usePlainLabels
    ? t(language, 'plainOpeningBalanceLabel')
    : t(language, 'openingBalanceLabel');
  const reserveLabel = usePlainLabels
    ? da
      ? 'Tryghedsbuffer (valgfrit)'
      : 'Safety cushion (optional)'
    : t(language, 'targetReserveLabel');
  const suggestedTransferLabel = usePlainLabels
    ? t(language, 'plainSuggestedMonthlyTransferLabel')
    : t(language, 'suggestedTransferLabel');
  const monthEndLabel = usePlainLabels
    ? t(language, 'plainMonthEndRemainingLabel')
    : t(language, 'eomBalanceSubLabel');

  const hasTargetReserve = workspace.annualPlan.targetReserveDkk > 0;
  const [includeReserveInSim, setIncludeReserveInSim] = useState<boolean>(hasTargetReserve);

  // Sync default simulation floor cleanly if user sets/clears target reserve
  useEffect(() => {
    setIncludeReserveInSim(workspace.annualPlan.targetReserveDkk > 0);
  }, [workspace.annualPlan.targetReserveDkk]);

  const summary = useMemo(
    () => computeWorkspaceAnnualSummary(workspace, basis),
    [workspace, basis]
  );

  const useBudgetAccountMetrics = summary.hasActiveBudgetTransfer;
  const creditLimitDkk = summary.creditLimitDkk;
  const creditFloorDkk = -creditLimitDkk;

  const displayYearEndDkk = useBudgetAccountMetrics
    ? summary.budgetAccountYearEndDkk
    : summary.yearEndBalanceDkk;
  const displayIntraMinDkk = useBudgetAccountMetrics
    ? summary.budgetAccountMinBalanceDkk
    : summary.intraMonthMinBalanceDkk;
  const displayIntraLowestMonthIdx = useBudgetAccountMetrics
    ? summary.budgetAccountLowestMonthIndex
    : summary.intraMonthLowestMonthIndex;
  const displayIntraLowestStage = useBudgetAccountMetrics
    ? summary.budgetAccountLowestStage
    : summary.intraMonthLowestStage;
  const displayEomMinDkk = useBudgetAccountMetrics
    ? summary.budgetAccountMinEndBalanceDkk
    : summary.minBalanceDkk;
  const displayEomLowestMonthIdx = useBudgetAccountMetrics
    ? summary.budgetAccountLowestEndMonthIndex
    : summary.lowestMonthIndex;

  const statusMeta = useMemo(() => {
    if (useBudgetAccountMetrics) {
      if (summary.budgetAccountDeficitMonthsCount > 0) {
        return {
          textColor: 'text-[#BE123C] dark:text-[#FB7185]',
          label: da
            ? `Budgetkonto i underskud · ${summary.budgetAccountDeficitMonthsCount} ${t(
                language,
                'deficitMonthsSuffix'
              )}`
            : `Budget account deficit · ${summary.budgetAccountDeficitMonthsCount} ${t(
                language,
                'deficitMonthsSuffix'
              )}`,
        };
      }
      if (
        workspace.annualPlan.targetReserveDkk > 0 &&
        summary.budgetAccountBelowTargetMonthsCount > 0
      ) {
        return {
          textColor: 'text-[#B45309] dark:text-[#FBBF24]',
          label: da
            ? `Budgetkonto under målbuffer · ${summary.budgetAccountBelowTargetMonthsCount} ${t(
                language,
                'belowTargetMonthsSuffix'
              )}`
            : `Budget account below reserve · ${summary.budgetAccountBelowTargetMonthsCount} ${t(
                language,
                'belowTargetMonthsSuffix'
              )}`,
        };
      }
      return {
        textColor: 'text-[#059669] dark:text-[#34D399]',
        label:
          creditLimitDkk > 0
            ? da
              ? `Budgetkonto inden for kreditramme (≥ ${formatMoney(creditFloorDkk, currency, {
                  eurRate,
                  decimals: 0,
                })})`
              : `Budget account within credit limit (≥ ${formatMoney(creditFloorDkk, currency, {
                  eurRate,
                  decimals: 0,
                })})`
            : da
            ? 'Budgetkonto dækket hele året (≥ 0 kr.)'
            : 'Budget account covered all year (≥ 0)',
      };
    }

    if (summary.annualStatus === 'deficit') {
      return {
        textColor: 'text-[#BE123C] dark:text-[#FB7185]',
        label: `${t(language, 'statusDeficit')} · ${summary.deficitMonthsCount} ${t(
          language,
          'deficitMonthsSuffix'
        )}`,
      };
    }
    if (summary.annualStatus === 'below_target') {
      return {
        textColor: 'text-[#B45309] dark:text-[#FBBF24]',
        label: `${t(language, 'statusBelowTarget')} · ${summary.belowTargetMonthsCount} ${t(
          language,
          'belowTargetMonthsSuffix'
        )}`,
      };
    }
    if (summary.annualStatus === 'surplus') {
      return {
        textColor: 'text-[#059669] dark:text-[#34D399]',
        label: `${t(language, 'statusBalanced')} · ${t(language, 'statusSurplus')}`,
      };
    }
    return {
      textColor: 'text-[#059669] dark:text-[#34D399]',
      label: t(language, 'statusBalanced'),
    };
  }, [
    useBudgetAccountMetrics,
    summary.budgetAccountDeficitMonthsCount,
    summary.budgetAccountBelowTargetMonthsCount,
    summary.annualStatus,
    summary.deficitMonthsCount,
    summary.belowTargetMonthsCount,
    workspace.annualPlan.targetReserveDkk,
    language,
    da,
  ]);

  const lowestMonthName = monthFulls[displayEomLowestMonthIdx] ?? monthFulls[0];
  const intraLowestMonthName =
    monthFulls[displayIntraLowestMonthIdx] ?? monthFulls[0];
  const intraLowestStageLabel = getPaymentTimingShortLabel(
    displayIntraLowestStage,
    language
  );
  const intraDiffersFromEom =
    Math.abs(displayIntraMinDkk - displayEomMinDkk) >= 1;

  const peakMonthsShortList = useMemo(
    () =>
      summary.peakExpenseMonthIndices
        .slice(0, 4)
        .map((idx) => monthShorts[idx])
        .join(', '),
    [summary.peakExpenseMonthIndices, monthShorts]
  );
  const fixedTransferPeakMonthName =
    monthFulls[summary.fixedBudgetTransferPeakMonthIndex] ?? monthFulls[0];
  const formattedFixedTransfer = formatMoney(
    summary.fixedBudgetTransferDkk,
    currency,
    { eurRate, decimals: 0 }
  );
  const canApplyFixedTransfer =
    summary.fixedBudgetTransferDkk > 0 && !summary.fixedBudgetTransferApplied;

  // Start Balance Simulator & Option A vs B derived values
  const simUseReserve = hasTargetReserve && includeReserveInSim;
  const currentOpeningDkk = summary.openingBalanceDkk;

  const recommendedOpeningDkk = simUseReserve
    ? summary.suggestedOpeningBalanceForReserveDkk
    : summary.suggestedOpeningBalanceForZeroDkk;
  const additionalOpeningNeededDkk = simUseReserve
    ? summary.additionalOpeningForReserveDkk
    : summary.additionalOpeningForZeroDkk;

  const currentOpeningAlreadyCovers = currentOpeningDkk >= recommendedOpeningDkk - 0.5;
  const scenarioATargetOpeningDkk = Math.max(currentOpeningDkk, recommendedOpeningDkk);
  const scenarioAYearEndDkk = scenarioATargetOpeningDkk + summary.zeroStartYearEndBalanceDkk;

  const zeroDipMonthName = monthFulls[summary.zeroStartWorstMonthIndex] ?? monthFulls[0];

  // Scenario A is satisfied when current opening balance already meets/exceeds target and transfers are 0
  const scenarioAApplied =
    currentOpeningAlreadyCovers && summary.totalTransferDkk < 0.5;

  // Scenario B: monthly-transfer alternative accounting for current signed (-/+) opening balance
  const scenarioBFromZeroTransferDkk = simUseReserve
    ? summary.zeroOpeningTransferForReserveDkk
    : summary.zeroOpeningTransferForZeroDkk;
  const scenarioBFromCurrentTransferDkk = simUseReserve
    ? summary.suggestedMonthlyTransferDkk
    : summary.suggestedTransferForZeroDkk;

  // If current positive opening already covers the year (e.g. after trying Scenario A), compare apples-to-apples against pure monthly transfer from 0 kr.
  const comparePureMonthlyFromZero =
    currentOpeningDkk > 0 &&
    scenarioBFromCurrentTransferDkk === 0 &&
    scenarioBFromZeroTransferDkk > 0;

  const scenarioBDisplayTransferDkk = comparePureMonthlyFromZero
    ? scenarioBFromZeroTransferDkk
    : scenarioBFromCurrentTransferDkk;

  const scenarioBBaseOpeningDkk = comparePureMonthlyFromZero
    ? 0
    : currentOpeningDkk;

  const scenarioBAnnualTransferDkk = scenarioBDisplayTransferDkk * 12;
  const scenarioBYearEndDkk =
    scenarioBBaseOpeningDkk + summary.zeroStartYearEndBalanceDkk + scenarioBAnnualTransferDkk;

  const scenarioBApplied =
    !comparePureMonthlyFromZero &&
    workspace.annualPlan.monthlyTransfersDkk.every(
      (v) => Math.abs((v ?? 0) - scenarioBDisplayTransferDkk) < 0.5
    );

  const handleApplyOpeningScenario = () => {
    const nextOpening = Math.max(currentOpeningDkk, recommendedOpeningDkk);
    if (onApplySuggestedOpeningBalance) {
      onApplySuggestedOpeningBalance(nextOpening, true);
    } else {
      onUpdateOpeningBalance(nextOpening);
      if (summary.totalTransferDkk > 0) onResetTransfers();
    }
  };

  const handleApplyMonthlyScenario = () => {
    onApplySuggestedTransfer(scenarioBDisplayTransferDkk, comparePureMonthlyFromZero);
  };

  const hasBudgetActivity =
    workspace.annualPlan.items.length > 0 ||
    workspace.subscriptions.some((s) => s.active) ||
    workspace.transactions.length > 0 ||
    summary.totalBudgetExpenseDkk > 0 ||
    Math.abs(currentOpeningDkk) >= 0.5;

  return (
    <div>
      {/* Status & Inline Balance Controls Strip */}
      <div className="px-5 py-2.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-[12px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={`font-semibold ${statusMeta.textColor}`}>
            {statusMeta.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <InlineEditableAmount
            label={openingLabel}
            amountDkk={summary.openingBalanceDkk}
            currency={currency}
            eurRate={eurRate}
            allowNegative
            showEditIcon
            onSaveDkk={onUpdateOpeningBalance}
            title={
              da
                ? `Klik for at redigere ${openingLabel} (understøtter både + og −)`
                : `Click to edit ${openingLabel} (supports both + and −)`
            }
            className={`font-semibold ${
              currentOpeningDkk < -0.005
                ? 'text-[#B42840] dark:text-[#FB7185]'
                : currentOpeningDkk > 0.005
                ? 'text-[#157A5B] dark:text-[#34D399]'
                : 'text-[#0F172A] dark:text-[#F1F5F9]'
            }`}
            inputWidthClass="w-28"
          />

          <div className="inline-flex items-center gap-1.5">
            <InlineEditableAmount
              label={reserveLabel}
              amountDkk={workspace.annualPlan.targetReserveDkk}
              currency={currency}
              eurRate={eurRate}
              showEditIcon
              onSaveDkk={onUpdateTargetReserve}
              title={
                da
                  ? `Klik for at redigere ${reserveLabel}`
                  : `Click to edit ${reserveLabel}`
              }
              className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
              inputWidthClass="w-28"
            />
            {summary.suggestedBufferDkk > 0 &&
              Math.abs(
                workspace.annualPlan.targetReserveDkk - summary.suggestedBufferDkk
              ) >= 1 && (
                <button
                  type="button"
                  onClick={() => onUpdateTargetReserve(summary.suggestedBufferDkk)}
                  title={
                    da
                      ? `Foreslå målbuffer baseret på højeste månedlige udgift (${formatMoney(
                          summary.peakMonthlyExpenseDkk,
                          currency,
                          { eurRate }
                        )})`
                      : `Suggest target buffer based on peak monthly expense (${formatMoney(
                          summary.peakMonthlyExpenseDkk,
                          currency,
                          { eurRate }
                        )})`
                  }
                  className="no-print h-6 px-2 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
                >
                  {da ? 'Foreslå buffer' : 'Suggest buffer'}
                </button>
              )}
          </div>

          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              title={t(language, 'assistantLocalHint')}
              className="no-print h-7 px-2.5 inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
            >
              <Compass className="w-3 h-3 text-[#4338CA] dark:text-[#93A8E8]" />
              <span>{t(language, 'assistantButton')}</span>
              <span className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                · {da ? 'Lokal' : 'Local'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Primary "Lønkonto → Fast overførsel → Budgetkonto" Summary Card */}
      <div className="bg-[#FFFFFF] dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#1E293B]">
        <div className="px-5 py-2.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-1.5 font-medium text-[#334155] dark:text-[#CBD5E1]">
            <span>{da ? 'Lønkonto (Disponibel konto)' : 'Salary account (Disposable)'}</span>
            <ArrowRight className="w-3 h-3 text-[#94A3B8] dark:text-[#64748B] shrink-0" />
            <span className="text-[#4338CA] dark:text-[#93A8E8] font-semibold">
              {da ? 'Fast overførsel' : 'Fixed transfer'}
            </span>
            <ArrowRight className="w-3 h-3 text-[#94A3B8] dark:text-[#64748B] shrink-0" />
            <span>{da ? 'Budgetkonto' : 'Budget account'}</span>
          </div>

          <div className="text-[11.5px]">
            {summary.totalBudgetExpenseDkk <= 0 ? (
              <span className="text-[#64748B] dark:text-[#94A3B8]">
                {da
                  ? 'Tilføj udgifter for at beregne fast månedlig overførsel'
                  : 'Add expenses to calculate your fixed monthly transfer'}
              </span>
            ) : summary.hasActiveBudgetTransfer ? (
              summary.budgetAccountIsCovered ? (
                <span className="font-medium text-[#059669] dark:text-[#34D399]">
                  {da
                    ? '✓ Budgetkonto dækker alle 12 mdr. uden minus'
                    : '✓ Budget account covers all 12 mo without dipping below zero'}
                </span>
              ) : (
                <span className="font-medium text-[#BE123C] dark:text-[#FB7185]">
                  {da
                    ? `Budgetkonto går i minus i ${monthFulls[summary.budgetAccountLowestMonthIndex]} (${formatMoney(
                        summary.budgetAccountMinBalanceDkk,
                        currency,
                        { eurRate }
                      )})`
                    : `Budget account dips below zero in ${monthFulls[summary.budgetAccountLowestMonthIndex]} (${formatMoney(
                        summary.budgetAccountMinBalanceDkk,
                        currency,
                        { eurRate }
                      )})`}
                </span>
              )
            ) : (
              <span className="text-[#475569] dark:text-[#94A3B8]">
                {da
                  ? `Beregnet inkl. startsaldo (${formatMoney(currentOpeningDkk, currency, {
                      eurRate,
                    })}) og årets spidsmåneder`
                  : `Includes starting balance (${formatMoney(currentOpeningDkk, currency, {
                      eurRate,
                    })}) and peak months`}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
          {/* Step 1: Lønkonto (Indtægter i alt / md.) */}
          <div className="lg:col-span-3 px-5 py-4 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] tracking-[0.02em]">
                {da ? 'Lønkonto · Indtægter / md.' : 'Salary account · Income / mo'}
              </div>
              <div className="mt-1.5 text-[21px] font-semibold tracking-tight tabular text-[#0F172A] dark:text-[#F1F5F9]">
                {summary.totalIncomeDkk > 0
                  ? formatMoney(summary.avgMonthlyIncomeDkk, currency, { eurRate })
                  : '—'}
              </div>
              <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                {summary.totalIncomeDkk > 0
                  ? `${t(language, 'rowIncomeSubtotal')}: ${formatMoney(
                      summary.totalIncomeDkk,
                      currency,
                      { eurRate, decimals: 0 }
                    )}/${da ? 'år' : 'yr'}`
                  : da
                  ? 'Tilføj indtægt for at se restbeløb'
                  : 'Add income to see remaining balance'}
              </div>
            </div>
          </div>

          {/* Step 2: Fast månedlig overførsel til budgetkonto (Primary Actionable Anchor) */}
          <div className="lg:col-span-5 px-5 py-4 bg-[#F8FAFC]/70 dark:bg-[#0F172A]/70 flex flex-col justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-[#4338CA] dark:text-[#93A8E8] tracking-[0.01em]">
                  {da
                    ? 'Fast månedlig overførsel til budgetkonto'
                    : 'Fixed monthly transfer to budget account'}
                </span>
                {summary.hasActiveBudgetTransfer && summary.fixedBudgetTransferApplied && summary.fixedBudgetTransferDkk > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669] dark:text-[#34D399] whitespace-nowrap">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    {da ? 'Anvendt på Jan–Dec' : 'Applied Jan–Dec'}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                <span className="text-[24px] font-semibold tracking-[-0.025em] tabular text-[#0F172A] dark:text-[#F1F5F9] leading-tight">
                  {formatMoney(summary.fixedBudgetTransferDkk, currency, { eurRate })}
                </span>
                <span className="text-[12.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  / {da ? 'md.' : 'mo'}
                </span>
              </div>

              <p className="mt-1.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                {summary.totalBudgetExpenseDkk <= 0 ? (
                  da ? (
                    'Når du tilføjer udgifter i 12-måneders matricen, beregnes det præcise faste beløb automatisk.'
                  ) : (
                    'Add expenses in the 12-month matrix to automatically calculate the exact fixed transfer.'
                  )
                ) : summary.fixedBudgetTransferDkk === 0 ? (
                  da ? (
                    'Din nuværende startsaldo dækker allerede alle budgetudgifter i hele året.'
                  ) : (
                    'Your current starting balance already covers all budgeted expenses for the entire year.'
                  )
                ) : peakMonthsShortList ? (
                  da ? (
                    <>
                      Præcis fast overførsel så budgetkontoen aldrig går i minus — inkl. startsaldo og spidsmåneder ({peakMonthsShortList}).
                    </>
                  ) : (
                    <>
                      Exact fixed transfer so your budget account never dips below zero — accounting for starting balance and peak months ({peakMonthsShortList}).
                    </>
                  )
                ) : da ? (
                  <>
                    Præcis fast overførsel så budgetkontoen dækker alle udgifter hele året (højeste krav i {fixedTransferPeakMonthName}).
                  </>
                ) : (
                  <>
                    Exact fixed transfer covering all expenses all year (peak requirement in {fixedTransferPeakMonthName}).
                  </>
                )}
              </p>

              {summary.hasActiveBudgetTransfer && !summary.fixedBudgetTransferApplied && (
                <div className="mt-1 text-[11px] tabular text-[#64748B] dark:text-[#94A3B8]">
                  {da ? 'Aktuel overførsel i matricen:' : 'Current transfer in matrix:'}{' '}
                  <strong
                    className={`font-semibold ${
                      summary.budgetAccountIsCovered ? 'text-[#0F172A] dark:text-[#F1F5F9]' : 'text-[#BE123C] dark:text-[#FB7185]'
                    }`}
                  >
                    {formatMoney(summary.currentAvgMonthlyTransferDkk, currency, { eurRate })}/
                    {da ? 'md.' : 'mo'}
                  </strong>
                </div>
              )}
            </div>

            {summary.totalBudgetExpenseDkk > 0 && (
              <div className="no-print flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!canApplyFixedTransfer}
                  onClick={() => onApplySuggestedTransfer(summary.fixedBudgetTransferDkk)}
                  className={`h-8 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                    canApplyFixedTransfer
                      ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0]'
                      : 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#059669] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E] cursor-default'
                  }`}
                >
                  {!canApplyFixedTransfer && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    {canApplyFixedTransfer
                      ? da
                        ? `Anvend fast overførsel (${formattedFixedTransfer}/md.)`
                        : `Apply fixed transfer (${formattedFixedTransfer}/mo)`
                      : da
                      ? `Fast overførsel anvendt (${formattedFixedTransfer}/md.)`
                      : `Fixed transfer applied (${formattedFixedTransfer}/mo)`}
                  </span>
                </button>

                {summary.hasActiveBudgetTransfer && (
                  <button
                    type="button"
                    onClick={onResetTransfers}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3 shrink-0" />
                    <span>{t(language, 'resetTransfersBtn')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Step 3: Tilbage på lønkonto (Disponibel konto) */}
          <div className="lg:col-span-4 px-5 py-4 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] tracking-[0.02em]">
                {da
                  ? 'Tilbage på lønkonto (Disponibel konto)'
                  : 'Remaining on salary account (Disposable)'}
              </div>
              {summary.totalIncomeDkk > 0 ? (
                <>
                  <div
                    className={`mt-1.5 flex flex-wrap items-baseline gap-1.5 ${
                      summary.disposableSalaryMonthlyAvgDkk < 0
                        ? 'text-[#BE123C] dark:text-[#FB7185]'
                        : 'text-[#059669] dark:text-[#34D399]'
                    }`}
                  >
                    <span className="text-[22px] font-semibold tracking-tight tabular leading-tight">
                      {formatMoney(summary.disposableSalaryMonthlyAvgDkk, currency, {
                        eurRate,
                      })}
                    </span>
                    <span className="text-[12px] font-medium opacity-80">
                      / {da ? 'md.' : 'mo'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {summary.disposableSalaryMonthlyAvgDkk < 0
                      ? da
                        ? 'Overførslen overstiger din månedlige indtægt — gennemgå udgifter eller indtægter.'
                        : 'The transfer exceeds your monthly income — review expenses or income.'
                      : summary.hasActiveBudgetTransfer
                      ? da
                        ? 'Til rådighed på lønkontoen til mad, fritid og dagligt forbrug efter aktiv overførsel.'
                        : 'Available on your salary account for groceries, leisure, and daily spending after active transfer.'
                      : da
                      ? 'Til rådighed på lønkontoen efter fast overførsel til budgetkontoen.'
                      : 'Available on your salary account after the fixed transfer to your budget account.'}
                  </div>
                  <div className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                    {t(language, 'fullYearCol')}:{' '}
                    <strong className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                      {formatMoney(
                        summary.hasActiveBudgetTransfer
                          ? summary.actualDisposableSalaryAnnualDkk
                          : summary.projectedDisposableSalaryAnnualDkk,
                        currency,
                        { eurRate, decimals: 0 }
                      )}
                    </strong>
                    {summary.hasActiveBudgetTransfer &&
                      !summary.fixedBudgetTransferApplied && (
                        <>
                          {' · '}
                          {da ? 'Ved anbefalet:' : 'At recommended:'}{' '}
                          <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                            {formatMoney(
                              summary.projectedDisposableSalaryMonthlyAvgDkk,
                              currency,
                              { eurRate, decimals: 0 }
                            )}
                            /{da ? 'md.' : 'mo'}
                          </span>
                        </>
                      )}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1.5 text-[21px] font-semibold tabular text-[#94A3B8] dark:text-[#64748B]">
                    —
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                    {da
                      ? 'Tilføj din månedlige nettoløn (Indtægter i alt), så trækker vi automatisk den faste overførsel fra.'
                      : 'Add your monthly net salary (Total Income) and we will automatically subtract the fixed transfer.'}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Direct Current Budget Account Balance (- Deficit / + Surplus) + Optional Credit Limit */}
      <div className="no-print px-5 py-3.5 bg-[#FFFFFF] dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="max-w-[500px]">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={`advisor-opening-balance-${workspace.id}`}
              className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
            >
              {da
                ? 'Nuværende saldo på budgetkonto (valgfri)'
                : 'Current budget account balance (optional)'}
            </label>
            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              ({da ? 'Startsaldo / Primo' : 'Opening balance'})
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
            {da
              ? 'Angiv faktisk saldo som overskud (+) eller underskud (−). Tilføj evt. kreditramme/budgetkredit for at se disponibel buffer; advarsler udløses først under kreditrammen.'
              : 'Enter actual account balance as surplus (+) or deficit (−). Optionally add a credit limit to see your available buffer; deficit alerts only trigger below the credit limit.'}
          </p>
        </div>

        <div className="w-full lg:w-auto lg:min-w-[420px] shrink-0 bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md p-3">
          <SignedBalanceInput
            id={`advisor-opening-balance-${workspace.id}`}
            valueDkk={currentOpeningDkk}
            currency={currency}
            eurRate={eurRate}
            language={language}
            onCommitDkk={onUpdateOpeningBalance}
            showCreditLimit
            creditLimitDkk={creditLimitDkk}
            onCreditLimitCommitDkk={onUpdateCreditLimit}
            compact
          />
        </div>
      </div>

      {/* Intra-Month Liquidity Timing Warning Strip (triggers only below -creditLimitDkk) */}
      {((!useBudgetAccountMetrics && summary.hasLiquidityWarning) ||
        (useBudgetAccountMetrics && !summary.budgetAccountIsCovered)) && (
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-[12px] ${
            displayIntraMinDkk < creditFloorDkk - 0.005
              ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 border-[#FECDD3] dark:border-[#6B1D30] text-[#BE123C] dark:text-[#FB7185]'
              : 'bg-[#FFFBEB] dark:bg-[#38230A]/55 border-[#FDE68A] dark:border-[#6B4214] text-[#B45309] dark:text-[#FBBF24]'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-semibold">
                {useBudgetAccountMetrics
                  ? creditLimitDkk > 0
                    ? da
                      ? `Budgetkontoen overskrider kreditrammen (${formatMoney(
                          creditFloorDkk,
                          currency,
                          { eurRate, decimals: 0 }
                        )})`
                      : `Budget account exceeds credit limit (${formatMoney(
                          creditFloorDkk,
                          currency,
                          { eurRate, decimals: 0 }
                        )})`
                    : da
                    ? 'Budgetkontoen går i minus — aktuel fast overførsel dækker ikke alle regninger'
                    : 'Budget account dips below zero — current monthly transfer does not cover all bills'
                  : creditLimitDkk > 0
                  ? da
                    ? `Likviditeten overskrider kreditrammen (${formatMoney(
                        creditFloorDkk,
                        currency,
                        { eurRate, decimals: 0 }
                      )}) i en eller flere måneder`
                    : `Running balance exceeds credit limit (${formatMoney(
                        creditFloorDkk,
                        currency,
                        { eurRate, decimals: 0 }
                      )}) in one or more months`
                  : usePlainLabels
                  ? da
                    ? 'Obs: Regninger rammer kontoen før der er dækning i en eller flere måneder'
                    : 'Note: Bills hit the account before income arrives in one or more months'
                  : t(language, 'liquidityWarningBadge')}
              </span>
              <span className="ml-1.5 text-[11.5px] opacity-90">
                ({intraLowestMonthName} · {intraLowestStageLabel}:{' '}
                <span className="font-semibold tabular">
                  {formatMoney(displayIntraMinDkk, currency, { eurRate })}
                </span>
                {!useBudgetAccountMetrics && summary.ultimoTerminWarningMonths.length > 0 && (
                  <>
                    {' · '}
                    {da ? 'Termin:' : 'Term:'}{' '}
                    {summary.ultimoTerminWarningMonths
                      .map((idx) => monthShorts[idx])
                      .join(', ')}
                  </>
                )}
                )
              </span>
            </div>
          </div>

          {canApplyFixedTransfer && (
            <button
              type="button"
              onClick={() => onApplySuggestedTransfer(summary.fixedBudgetTransferDkk)}
              className="no-print h-6 px-2.5 rounded border border-current/25 bg-[#FFFFFF]/80 dark:bg-[#111827]/80 text-[11px] font-medium hover:bg-[#FFFFFF] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
            >
              {da
                ? `Anvend fast overførsel (${formattedFixedTransfer}/md.)`
                : `Apply fixed transfer (${formattedFixedTransfer}/mo)`}
            </button>
          )}
        </div>
      )}

      {/* 4-Column Financial KPI Strip (Clear EOM vs Intra-Month Distinction) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
        <div className="px-5 py-4">
          <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] tracking-[0.02em]">
            {useBudgetAccountMetrics
              ? da
                ? 'Budgetkonto slutsaldo (Dec)'
                : 'Budget account year-end (Dec)'
              : usePlainLabels
              ? `${t(language, 'plainMonthEndRemainingLabel')} (Dec)`
              : t(language, 'yearEndBalanceLabel')}
          </div>
          <div
            className={`mt-1 text-[20px] font-semibold tracking-tight tabular ${
              displayYearEndDkk < creditFloorDkk - 0.005
                ? 'text-[#BE123C] dark:text-[#FB7185]'
                : workspace.annualPlan.targetReserveDkk > 0 &&
                  displayYearEndDkk < workspace.annualPlan.targetReserveDkk
                ? 'text-[#B45309] dark:text-[#FBBF24]'
                : 'text-[#0F172A] dark:text-[#F1F5F9]'
            }`}
          >
            {formatMoney(displayYearEndDkk, currency, { eurRate })}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {useBudgetAccountMetrics
              ? da
                ? 'Startsaldo + Fast overførsel − Budgetudgifter'
                : 'Opening + Fixed transfer − Budgeted expenses'
              : monthEndLabel}
          </div>
          <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
            {useBudgetAccountMetrics
              ? da
                ? 'Årets udgifter i alt:'
                : 'Total annual expenses:'
              : `${t(language, 'rowSaldoMaaned')} (${t(language, 'fullYearCol')}):`}{' '}
            <span
              className={
                useBudgetAccountMetrics
                  ? 'text-[#334155] dark:text-[#CBD5E1] font-medium'
                  : summary.totalSaldoMaanedDkk >= 0
                  ? 'text-[#059669] dark:text-[#34D399] font-medium'
                  : 'text-[#BE123C] dark:text-[#FB7185] font-medium'
              }
            >
              {useBudgetAccountMetrics
                ? formatMoney(summary.totalBudgetExpenseDkk, currency, { eurRate })
                : formatMoney(summary.totalSaldoMaanedDkk, currency, {
                    eurRate,
                    signed: true,
                  })}
            </span>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] tracking-[0.02em]">
            {useBudgetAccountMetrics
              ? da
                ? 'Laveste saldo på budgetkonto'
                : 'Lowest budget account balance'
              : t(language, 'intraMonthLowestLabel')}
          </div>
          <div
            className={`mt-1 text-[20px] font-semibold tracking-tight tabular ${
              displayIntraMinDkk < creditFloorDkk - 0.005
                ? 'text-[#BE123C] dark:text-[#FB7185]'
                : workspace.annualPlan.targetReserveDkk > 0 &&
                  displayIntraMinDkk < workspace.annualPlan.targetReserveDkk
                ? 'text-[#B45309] dark:text-[#FBBF24]'
                : displayIntraMinDkk < 0
                ? 'text-[#0F172A] dark:text-[#F1F5F9]'
                : 'text-[#059669] dark:text-[#34D399]'
            }`}
          >
            {formatMoney(displayIntraMinDkk, currency, { eurRate })}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {intraLowestMonthName}
            </strong>{' '}
            · {intraLowestStageLabel} · {t(language, 'intraMonthSubLabel')}
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
            {usePlainLabels
              ? da
                ? 'Laveste beløb ved månedens slut'
                : 'Lowest amount left at month end'
              : da
              ? 'Laveste Saldo i alt (Ultimo)'
              : 'Lowest Month-End Balance'}{' '}
            ({lowestMonthName}):{' '}
            <span className={intraDiffersFromEom ? 'font-medium text-[#475569] dark:text-[#94A3B8]' : ''}>
              {formatMoney(displayEomMinDkk, currency, { eurRate })}
            </span>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] tracking-[0.02em]">
            {t(language, 'currentTransferLabel')}
          </div>
          <div className="mt-1 text-[20px] font-semibold tracking-tight tabular text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(summary.currentAvgMonthlyTransferDkk, currency, { eurRate })}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            <span className="tabular">
              {t(language, 'fullYearCol')}:{' '}
              <strong className="font-medium text-[#475569] dark:text-[#94A3B8]">
                {formatMoney(summary.totalTransferDkk, currency, { eurRate })}
              </strong>
            </span>
            {summary.totalTransferDkk > 0 && (
              <button
                type="button"
                onClick={onResetTransfers}
                className="no-print inline-flex items-center gap-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t(language, 'resetTransfersBtn')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="px-5 py-4 bg-[#F8FAFC]/60 dark:bg-[#0F172A]/60">
          <div className="text-[11px] font-medium text-[#4338CA] dark:text-[#93A8E8] tracking-[0.02em]">
            {da ? 'Gns. budgetudgift / md.' : 'Avg. budget expense / mo'}
          </div>
          <div className="mt-1 text-[20px] font-semibold tracking-tight tabular text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(summary.avgMonthlyExpenseDkk, currency, { eurRate })}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
            {da ? 'Spidsmåned:' : 'Peak month:'}{' '}
            <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {monthFulls[summary.peakExpenseMonthIndex] ?? monthFulls[0]}
            </strong>{' '}
            ({formatMoney(summary.peakMonthlyExpenseDkk, currency, {
              eurRate,
              decimals: 0,
            })})
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
            {suggestedTransferLabel}:{' '}
            <strong className="font-medium text-[#4338CA] dark:text-[#93A8E8]">
              {formatMoney(summary.fixedBudgetTransferDkk, currency, {
                eurRate,
                decimals: 0,
              })}
              /{da ? 'md.' : 'mo'}
            </strong>
          </div>
        </div>
      </div>

      {/* Pedagogic Option A vs. Option B Section (Reassuring & Clear for Beginners) */}
      {hasBudgetActivity && (() => {
        const isNegativeStartBalance = currentOpeningDkk < -0.5;
        const isZeroStartBalance = Math.abs(currentOpeningDkk) < 0.5;
        const isPositiveStartBalance = currentOpeningDkk > 0.5;
        const hasDeficitOrDip =
          summary.deficitMonthsCount > 0 ||
          summary.intraMonthMinBalanceDkk < 0 ||
          additionalOpeningNeededDkk > 0 ||
          recommendedOpeningDkk > 0;
        const showZeroStartReassurance = isZeroStartBalance && hasDeficitOrDip;

        const formattedCurrentOpening = formatMoney(currentOpeningDkk, currency, {
          eurRate,
          signed: isPositiveStartBalance || isNegativeStartBalance,
        });
        const formattedRecommendedOpening = formatMoney(recommendedOpeningDkk, currency, {
          eurRate,
        });
        const formattedAdditionalOpening = formatMoney(additionalOpeningNeededDkk, currency, {
          eurRate,
        });
        const formattedScenarioBTransfer = formatMoney(scenarioBDisplayTransferDkk, currency, {
          eurRate,
        });
        const formattedZeroWorst = formatMoney(summary.zeroStartWorstBalanceDkk, currency, {
          eurRate,
        });
        const formattedActualLowest = formatMoney(summary.intraMonthMinBalanceDkk, currency, {
          eurRate,
        });

        const optionANeedsTopUp = additionalOpeningNeededDkk > 0;

        return (
          <div className="border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827]">
            {/* Section Header */}
            <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-[680px]">
                <h3 className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em]">
                  {isNegativeStartBalance
                    ? da
                      ? `Sådan kommer kontoen ud af underskuddet (${formattedCurrentOpening})`
                      : `How to recover from your starting deficit (${formattedCurrentOpening})`
                    : showZeroStartReassurance
                    ? da
                      ? `Sådan undgår du minus, når kontoen starter på ${formatMoney(0, currency, { eurRate })}`
                      : `How to avoid dipping below zero when starting at ${formatMoney(0, currency, { eurRate })}`
                    : usePlainLabels
                    ? da
                      ? 'To enkle måder at holde kontoen i plus hele året'
                      : 'Two simple ways to keep your account positive all year'
                    : t(language, 'startBalanceSimTitle')}
                </h3>
                <p className="mt-1 text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {isNegativeStartBalance ? (
                    da ? (
                      <>
                        Din budgetkonto starter i underskud på{' '}
                        <span className="font-semibold text-[#B42840] dark:text-[#FB7185] tabular">
                          {formattedCurrentOpening}
                        </span>
                        {summary.intraMonthMinBalanceDkk < currentOpeningDkk - 1 ? (
                          <>
                            , og sammen med årets regninger når saldoen ned på{' '}
                            <span className="font-semibold text-[#B42840] dark:text-[#FB7185] tabular">
                              {formattedActualLowest}
                            </span>{' '}
                            i <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{intraLowestMonthName}</strong>
                          </>
                        ) : null}
                        . Forslagene herunder tager direkte højde for dit nuværende minus:
                      </>
                    ) : (
                      <>
                        Your budget account starts in deficit at{' '}
                        <span className="font-semibold text-[#B42840] dark:text-[#FB7185] tabular">
                          {formattedCurrentOpening}
                        </span>
                        {summary.intraMonthMinBalanceDkk < currentOpeningDkk - 1 ? (
                          <>
                            , and with upcoming bills the balance dips to{' '}
                            <span className="font-semibold text-[#B42840] dark:text-[#FB7185] tabular">
                              {formattedActualLowest}
                            </span>{' '}
                            in <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{intraLowestMonthName}</strong>
                          </>
                        ) : null}
                        . Both options below account for your existing deficit:
                      </>
                    )
                  ) : showZeroStartReassurance ? (
                    da ? (
                      <>
                        Når kontoen starter på{' '}
                        <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                          {formatMoney(0, currency, { eurRate })}
                        </span>
                        , kan større regninger eller kvartalsbetalinger (f.eks. i{' '}
                        <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {zeroDipMonthName}
                        </strong>
                        , hvor saldoen dykker til{' '}
                        <span className="font-medium text-[#B42840] dark:text-[#FB7185] tabular">
                          {formattedZeroWorst}
                        </span>
                        ) give et midlertidigt minus. Det er helt normalt — vælg én af de to løsninger herunder:
                      </>
                    ) : (
                      <>
                        When your account starts at{' '}
                        <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                          {formatMoney(0, currency, { eurRate })}
                        </span>
                        , larger bills or quarterly payments (like in{' '}
                        <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {zeroDipMonthName}
                        </strong>
                        , dipping to{' '}
                        <span className="font-medium text-[#B42840] dark:text-[#FB7185] tabular">
                          {formattedZeroWorst}
                        </span>
                        ) can create a temporary dip. That is completely normal — pick one of these two simple options:
                      </>
                    )
                  ) : isPositiveStartBalance && optionANeedsTopUp ? (
                    da ? (
                      <>
                        Din konto starter med en buffer på{' '}
                        <span className="font-semibold text-[#157A5B] dark:text-[#34D399] tabular">
                          {formattedCurrentOpening}
                        </span>
                        , men årets regninger giver et dyk i{' '}
                        <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{intraLowestMonthName}</strong>.
                        Her ser du, hvad der mangler oven i din nuværende saldo:
                      </>
                    ) : (
                      <>
                        Your account starts with a{' '}
                        <span className="font-semibold text-[#157A5B] dark:text-[#34D399] tabular">
                          {formattedCurrentOpening}
                        </span>{' '}
                        cushion, but upcoming bills dip in{' '}
                        <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{intraLowestMonthName}</strong>.
                        Here is what is needed on top of your current balance:
                      </>
                    )
                  ) : da ? (
                    'Sammenlign et engangsbeløb ved start (Startsaldo) med en fast månedlig overførsel, og vælg den løsning der passer bedst til dig.'
                  ) : (
                    'Compare putting in a one-time starting balance vs. setting up a steady monthly transfer, and pick what fits you best.'
                  )}
                </p>
              </div>

              {hasTargetReserve && (
                <div
                  className="no-print inline-flex items-center p-0.5 bg-[#EDF1F5] dark:bg-[#0F172A] border border-[#DFE5EC] dark:border-[#1E293B] rounded-md text-[11px] shrink-0"
                  role="group"
                  aria-label={da ? 'Vælg bundgrænse for beregning' : 'Select calculation floor'}
                >
                  <button
                    type="button"
                    onClick={() => setIncludeReserveInSim(false)}
                    className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                      !includeReserveInSim
                        ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                    }`}
                  >
                    {t(language, 'floorZeroLabel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludeReserveInSim(true)}
                    className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap tabular ${
                      includeReserveInSim
                        ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                    }`}
                  >
                    {t(language, 'floorReserveLabel')} (
                    {formatMoney(workspace.annualPlan.targetReserveDkk, currency, {
                      eurRate,
                      decimals: 0,
                    })}
                    )
                  </button>
                </div>
              )}
            </div>

            {/* Two Clear Side-by-Side Option Cards */}
            <div className="p-5 bg-[#F8FAFC]/60 dark:bg-[#0F172A]/60 grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
              {/* Option A: Startsaldo */}
              <div
                className={`rounded-lg border bg-[#FFFFFF] dark:bg-[#111827] p-5 flex flex-col justify-between gap-4 transition-colors ${
                  scenarioAApplied ? 'border-[#157A5B] dark:border-[#34D399]' : 'border-[#E2E8F0] dark:border-[#1E293B]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-medium text-[#475569] dark:text-[#94A3B8]">
                      {da ? 'Mulighed A · Engangsbeløb ved start' : 'Option A · One-time starting amount'}
                    </span>
                    {scenarioAApplied && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#157A5B] dark:text-[#34D399] whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" />
                        {da ? 'Dækket' : 'Covered'}
                      </span>
                    )}
                  </div>

                  <h4 className="mt-1.5 text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.015em] leading-snug">
                    {isNegativeStartBalance
                      ? da
                        ? 'Indbetal et engangsbeløb for at dække underskuddet (Startsaldo)'
                        : 'Deposit a one-time amount to clear the deficit (Starting balance)'
                      : isPositiveStartBalance && optionANeedsTopUp
                      ? da
                        ? 'Suppler din nuværende startsaldo med et engangsbeløb'
                        : 'Top up your current starting balance with a one-time deposit'
                      : da
                      ? 'Læg et startbeløb ind på kontoen (Startsaldo)'
                      : 'Put a starting amount in the account (Starting balance)'}
                  </h4>

                  <p className="mt-1.5 text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {isNegativeStartBalance ? (
                      da ? (
                        <>
                          Fordi kontoen i dag står i{' '}
                          <strong className="font-medium text-[#B42840] dark:text-[#FB7185] tabular">
                            {formattedCurrentOpening}
                          </strong>
                          , kræver det en engangsindbetaling på{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedAdditionalOpening}
                          </strong>{' '}
                          for at nulstille minusset og nå en samlet Startsaldo (Primo) på{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedRecommendedOpening}
                          </strong>
                          .
                        </>
                      ) : (
                        <>
                          Because your account currently sits at{' '}
                          <strong className="font-medium text-[#B42840] dark:text-[#FB7185] tabular">
                            {formattedCurrentOpening}
                          </strong>
                          , a one-time deposit of{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedAdditionalOpening}
                          </strong>{' '}
                          clears the deficit and brings your Starting balance to{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedRecommendedOpening}
                          </strong>
                          .
                        </>
                      )
                    ) : isPositiveStartBalance && optionANeedsTopUp ? (
                      da ? (
                        <>
                          Du har allerede{' '}
                          <strong className="font-medium text-[#157A5B] dark:text-[#34D399] tabular">
                            {formattedCurrentOpening}
                          </strong>{' '}
                          på kontoen. Lægger du yderligere{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedAdditionalOpening}
                          </strong>{' '}
                          ind (i alt{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedRecommendedOpening}
                          </strong>{' '}
                          i startsaldo), undgår kontoen minus hele året.
                        </>
                      ) : (
                        <>
                          You already have{' '}
                          <strong className="font-medium text-[#157A5B] dark:text-[#34D399] tabular">
                            {formattedCurrentOpening}
                          </strong>{' '}
                          in the account. Adding{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedAdditionalOpening}
                          </strong>{' '}
                          more (total{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedRecommendedOpening}
                          </strong>{' '}
                          starting balance) prevents any dip all year.
                        </>
                      )
                    ) : currentOpeningAlreadyCovers && isPositiveStartBalance ? (
                      da ? (
                        <>
                          Din nuværende startsaldo på{' '}
                          <strong className="font-medium text-[#157A5B] dark:text-[#34D399] tabular">
                            {formattedCurrentOpening}
                          </strong>{' '}
                          dækker allerede hele året (minimumsbehov:{' '}
                          <span className="tabular font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                            {formattedRecommendedOpening}
                          </span>
                          ). Du behøver ikke lægge ekstra ind.
                        </>
                      ) : (
                        <>
                          Your current starting balance of{' '}
                          <strong className="font-medium text-[#157A5B] dark:text-[#34D399] tabular">
                            {formattedCurrentOpening}
                          </strong>{' '}
                          already covers the full year (minimum needed:{' '}
                          <span className="tabular font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                            {formattedRecommendedOpening}
                          </span>
                          ). No extra deposit is required.
                        </>
                      )
                    ) : recommendedOpeningDkk > 0 ? (
                      da ? (
                        <>
                          Når kontoen starter på {formatMoney(0, currency, { eurRate })}, kan store regninger eller kvartalsbetalinger
                          (f.eks. i <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{zeroDipMonthName}</strong>) give et dyk.
                          Et engangsbeløb på kontoen fra start forhindrer minus, før regningerne rammer.
                        </>
                      ) : (
                        <>
                          Starting from {formatMoney(0, currency, { eurRate })} can cause a dip when large bills or quarterly payments hit
                          (like in <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{zeroDipMonthName}</strong>).
                          Adding a one-time starting amount prevents the dip before it happens.
                        </>
                      )
                    ) : da ? (
                      `Din konto går ikke i minus i løbet af året — ${formatMoney(0, currency, { eurRate })} i startsaldo er allerede nok.`
                    ) : (
                      `Your account never dips below zero across the year — a ${formatMoney(0, currency, { eurRate })} starting balance is already enough.`
                    )}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-[#EDF1F5] dark:border-[#1E293B] flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                      {isNegativeStartBalance || (isPositiveStartBalance && optionANeedsTopUp)
                        ? da
                          ? 'Ekstra indbetaling ved start'
                          : 'Additional deposit needed'
                        : da
                        ? 'Foreslået startbeløb (én gang)'
                        : 'Suggested starting amount (once)'}
                    </span>
                    <span className="text-[19px] font-semibold tracking-tight tabular text-[#0F172A] dark:text-[#F1F5F9]">
                      {isNegativeStartBalance || (isPositiveStartBalance && optionANeedsTopUp)
                        ? `+${formattedAdditionalOpening}`
                        : formattedRecommendedOpening}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
                    <span>
                      {da ? 'Ny Startsaldo (Primo):' : 'New Starting balance:'}{' '}
                      <strong className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {formatMoney(scenarioATargetOpeningDkk, currency, { eurRate })}
                      </strong>
                    </span>
                    <span>
                      {da ? 'Tilbage i dec:' : 'Left in Dec:'}{' '}
                      <strong className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {formatMoney(scenarioAYearEndDkk, currency, { eurRate })}
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={scenarioAApplied}
                    onClick={handleApplyOpeningScenario}
                    className={`no-print w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      scenarioAApplied
                        ? 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#157A5B] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E] cursor-default'
                        : 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]'
                    }`}
                  >
                    {scenarioAApplied && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>
                      {scenarioAApplied
                        ? currentOpeningDkk > recommendedOpeningDkk + 0.5
                          ? da
                            ? 'Allerede dækket af nuværende saldo'
                            : 'Already covered by current balance'
                          : da
                          ? 'Startsaldo er anvendt'
                          : 'Starting balance applied'
                        : isNegativeStartBalance || (isPositiveStartBalance && optionANeedsTopUp)
                        ? da
                          ? `Tilføj ${formattedAdditionalOpening} (ny startsaldo ${formattedRecommendedOpening})`
                          : `Add ${formattedAdditionalOpening} (new start ${formattedRecommendedOpening})`
                        : da
                        ? `Brug ${formattedRecommendedOpening} som startsaldo`
                        : `Apply ${formattedRecommendedOpening} starting balance`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Option B: Fast månedlig overførsel */}
              <div
                className={`rounded-lg border bg-[#FFFFFF] dark:bg-[#111827] p-5 flex flex-col justify-between gap-4 transition-colors ${
                  scenarioBApplied && !scenarioAApplied
                    ? 'border-[#157A5B] dark:border-[#34D399]'
                    : 'border-[#E2E8F0] dark:border-[#1E293B]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-medium text-[#475569] dark:text-[#94A3B8]">
                      {isNegativeStartBalance
                        ? da
                          ? 'Mulighed B · Behold nuværende saldo & indhent månedligt'
                          : 'Option B · Keep current balance & recover monthly'
                        : da
                        ? 'Mulighed B · Ingen ekstra engangsindbetaling i dag'
                        : 'Option B · No upfront cash needed today'}
                    </span>
                    {scenarioBApplied && !scenarioAApplied && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#157A5B] dark:text-[#34D399] whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" />
                        {da ? 'Valgt' : 'Active'}
                      </span>
                    )}
                  </div>

                  <h4 className="mt-1.5 text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.015em] leading-snug">
                    {da
                      ? 'Overfør et fast beløb hver måned (Månedlig overførsel)'
                      : 'Transfer a fixed amount every month (Monthly transfer)'}
                  </h4>

                  <p className="mt-1.5 text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {isNegativeStartBalance && scenarioBDisplayTransferDkk > 0 ? (
                      da ? (
                        <>
                          Har du ikke et engangsbeløb i dag, dækker en fast månedlig overførsel på{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedScenarioBTransfer}/md.
                          </strong>{' '}
                          både dit nuværende underskud ({formattedCurrentOpening}) og årets regninger fra første måned.
                        </>
                      ) : (
                        <>
                          If you cannot deposit a lump sum today, transferring{' '}
                          <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formattedScenarioBTransfer}/mo
                          </strong>{' '}
                          covers both your current deficit ({formattedCurrentOpening}) and upcoming bills starting month one.
                        </>
                      )
                    ) : scenarioBDisplayTransferDkk > 0 ? (
                      da ? (
                        'Har du ikke ekstra likviditet at indbetale i dag, opbygger en fast månedlig overførsel en stabil buffer måned for måned, så større regninger ikke giver overtræk.'
                      ) : (
                        'If you do not have extra cash to deposit today, a fixed monthly transfer builds a steady buffer month by month so larger bills do not cause overdrafts.'
                      )
                    ) : da ? (
                      'Dit budget hænger allerede sammen — du behøver ikke overføre ekstra hver måned.'
                    ) : (
                      'Your budget already balances — no extra monthly transfer is needed.'
                    )}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-[#EDF1F5] dark:border-[#1E293B] flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                      {da ? 'Foreslået beløb hver måned' : 'Suggested amount each month'}
                    </span>
                    <span className="text-[19px] font-semibold tracking-tight tabular text-[#0F172A] dark:text-[#F1F5F9]">
                      {formattedScenarioBTransfer}
                      <span className="text-[12.5px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                        /{da ? 'md.' : 'mo'}
                      </span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
                    <span>
                      {da ? 'Startsaldo:' : 'Starting balance:'}{' '}
                      <strong
                        className={`font-medium ${
                          scenarioBBaseOpeningDkk < -0.5
                            ? 'text-[#B42840] dark:text-[#FB7185]'
                            : scenarioBBaseOpeningDkk > 0.5
                            ? 'text-[#157A5B] dark:text-[#34D399]'
                            : 'text-[#334155] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {formatMoney(scenarioBBaseOpeningDkk, currency, { eurRate })}
                      </strong>
                    </span>
                    <span>
                      {da ? 'Tilbage i dec:' : 'Left in Dec:'}{' '}
                      <strong className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {formatMoney(scenarioBYearEndDkk, currency, { eurRate })}
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={scenarioBApplied}
                    onClick={handleApplyMonthlyScenario}
                    className={`no-print w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      scenarioBApplied
                        ? 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#157A5B] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E] cursor-default'
                        : 'border border-[#172A3A] dark:border-[#94A3B8] bg-[#FFFFFF] dark:bg-[#111827] text-[#172A3A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                    }`}
                  >
                    {scenarioBApplied && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>
                      {scenarioBApplied
                        ? da
                          ? 'Månedlig overførsel er anvendt'
                          : 'Monthly transfer applied'
                        : da
                        ? `Brug ${formattedScenarioBTransfer}/md. i overførsel`
                        : `Apply ${formattedScenarioBTransfer}/mo transfer`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 12-Month Cumulative Balance & Intra-Month Trough Strip */}
      <div className="border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] px-5 py-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
          <span>
            <strong className="font-medium text-[#475569] dark:text-[#94A3B8]">
              {useBudgetAccountMetrics
                ? da
                  ? 'Budgetkonto (Ultimo)'
                  : 'Budget account (Month-end)'
                : usePlainLabels
                ? t(language, 'plainMonthEndRemainingLabel')
                : `${t(language, 'rowSaldoIAlt')} (Ultimo)`}
            </strong>{' '}
            {useBudgetAccountMetrics
              ? da
                ? 'pr. måned — viser hvordan fast overførsel dækker spidsmåneder uden minus'
                : 'per month — shows how your fixed transfer covers peak months without dipping below zero'
              : usePlainLabels
              ? da
                ? 'pr. måned — se hurtigt om nogen måneder går i minus'
                : 'per month — quickly check if any month dips into minus'
              : da
              ? 'pr. måned — klik eller hold over en måned for 1. bankdag, 15. og Ultimo'
              : 'per month — hover any month for 1st day, 15th, and month-end checkpoints'}
          </span>
          <span>
            {usePlainLabels
              ? da
                ? 'Min = Laveste saldo midt i måneden'
                : 'Low = Lowest balance during the month'
              : da
              ? 'Min = Laveste saldo i måneden (tjek 1. bankdag, 15. og Ultimo)'
              : 'Low = Lowest intra-month balance (1st day, 15th & Ultimo)'}
          </span>
        </div>

        <div className="grid grid-cols-12 gap-1.5 min-w-[720px] print-strip">
          {summary.months.map((mRow) => {
            const monthEndVal = useBudgetAccountMetrics
              ? mRow.budgetAccountEndDkk
              : mRow.saldoIAltDkk;
            const monthMinVal = useBudgetAccountMetrics
              ? mRow.budgetAccountMinDkk
              : mRow.intraMonthMinBalanceDkk;
            const monthMinStage = useBudgetAccountMetrics
              ? mRow.budgetAccountMinStage
              : mRow.intraMonthMinStage;
            const monthFirstDayVal = useBudgetAccountMetrics
              ? mRow.budgetAccountFirstDayDkk
              : mRow.firstDayBalanceDkk;
            const monthMidVal = useBudgetAccountMetrics
              ? mRow.budgetAccountMidMonthDkk
              : mRow.midMonthBalanceDkk;

            const isLowest = mRow.monthIndex === displayIntraLowestMonthIdx;
            const hasIntraDip = monthMinVal < monthEndVal - 1;
            const effectiveStatus =
              monthMinVal < 0 || monthEndVal < 0
                ? 'deficit'
                : (!useBudgetAccountMetrics && mRow.intraMonthWarning !== 'none') ||
                  monthMinVal < workspace.annualPlan.targetReserveDkk ||
                  monthEndVal < workspace.annualPlan.targetReserveDkk
                ? 'below_target'
                : 'balanced';
            const barColor =
              effectiveStatus === 'deficit'
                ? 'bg-[#BE123C]'
                : effectiveStatus === 'below_target'
                ? 'bg-[#B45309]'
                : 'bg-[#059669]';
            const valueColor =
              monthEndVal < 0
                ? 'text-[#BE123C] dark:text-[#FB7185]'
                : monthEndVal < workspace.annualPlan.targetReserveDkk
                ? 'text-[#B45309] dark:text-[#FBBF24]'
                : 'text-[#0F172A] dark:text-[#F1F5F9]';

            const tooltipText = [
              monthFulls[mRow.monthIndex],
              `${
                useBudgetAccountMetrics
                  ? da
                    ? 'Budgetkonto (Ultimo)'
                    : 'Budget account (Ultimo)'
                  : `${t(language, 'rowSaldoIAlt')} (Ultimo)`
              }: ${formatMoney(monthEndVal, currency, { eurRate })}`,
              `${t(language, 'intraMonthLowestLabel')} (${getPaymentTimingShortLabel(
                monthMinStage,
                language
              )}): ${formatMoney(monthMinVal, currency, { eurRate })}`,
              `${da ? '1. bankdag' : '1st day'}: ${formatMoney(
                monthFirstDayVal,
                currency,
                { eurRate }
              )}`,
              `${da ? '15. i md.' : '15th'}: ${formatMoney(monthMidVal, currency, {
                eurRate,
              })}`,
              ...(summary.totalIncomeDkk > 0
                ? [
                    `${da ? 'Tilbage på lønkonto' : 'Remaining on salary acct'}: ${formatMoney(
                      useBudgetAccountMetrics
                        ? mRow.disposableSalaryDkk
                        : mRow.projectedDisposableSalaryDkk,
                      currency,
                      { eurRate }
                    )}`,
                  ]
                : []),
            ].join(' · ');

            return (
              <div
                key={mRow.monthIndex}
                title={tooltipText}
                className={`bg-[#FFFFFF] dark:bg-[#111827] border rounded overflow-hidden ${
                  isLowest ? 'border-[#94A3B8] dark:border-[#475569]' : 'border-[#E2E8F0] dark:border-[#1E293B]'
                }`}
              >
                <div className={`h-[3px] w-full ${barColor}`} />
                <div className="px-1 py-1.5 text-center">
                  <div className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] tracking-[0.02em]">
                    {monthShorts[mRow.monthIndex]}
                  </div>
                  <div className={`text-[11px] font-semibold tabular mt-0.5 ${valueColor}`}>
                    {formatStripNum(monthEndVal, currency, eurRate)}
                  </div>
                  {hasIntraDip && (
                    <div
                      className={`text-[9.5px] tabular mt-0.5 ${
                        monthMinVal < 0
                          ? 'text-[#BE123C] dark:text-[#FB7185] font-medium'
                          : !useBudgetAccountMetrics && mRow.intraMonthWarning !== 'none'
                          ? 'text-[#B45309] dark:text-[#FBBF24]'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {da ? 'Min' : 'Low'} {formatStripNum(monthMinVal, currency, eurRate)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
