import React, { useMemo, useState } from 'react';
import { resolveWorkspaceYear } from '../../data/seedData';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../../types/budget';
import {
  computeWorkspaceAnnualSummary,
  getDefaultAnnualBasis,
} from '../../utils/annualCalculations';
import { formatMoney } from '../../utils/format';
import {
  getMonthFullNames,
  getMonthShortNames,
  getPaymentTimingShortLabel,
} from '../../utils/i18n';

interface CashflowChartWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
}

export const CashflowChartWidget: React.FC<CashflowChartWidgetProps> = ({
  workspace,
  language = 'da',
  currency,
  eurRate,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showBalanceLine, setShowBalanceLine] = useState(true);

  const monthShorts = getMonthShortNames(language);
  const monthFulls = getMonthFullNames(language);
  const da = language === 'da';

  const summary = useMemo(
    () =>
      computeWorkspaceAnnualSummary(
        workspace,
        getDefaultAnnualBasis(workspace)
      ),
    [workspace]
  );

  const series = useMemo(
    () =>
      summary.months.map((m) => ({
        month: monthShorts[m.monthIndex],
        fullMonth: monthFulls[m.monthIndex],
        inflowDkk: m.incomeDkk + m.transferDkk,
        expenseDkk: m.budgetExpenseDkk,
        netDkk: m.saldoMaanedDkk,
        rawCumulativeDkk: m.saldoIAltDkk,
        intraMonthMinDkk: m.intraMonthMinBalanceDkk,
        intraMonthMinStage: m.intraMonthMinStage,
      })),
    [summary.months, monthShorts, monthFulls]
  );

  const { minValue, maxValue } = useMemo(() => {
    const allPositiveValues = series.flatMap((s) =>
      showBalanceLine
        ? [s.inflowDkk, s.expenseDkk, s.rawCumulativeDkk]
        : [s.inflowDkk, s.expenseDkk]
    );
    const rawMax = Math.max(1, ...allPositiveValues);
    const maxMag = Math.pow(10, Math.floor(Math.log10(rawMax)));
    const niceMax = Math.ceil((rawMax * 1.12) / maxMag) * maxMag;

    const rawMin = showBalanceLine
      ? Math.min(0, ...series.map((s) => s.rawCumulativeDkk))
      : 0;
    let niceMin = 0;
    if (rawMin < 0) {
      const absMin = Math.abs(rawMin);
      const minMag = Math.pow(10, Math.floor(Math.log10(absMin)));
      niceMin = -Math.ceil((absMin * 1.15) / minMag) * minMag;
    }

    return { minValue: niceMin, maxValue: niceMax };
  }, [series, showBalanceLine]);

  const activePoint =
    hoveredIdx !== null
      ? series[hoveredIdx]
      : series[summary.intraMonthLowestMonthIndex] ?? series[0];

  const chartHeight = 216;
  const chartTopPad = 16;
  const chartBottomPad = 28;
  const plotHeight = chartHeight - chartTopPad - chartBottomPad;
  const valueRange = Math.max(1, maxValue - minValue);

  const yPos = (val: number) =>
    chartTopPad + ((maxValue - val) / valueRange) * plotHeight;
  const zeroY = yPos(0);

  const gridTicks = useMemo(() => {
    const rawTicks =
      minValue < 0
        ? [minValue, 0, Math.round(maxValue * 0.5), maxValue]
        : [0, Math.round(maxValue * 0.33), Math.round(maxValue * 0.66), maxValue];
    return Array.from(new Set(rawTicks));
  }, [minValue, maxValue]);

  const showIntraInHeader =
    Math.abs(activePoint.intraMonthMinDkk - activePoint.rawCumulativeDkk) >= 1 ||
    activePoint.intraMonthMinDkk < 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] tabular">
          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {activePoint.fullMonth} {resolveWorkspaceYear(workspace)}
          </span>
          <span className="text-[#475569] dark:text-[#94A3B8]">
            {da ? 'Indgang' : 'Inflow'}{' '}
            <strong className="font-semibold text-[#059669] dark:text-[#34D399]">
              {formatMoney(activePoint.inflowDkk, currency, { eurRate, decimals: 0 })}
            </strong>
          </span>
          <span className="text-[#475569] dark:text-[#94A3B8]">
            {da ? 'Udgift' : 'Expense'}{' '}
            <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {formatMoney(activePoint.expenseDkk, currency, { eurRate, decimals: 0 })}
            </strong>
          </span>
          <span className="text-[#475569] dark:text-[#94A3B8]">
            {da ? 'Saldo md.' : 'Monthly net'}{' '}
            <strong
              className={`font-semibold ${
                activePoint.netDkk >= 0 ? 'text-[#4338CA] dark:text-[#93A8E8]' : 'text-[#BE123C] dark:text-[#FB7185]'
              }`}
            >
              {formatMoney(activePoint.netDkk, currency, {
                eurRate,
                signed: true,
                decimals: 0,
              })}
            </strong>
          </span>
          <span className="text-[#475569] dark:text-[#94A3B8]">
            {da ? 'Saldo i alt (Ultimo)' : 'Cumulative (Ultimo)'}{' '}
            <strong
              className={`font-semibold ${
                activePoint.rawCumulativeDkk < 0 ? 'text-[#BE123C] dark:text-[#FB7185]' : 'text-[#0F172A] dark:text-[#F1F5F9]'
              }`}
            >
              {formatMoney(activePoint.rawCumulativeDkk, currency, {
                eurRate,
                decimals: 0,
              })}
            </strong>
          </span>
          {showIntraInHeader && (
            <span className="text-[#475569] dark:text-[#94A3B8]">
              {da ? 'Laveste i md.' : 'Intra-month low'} (
              {getPaymentTimingShortLabel(activePoint.intraMonthMinStage, language)}){' '}
              <strong
                className={`font-semibold ${
                  activePoint.intraMonthMinDkk < 0
                    ? 'text-[#BE123C] dark:text-[#FB7185]'
                    : 'text-[#B45309] dark:text-[#FBBF24]'
                }`}
              >
                {formatMoney(activePoint.intraMonthMinDkk, currency, {
                  eurRate,
                  decimals: 0,
                })}
              </strong>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowBalanceLine((prev) => !prev)}
          className="no-print text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap"
        >
          {showBalanceLine
            ? da
              ? 'Skjul saldo i alt-linje'
              : 'Hide cumulative line'
            : da
            ? 'Vis saldo i alt-linje'
            : 'Show cumulative line'}
        </button>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 640 ${chartHeight}`}
          className="w-full h-[216px] block"
          role="img"
          aria-label={
            da
              ? '12-måneders oversigt over indtægter, budgetudgifter og akkumuleret saldo i alt'
              : '12-month income, budgeted expense, and cumulative month-end balance chart'
          }
        >
          {gridTicks.map((tick, tickIdx) => {
            const y = yPos(tick);
            const isZero = tick === 0;
            return (
              <g key={`tick-${tickIdx}-${tick}`}>
                <line
                  x1={68}
                  x2={630}
                  y1={y}
                  y2={y}
                  className={
                    isZero && minValue < 0
                      ? 'stroke-[#94A3B8] dark:stroke-[#475569]'
                      : 'stroke-[#E2E8F0] dark:stroke-[#1E293B]'
                  }
                  strokeWidth={isZero && minValue < 0 ? 1.25 : 1}
                />
                <text
                  x={60}
                  y={y + 4}
                  textAnchor="end"
                  className={`text-[10px] tabular ${
                    tick < 0
                      ? 'fill-[#BE123C] dark:fill-[#FB7185]'
                      : 'fill-[#64748B] dark:fill-[#94A3B8]'
                  }`}
                >
                  {formatMoney(tick, currency, { eurRate, compact: true, decimals: 0 })}
                </text>
              </g>
            );
          })}

          {series.map((point, idx) => {
            const slotWidth = (630 - 76) / series.length;
            const centerX = 76 + slotWidth * idx + slotWidth / 2;
            const barWidth = Math.min(14, slotWidth * 0.32);
            const gap = 3;

            const inflowTop = yPos(point.inflowDkk);
            const expenseTop = yPos(point.expenseDkk);
            const inflowH = Math.max(1.5, zeroY - inflowTop);
            const expenseH = Math.max(1.5, zeroY - expenseTop);
            const isHovered = hoveredIdx === idx;
            const isDeficit =
              point.rawCumulativeDkk < 0 || point.intraMonthMinDkk < 0;

            return (
              <g
                key={point.month}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={76 + slotWidth * idx + 2}
                  y={chartTopPad - 4}
                  width={slotWidth - 4}
                  height={plotHeight + 8}
                  rx={3}
                  className={
                    isHovered
                      ? 'fill-[#F1F5F9] dark:fill-[#1E293B]/60'
                      : 'fill-transparent'
                  }
                />

                <rect
                  x={centerX - barWidth - gap / 2}
                  y={zeroY - inflowH}
                  width={barWidth}
                  height={inflowH}
                  rx={1.5}
                  className="fill-[#059669] dark:fill-[#34D399]"
                  opacity={isHovered ? 1 : 0.85}
                />

                <rect
                  x={centerX + gap / 2}
                  y={zeroY - expenseH}
                  width={barWidth}
                  height={expenseH}
                  rx={1.5}
                  className={
                    isDeficit
                      ? 'fill-[#BE123C] dark:fill-[#FB7185]'
                      : 'fill-[#0F172A] dark:fill-[#CBD5E1]'
                  }
                  opacity={isHovered ? 1 : 0.85}
                />

                <text
                  x={centerX}
                  y={chartHeight - 8}
                  textAnchor="middle"
                  className={`text-[10.5px] ${
                    isHovered
                      ? 'fill-[#0F172A] dark:fill-[#F1F5F9] font-semibold'
                      : isDeficit
                      ? 'fill-[#BE123C] dark:fill-[#FB7185] font-medium'
                      : 'fill-[#64748B] dark:fill-[#94A3B8] font-normal'
                  }`}
                >
                  {point.month}
                </text>
              </g>
            );
          })}

          {showBalanceLine && (
            <polyline
              fill="none"
              className="stroke-[#4338CA] dark:stroke-[#93A8E8]"
              strokeWidth={1.75}
              strokeDasharray="4 3"
              points={series
                .map((point, idx) => {
                  const slotWidth = (630 - 76) / series.length;
                  const centerX = 76 + slotWidth * idx + slotWidth / 2;
                  return `${centerX},${yPos(point.rawCumulativeDkk)}`;
                })
                .join(' ')}
            />
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#059669] dark:bg-[#34D399] inline-block" />
          {da ? 'Indtægt + Overførsel' : 'Income + Transfer'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#0F172A] dark:bg-[#CBD5E1] inline-block" />
          {da ? 'Budgetudgift' : 'Budgeted Expense'}
        </span>
        {showBalanceLine && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t border-dashed border-[#4338CA] dark:border-[#93A8E8] inline-block" />
            {da ? 'Saldo i alt (Ultimo)' : 'Cumulative Balance (Ultimo)'}
          </span>
        )}
      </div>
    </div>
  );
};
