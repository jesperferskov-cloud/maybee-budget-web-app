import React from 'react';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../../types/budget';
import { resolveWorkspacePeriodLabel } from '../../data/seedData';
import { DerivedMetrics } from '../../utils/calculations';
import { formatMoney, formatPercent } from '../../utils/format';

interface KpiStripWidgetProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  metrics: DerivedMetrics;
  currency: CurrencyCode;
  eurRate: number;
}

interface KpiItem {
  label: string;
  value: string;
  detail: string;
  tone?: 'neutral' | 'emerald' | 'indigo' | 'amber' | 'rose';
}

export const KpiStripWidget: React.FC<KpiStripWidgetProps> = ({
  workspace,
  language,
  metrics,
  currency,
  eurRate,
}) => {
  const fmt = (val: number, opts?: { signed?: boolean; compact?: boolean; decimals?: number }) =>
    formatMoney(val, currency, { eurRate, ...opts });

  const da = language === 'da';

  let items: KpiItem[] = [];

  if (workspace.mode === 'personal') {
    const fixedShare =
      metrics.totalIncomeDkk > 0
        ? (metrics.totalFixedCostsDkk / metrics.totalIncomeDkk) * 100
        : 0;
    const variableShare =
      metrics.totalIncomeDkk > 0
        ? (metrics.totalVariableCostsDkk / metrics.totalIncomeDkk) * 100
        : 0;

    items = [
      {
        label: da ? 'Månedlig nettoindkomst' : 'Monthly Net Income',
        value: fmt(metrics.totalIncomeDkk),
        detail: `${resolveWorkspacePeriodLabel(workspace)} · ${da ? 'Efter skat' : 'Post-tax'}`,
        tone: 'neutral',
      },
      {
        label: da ? 'Faste udgifter' : 'Fixed Costs',
        value: fmt(metrics.totalFixedCostsDkk),
        detail: `${formatPercent(fixedShare, 1, language)} ${da ? 'af nettoindkomst' : 'of net income'}`,
        tone: 'neutral',
      },
      {
        label: da ? 'Variabelt forbrug' : 'Variable Spend',
        value: fmt(metrics.totalVariableCostsDkk),
        detail: `${formatPercent(variableShare, 1, language)} ${da ? 'af netto' : 'of net'} · ${formatPercent(metrics.budgetUtilizationPct, 0, language)} ${da ? 'budget brugt' : 'budget used'}`,
        tone: metrics.budgetUtilizationPct > 95 ? 'amber' : 'neutral',
      },
      {
        label: da ? 'Opsparingsrate' : 'Savings Rate',
        value: formatPercent(metrics.savingsRatePct, 1, language),
        detail: `${fmt(metrics.totalSavingsDkk)} ${da ? 'opsparet' : 'allocated'} · ${fmt(metrics.freeCashflowAfterSavingsDkk, { signed: true })} ${da ? 'fri' : 'free'}`,
        tone: metrics.savingsRatePct >= 20 ? 'emerald' : 'indigo',
      },
    ];
  } else {
    const runwayDisplay =
      metrics.netRunwayMonths === null
        ? da
          ? 'Cashflow-positiv'
          : 'Cashflow Positive'
        : `${metrics.netRunwayMonths.toFixed(1)} ${da ? 'mdr.' : 'months'}`;
    const isReceivable = metrics.netVatBalanceDkk < 0;

    items = [
      {
        label: da ? 'Likviditet & Runway' : 'Liquid Cash & Runway',
        value: fmt(workspace.cashBalanceDkk),
        detail:
          metrics.netRunwayMonths === null
            ? `${runwayDisplay} · ${metrics.grossRunwayMonths.toFixed(1)} ${da ? 'mdr. brutto' : 'mo gross'}`
            : `${runwayDisplay} ${da ? 'netto' : 'net'} · ${metrics.grossRunwayMonths.toFixed(1)} ${da ? 'mdr. brutto' : 'mo gross'}`,
        tone:
          metrics.netRunwayMonths === null || metrics.netRunwayMonths >= 12
            ? 'emerald'
            : metrics.netRunwayMonths >= 6
            ? 'amber'
            : 'rose',
      },
      {
        label: da ? 'Månedlig omsætning (ekskl. moms)' : 'Monthly Revenue (excl. VAT)',
        value: fmt(metrics.totalIncomeDkk),
        detail: `${fmt(metrics.netOperatingCashflowDkk, { signed: true })} ${da ? 'netto cashflow' : 'net monthly cashflow'}`,
        tone: metrics.netOperatingCashflowDkk >= 0 ? 'emerald' : 'neutral',
      },
      {
        label: da ? 'Drift & Løn (OpEx)' : 'OpEx & Payroll',
        value: fmt(metrics.totalOutflowDkk),
        detail: `${fmt(metrics.totalPayrollDkk)} ${da ? 'løn' : 'payroll'} (${workspace.payroll.length} FTE) · ${fmt(metrics.totalExpensesExclPayrollDkk)} OpEx`,
        tone: 'neutral',
      },
      {
        label: isReceivable
          ? da
            ? 'Moms til gode (DK)'
            : 'VAT Receivable (DK)'
          : da
          ? 'Moms skyldig (25%)'
          : 'VAT Payable (25%)',
        value: fmt(Math.abs(metrics.netVatBalanceDkk)),
        detail: isReceivable
          ? da
            ? 'Til gode hos Skattestyrelsen'
            : 'Receivable from SKAT'
          : `${da ? 'Frist' : 'Due'} ${workspace.vatNextDueDate} · ${fmt(workspace.vatReserveAllocatedDkk)} ${da ? 'reserveret' : 'reserved'}`,
        tone: isReceivable ? 'emerald' : metrics.vatCoveragePct >= 100 ? 'indigo' : 'amber',
      },
    ];
  }

  const toneClass = (tone?: KpiItem['tone']) => {
    switch (tone) {
      case 'emerald':
        return 'text-[#059669] dark:text-[#34D399]';
      case 'indigo':
        return 'text-[#4338CA] dark:text-[#93A8E8]';
      case 'amber':
        return 'text-[#B45309] dark:text-[#FBBF24]';
      case 'rose':
        return 'text-[#BE123C] dark:text-[#FB7185]';
      default:
        return 'text-[#64748B] dark:text-[#94A3B8]';
    }
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
      {items.map((item) => (
        <div key={item.label} className="px-5 py-4 min-w-0">
          <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">{item.label}</div>
          <div className="mt-1.5 text-[22px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] tabular leading-tight truncate">
            {item.value}
          </div>
          <div className={`mt-1.5 text-[12px] tabular truncate ${toneClass(item.tone)}`}>
            {item.detail}
          </div>
        </div>
      ))}
    </div>
  );
};
