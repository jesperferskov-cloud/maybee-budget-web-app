import React, { useState } from 'react';
import { Check, Compass, Pencil, RotateCcw } from 'lucide-react';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../../types/budget';
import { DerivedMetrics } from '../../utils/calculations';
import { convertFromDkk, convertToDkk, formatMoney } from '../../utils/format';
import { t } from '../../utils/i18n';

interface RunwaySimulatorWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  metrics: DerivedMetrics;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateCashBalance: (newBalanceDkk: number) => void;
  onOpenAssistant?: () => void;
}

export const RunwaySimulatorWidget: React.FC<RunwaySimulatorWidgetProps> = ({
  workspace,
  language = 'da',
  metrics,
  currency,
  eurRate,
  onUpdateCashBalance,
  onOpenAssistant,
}) => {
  const da = language === 'da';
  const [editingCash, setEditingCash] = useState(false);
  const [cashInput, setCashInput] = useState('');
  const [revenueDeltaPct, setRevenueDeltaPct] = useState(0);
  const [opexDeltaPct, setOpexDeltaPct] = useState(0);

  const simulatedIncomeDkk = Math.round(metrics.totalIncomeDkk * (1 + revenueDeltaPct / 100));
  const simulatedOutflowDkk = Math.round(metrics.totalOutflowDkk * (1 + opexDeltaPct / 100));
  const simulatedNetFlowDkk = simulatedIncomeDkk - simulatedOutflowDkk;
  const simulatedMonthlyBurn = simulatedOutflowDkk - simulatedIncomeDkk;

  const simulatedRunway =
    simulatedMonthlyBurn > 0 ? workspace.cashBalanceDkk / simulatedMonthlyBurn : null;

  const startCashEdit = () => {
    setCashInput(
      String(Math.round(convertFromDkk(workspace.cashBalanceDkk, currency, eurRate)))
    );
    setEditingCash(true);
  };

  const commitCashEdit = () => {
    const parsed = parseFloat(cashInput.replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onUpdateCashBalance(Math.round(convertToDkk(parsed, currency, eurRate)));
    }
    setEditingCash(false);
  };

  const isModified = revenueDeltaPct !== 0 || opexDeltaPct !== 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            {da ? 'Forventet netto runway' : 'Projected Net Runway'}
          </div>
          <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-[#0F172A] dark:text-[#F1F5F9] tabular">
            {simulatedRunway === null
              ? da
                ? 'Cashflow-positiv'
                : 'Cashflow Positive'
              : `${simulatedRunway.toFixed(1)} ${da ? 'mdr.' : 'months'}`}
          </div>
        </div>

        <div className="text-right text-[12px] tabular">
          <div className="text-[#64748B] dark:text-[#94A3B8]">
            {da ? 'Likvid beholdning' : 'Liquid Cash'}
          </div>
          {editingCash ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitCashEdit();
              }}
              className="inline-flex items-center gap-1 mt-0.5"
            >
              <input
                type="number"
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                onBlur={commitCashEdit}
                autoFocus
                className="w-28 h-6 px-1.5 text-[12px] text-right bg-[#FFFFFF] dark:bg-[#111827] border border-[#4338CA] dark:border-[#93A8E8] rounded tabular"
              />
              <button
                type="submit"
                aria-label={da ? 'Gem beholdning' : 'Save cash balance'}
                className="text-[#059669] dark:text-[#34D399]"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={startCashEdit}
              className="group inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#4338CA] dark:hover:text-[#B5C6F5] mt-0.5"
            >
              <span>{formatMoney(workspace.cashBalanceDkk, currency, { eurRate })}</span>
              <Pencil className="no-print w-3 h-3 text-[#64748B] dark:text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Local Stress-Test Controls */}
      <div className="no-print flex flex-col gap-3 py-3 border-y border-[#E2E8F0] dark:border-[#1E293B]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
          <span>
            {da ? 'Lokal scenariesimulering' : 'Local Scenario Stress-Test'}
          </span>
          <div className="flex items-center gap-2">
            {isModified && (
              <button
                type="button"
                onClick={() => {
                  setRevenueDeltaPct(0);
                  setOpexDeltaPct(0);
                }}
                className="inline-flex items-center gap-1 text-[#4338CA] dark:text-[#93A8E8] hover:text-[#312E81] dark:hover:text-[#B5C6F5]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{da ? 'Nulstil' : 'Reset'}</span>
              </button>
            )}
            {onOpenAssistant && (
              <button
                type="button"
                onClick={onOpenAssistant}
                title={t(language, 'assistantLocalHint')}
                className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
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

        <div>
          <div className="flex items-center justify-between text-[12px] mb-1">
            <label htmlFor="sim-rev" className="text-[#475569] dark:text-[#94A3B8]">
              {da ? 'Indtægtsjustering' : 'Revenue adjustment'}
            </label>
            <span className="tabular font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {revenueDeltaPct > 0 ? `+${revenueDeltaPct}%` : `${revenueDeltaPct}%`}
            </span>
          </div>
          <input
            id="sim-rev"
            type="range"
            min={-40}
            max={60}
            step={5}
            value={revenueDeltaPct}
            onChange={(e) => setRevenueDeltaPct(Number(e.target.value))}
            className="w-full accent-[#0F172A] dark:accent-[#93A8E8] h-1.5 bg-[#E2E8F0] dark:bg-[#1E293B] rounded-lg cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[12px] mb-1">
            <label htmlFor="sim-opex" className="text-[#475569] dark:text-[#94A3B8]">
              {da ? 'Udgiftsjustering' : 'Total burn adjustment'}
            </label>
            <span className="tabular font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {opexDeltaPct > 0 ? `+${opexDeltaPct}%` : `${opexDeltaPct}%`}
            </span>
          </div>
          <input
            id="sim-opex"
            type="range"
            min={-30}
            max={40}
            step={5}
            value={opexDeltaPct}
            onChange={(e) => setOpexDeltaPct(Number(e.target.value))}
            className="w-full accent-[#0F172A] dark:accent-[#93A8E8] h-1.5 bg-[#E2E8F0] dark:bg-[#1E293B] rounded-lg cursor-pointer"
          />
        </div>
      </div>

      {/* Resulting Monthly Metrics */}
      <dl className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-[12px]">
        <div className="py-1.5 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">
            {da ? 'Månedlig indtægt' : 'Monthly Revenue'}
          </dt>
          <dd className="tabular font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(simulatedIncomeDkk, currency, { eurRate })}
          </dd>
        </div>
        <div className="py-1.5 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">
            {da ? 'Månedlig udgift' : 'Monthly Outflow'}
          </dt>
          <dd className="tabular font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(simulatedOutflowDkk, currency, { eurRate })}
          </dd>
        </div>
        <div className="py-1.5 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">
            {da ? 'Netto månedligt cashflow' : 'Net Monthly Cashflow'}
          </dt>
          <dd
            className={`tabular font-semibold ${
              simulatedNetFlowDkk >= 0 ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#BE123C] dark:text-[#FB7185]'
            }`}
          >
            {formatMoney(simulatedNetFlowDkk, currency, { eurRate, signed: true })}
          </dd>
        </div>
      </dl>
    </div>
  );
};
