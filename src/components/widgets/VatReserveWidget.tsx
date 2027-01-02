import React, { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../../types/budget';
import { DerivedMetrics } from '../../utils/calculations';
import {
  convertFromDkk,
  convertToDkk,
  formatMoney,
  formatPercent,
} from '../../utils/format';
import { t } from '../../utils/i18n';

interface VatReserveWidgetProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  metrics: DerivedMetrics;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateVatReserve: (newReserveDkk: number) => void;
}

export const VatReserveWidget: React.FC<VatReserveWidgetProps> = ({
  workspace,
  language,
  metrics,
  currency,
  eurRate,
  onUpdateVatReserve,
}) => {
  const [editingReserve, setEditingReserve] = useState(false);
  const [reserveInput, setReserveInput] = useState('');

  const isReceivable = metrics.netVatBalanceDkk < 0;
  const isPayable = metrics.netVatBalanceDkk > 0;
  const shortfallDkk = Math.max(
    0,
    metrics.netVatPayableDkk - workspace.vatReserveAllocatedDkk
  );
  const isCovered = !isPayable || shortfallDkk === 0;

  const startEdit = () => {
    setReserveInput(
      String(Math.round(convertFromDkk(workspace.vatReserveAllocatedDkk, currency, eurRate)))
    );
    setEditingReserve(true);
  };

  const commitEdit = () => {
    const parsed = parseFloat(reserveInput.replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onUpdateVatReserve(Math.round(convertToDkk(parsed, currency, eurRate)));
    }
    setEditingReserve(false);
  };

  const headlineLabel = isPayable
    ? t(language, 'vatPayableHeading')
    : isReceivable
    ? t(language, 'vatReceivableHeading')
    : t(language, 'vatBalancedHeading');

  const headlineValue = isPayable
    ? metrics.netVatPayableDkk
    : isReceivable
    ? metrics.vatReceivableDkk
    : 0;

  const taxPct = Math.round((workspace.taxRate > 0 ? workspace.taxRate : 0.22) * 100);
  const taxLabel =
    language === 'da'
      ? `Est. skattereserve (${taxPct}%)`
      : `Est. Tax Reserve (${taxPct}%)`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">{headlineLabel}</div>
          <div
            className={`mt-1 text-[22px] font-semibold tracking-[-0.02em] tabular ${
              isReceivable ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#0F172A] dark:text-[#F1F5F9]'
            }`}
          >
            {formatMoney(headlineValue, currency, { eurRate })}
          </div>
        </div>
        <div className="text-right text-[12px] tabular">
          <div
            className={
              isReceivable
                ? 'text-[#059669] dark:text-[#34D399] font-medium'
                : isCovered
                ? 'text-[#059669] dark:text-[#34D399] font-medium'
                : 'text-[#B45309] dark:text-[#FBBF24] font-medium'
            }
          >
            {isReceivable
              ? t(language, 'vatCreditReady')
              : isCovered
              ? t(language, 'vatFullyFunded')
              : `${t(language, 'vatShortfall')} ${formatMoney(shortfallDkk, currency, { eurRate })}`}
          </div>
          <div className="text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            {t(language, 'vatDuePrefix')}{' '}
            {workspace.vatNextDueDate || (language === 'da' ? 'Kvartalsvis' : 'Quarterly')}
          </div>
        </div>
      </div>

      {/* Coverage Bar */}
      <div>
        <div className="flex items-center justify-between text-[12px] mb-1.5">
          <span className="text-[#64748B] dark:text-[#94A3B8]">{t(language, 'vatEarmarkedAccount')}</span>
          {editingReserve ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitEdit();
              }}
              className="inline-flex items-center gap-1"
            >
              <input
                type="number"
                value={reserveInput}
                onChange={(e) => setReserveInput(e.target.value)}
                onBlur={commitEdit}
                autoFocus
                className="w-24 h-6 px-1.5 text-[12px] text-right bg-[#FFFFFF] dark:bg-[#111827] border border-[#4338CA] dark:border-[#93A8E8] rounded tabular"
              />
              <button
                type="submit"
                aria-label={language === 'da' ? 'Gem reserve' : 'Save reserve'}
                className="text-[#059669] dark:text-[#34D399]"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={startEdit}
              className="group inline-flex items-center gap-1 font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#4338CA] dark:hover:text-[#B5C6F5] tabular"
            >
              <span>{formatMoney(workspace.vatReserveAllocatedDkk, currency, { eurRate })}</span>
              <Pencil className="no-print w-3 h-3 text-[#64748B] dark:text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          )}
        </div>
        <div className="h-1.5 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${
              isReceivable ? 'bg-[#059669]' : isCovered ? 'bg-[#4338CA]' : 'bg-[#B45309]'
            }`}
            style={{ width: `${Math.min(100, metrics.vatCoveragePct)}%` }}
          />
        </div>
      </div>

      {/* Line-by-line VAT & Tax breakdown */}
      <dl className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] border-t border-[#E2E8F0] dark:border-[#1E293B] pt-1 text-[12px]">
        <div className="py-2 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">{t(language, 'vatOutputRow')}</dt>
          <dd className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
            {formatMoney(metrics.outputVatDkk, currency, { eurRate })}
          </dd>
        </div>
        <div className="py-2 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">{t(language, 'vatInputRow')}</dt>
          <dd className="font-medium text-[#059669] dark:text-[#34D399] tabular">
            {formatMoney(-metrics.inputVatDkk, currency, { eurRate })}
          </dd>
        </div>
        {metrics.reverseChargeTotalDkk > 0 && (
          <div className="py-2 flex items-center justify-between">
            <dt className="text-[#475569] dark:text-[#94A3B8]">{t(language, 'vatReverseRow')}</dt>
            <dd className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
              {formatMoney(metrics.reverseChargeTotalDkk, currency, { eurRate })}
            </dd>
          </div>
        )}
        <div className="py-2 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">{t(language, 'vatDeductibleRow')}</dt>
          <dd className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
            {formatMoney(metrics.deductibleExpensesDkk, currency, { eurRate })}
          </dd>
        </div>
        <div className="py-2 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">{taxLabel}</dt>
          <dd className="font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
            {formatMoney(metrics.estimatedTaxProvisionDkk, currency, { eurRate })}
          </dd>
        </div>
        {metrics.taxReserveTaggedDkk > 0 && (
          <div className="py-2 flex items-center justify-between">
            <dt className="text-[#475569] dark:text-[#94A3B8]">{t(language, 'vatTaxTaggedRow')}</dt>
            <dd className="font-medium text-[#4338CA] dark:text-[#93A8E8] tabular">
              {formatMoney(metrics.taxReserveTaggedDkk, currency, { eurRate })}
            </dd>
          </div>
        )}
        <div className="py-2 flex items-center justify-between">
          <dt className="text-[#475569] dark:text-[#94A3B8]">{t(language, 'vatCoverageRow')}</dt>
          <dd className="font-medium text-[#4338CA] dark:text-[#93A8E8] tabular">
            {formatPercent(metrics.vatCoveragePct, 0, language)}
          </dd>
        </div>
      </dl>
    </div>
  );
};
