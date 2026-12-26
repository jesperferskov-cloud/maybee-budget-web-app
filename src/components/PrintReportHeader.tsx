import React, { useMemo } from 'react';
import {
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../types/budget';
import {
  computeWorkspaceAnnualSummary,
  getDefaultAnnualBasis,
} from '../utils/annualCalculations';
import { DerivedMetrics, isVatAndTaxEnabled } from '../utils/calculations';
import { formatMoney } from '../utils/format';
import { getModeLabel, t } from '../utils/i18n';

interface PrintReportHeaderProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  metrics: DerivedMetrics;
  currency: CurrencyCode;
  eurRate: number;
}

export const PrintReportHeader: React.FC<PrintReportHeaderProps> = ({
  workspace,
  language,
  metrics,
  currency,
  eurRate,
}) => {
  const da = language === 'da';
  const showVatTax = isVatAndTaxEnabled(workspace);

  const annualSummary = useMemo(
    () =>
      computeWorkspaceAnnualSummary(
        workspace,
        getDefaultAnnualBasis(workspace)
      ),
    [workspace]
  );

  const fmt = (val: number, opts?: { signed?: boolean }) =>
    formatMoney(val, currency, { eurRate, ...opts });

  const todayFormatted = new Date().toLocaleDateString(da ? 'da-DK' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const balanceStatusLabel =
    annualSummary.annualStatus === 'deficit'
      ? `${t(language, 'statusDeficit')} (${annualSummary.deficitMonthsCount} ${
          da ? 'mdr.' : 'mo'
        })`
      : annualSummary.annualStatus === 'below_target'
      ? t(language, 'statusBelowTarget')
      : annualSummary.annualStatus === 'surplus'
      ? `${t(language, 'statusBalanced')} · ${t(language, 'statusSurplus')}`
      : t(language, 'statusBalanced');

  return (
    <header className="hidden print-only mb-4 pb-3 border-b-2 border-[#0F172A]">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          >
            <rect
              x="1.5"
              y="1.5"
              width="17"
              height="17"
              rx="4"
              stroke="#0F172A"
              strokeWidth="1.5"
            />
            <line x1="6" y1="6.5" x2="14" y2="6.5" stroke="#0F172A" strokeWidth="1.5" />
            <line x1="6" y1="10" x2="11.5" y2="10" stroke="#4338CA" strokeWidth="1.5" />
            <line x1="6" y1="13.5" x2="14" y2="13.5" stroke="#059669" strokeWidth="1.5" />
          </svg>
          <div>
            <div className="text-[10px] font-medium text-[#475569] tracking-[0.02em]">
              <span className="font-semibold text-[#0F172A]">maybee budget</span> ·{' '}
              {da ? 'Budgetrapport' : 'Financial Report'} ·{' '}
              {getModeLabel(workspace.mode, language)} · {balanceStatusLabel}
            </div>
            <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[#0F172A] leading-tight mt-0.5">
              {workspace.workspaceName}
            </h1>
            <p className="text-[10.5px] text-[#475569] mt-0.5">
              {workspace.entitySubtitle}
            </p>
          </div>
        </div>

        <div className="text-right text-[10.5px] text-[#475569] tabular shrink-0">
          <div className="font-semibold text-[#0F172A]">
            {da ? 'Budget år' : 'Budget year'} {workspace.annualPlan.year}
          </div>
          <div className="mt-0.5">
            {da ? 'Udskrevet' : 'Printed'}: {todayFormatted}
          </div>
          <div className="mt-0.5">
            {da ? 'Valuta' : 'Currency'}: {currency} (1 EUR = {eurRate.toFixed(2)} DKK)
          </div>
        </div>
      </div>

      {/* Key Annual Balances Strip */}
      <div className="mt-3 pt-2.5 border-t border-[#CBD5E1] grid grid-cols-4 gap-4 tabular">
        <div>
          <div className="text-[9.5px] font-medium text-[#64748B] uppercase tracking-[0.04em]">
            {da ? 'Indtægter + Overførsel (År)' : 'Income + Transfers (Year)'}
          </div>
          <div className="text-[13px] font-semibold text-[#059669] mt-0.5">
            {fmt(annualSummary.totalIncomeDkk + annualSummary.totalTransferDkk)}
          </div>
        </div>

        <div>
          <div className="text-[9.5px] font-medium text-[#64748B] uppercase tracking-[0.04em]">
            {t(language, 'rowBudgetudgift')} ({t(language, 'fullYearCol')})
          </div>
          <div className="text-[13px] font-semibold text-[#0F172A] mt-0.5">
            {fmt(annualSummary.totalBudgetExpenseDkk)}
          </div>
        </div>

        <div>
          <div className="text-[9.5px] font-medium text-[#64748B] uppercase tracking-[0.04em]">
            {t(language, 'yearEndBalanceLabel')}
          </div>
          <div
            className={`text-[13px] font-semibold mt-0.5 ${
              annualSummary.yearEndBalanceDkk >= 0 ? 'text-[#059669]' : 'text-[#BE123C]'
            }`}
          >
            {fmt(annualSummary.yearEndBalanceDkk)}
          </div>
        </div>

        <div>
          <div className="text-[9.5px] font-medium text-[#64748B] uppercase tracking-[0.04em]">
            {t(language, 'suggestedTransferLabel')}
          </div>
          <div className="text-[13px] font-semibold text-[#4338CA] mt-0.5">
            {fmt(annualSummary.suggestedMonthlyTransferDkk)}
          </div>
        </div>
      </div>

      {/* Danish VAT & Tax Figures Strip (Only when enabled) */}
      {showVatTax && (
        <div className="mt-2.5 pt-2 border-t border-[#E2E8F0] grid grid-cols-4 gap-4 tabular text-[10.5px]">
          <div>
            <span className="text-[#64748B]">{t(language, 'outputVatLabel')}: </span>
            <strong className="text-[#0F172A]">
              {fmt(annualSummary.totalOutputVatDkk)}
            </strong>
          </div>
          <div>
            <span className="text-[#64748B]">{t(language, 'inputVatLabel')}: </span>
            <strong className="text-[#059669]">
              {fmt(annualSummary.totalInputVatDkk)}
            </strong>
          </div>
          <div>
            <span className="text-[#64748B]">{t(language, 'kpiVatPosition')}: </span>
            <strong className="text-[#4338CA]">
              {fmt(annualSummary.totalNetVatDkk, { signed: true })}
            </strong>
          </div>
          <div>
            <span className="text-[#64748B]">{t(language, 'kpiEstTaxReserve')}: </span>
            <strong className="text-[#0F172A]">
              {fmt(metrics.estimatedTaxProvisionDkk)}
            </strong>
          </div>
        </div>
      )}
    </header>
  );
};
