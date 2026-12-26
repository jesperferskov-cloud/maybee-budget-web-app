import React from 'react';
import {
  CurrencyCode,
  LanguageCode,
  PnlAdjustments,
  WorkspaceDataset,
} from '../../types/budget';
import { resolveWorkspacePeriodLabel } from '../../data/seedData';
import { DerivedMetrics } from '../../utils/calculations';
import { formatMoney, formatPercent } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface PnlStatementWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  metrics: DerivedMetrics;
  currency: CurrencyCode;
  eurRate: number;
  onUpdatePnlAdjustment: (field: keyof PnlAdjustments, valueDkk: number) => void;
}

export const PnlStatementWidget: React.FC<PnlStatementWidgetProps> = ({
  workspace,
  language = 'da',
  metrics,
  currency,
  eurRate,
  onUpdatePnlAdjustment,
}) => {
  const da = language === 'da';
  const revenueDkk = metrics.totalIncomeDkk;
  const cogsDkk = workspace.pnlAdjustments.cogsDkk;
  const grossProfitDkk = revenueDkk - cogsDkk;
  const grossMarginPct = revenueDkk > 0 ? (grossProfitDkk / revenueDkk) * 100 : 0;

  const opexDkk = Math.max(0, metrics.totalExpensesExclPayrollDkk - cogsDkk);
  const payrollDkk = metrics.totalPayrollDkk;
  const ebitdaDkk = grossProfitDkk - opexDkk - payrollDkk;
  const ebitdaMarginPct = revenueDkk > 0 ? (ebitdaDkk / revenueDkk) * 100 : 0;

  const depreciationDkk = workspace.pnlAdjustments.depreciationDkk;
  const financialItemsDkk = workspace.pnlAdjustments.financialItemsDkk;
  const ebtDkk = ebitdaDkk - depreciationDkk + financialItemsDkk;

  const effectiveTaxRate = workspace.taxRate > 0 ? workspace.taxRate : 0.22;
  const taxDkk = ebtDkk > 0 ? Math.round(ebtDkk * effectiveTaxRate) : 0;
  const netProfitDkk = ebtDkk - taxDkk;
  const netMarginPct = revenueDkk > 0 ? (netProfitDkk / revenueDkk) * 100 : 0;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-[#E2E8F0] text-[11px] font-medium text-[#64748B]">
            <th className="py-2.5 pl-5 pr-3">
              {da ? 'Post' : 'Line Item'} ({resolveWorkspacePeriodLabel(workspace)})
            </th>
            <th className="py-2.5 px-3 text-right">{da ? 'Beløb' : 'Amount'}</th>
            <th className="py-2.5 pl-3 pr-5 text-right">{da ? '% af oms.' : '% of Rev'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F1F5F9] tabular">
          <tr>
            <td className="py-2.5 pl-5 pr-3 font-medium text-[#0F172A]">
              {da ? 'Omsætning (ekskl. moms)' : 'Operating Revenue (excl. VAT)'}
            </td>
            <td className="py-2.5 px-3 text-right font-medium text-[#0F172A]">
              {formatMoney(revenueDkk, currency, { eurRate })}
            </td>
            <td className="py-2.5 pl-3 pr-5 text-right text-[#64748B]">
              {formatPercent(revenueDkk > 0 ? 100 : 0, 1, language)}
            </td>
          </tr>

          <tr>
            <td className="py-2 pl-5 pr-3 text-[#475569]">
              {da ? 'Direkte omkostninger / Vareforbrug' : 'Less: Direct Costs / COGS'}
              <span className="ml-1.5 text-[11px] text-[#94A3B8]">
                {da ? '(klik på beløb for at redigere)' : '(click value to edit)'}
              </span>
            </td>
            <td className="py-2 px-3 text-right">
              <InlineEditableAmount
                amountDkk={cogsDkk}
                currency={currency}
                eurRate={eurRate}
                language={language}
                onSaveDkk={(val) => onUpdatePnlAdjustment('cogsDkk', val)}
                className="text-[#475569]"
                title={
                  da
                    ? 'Redigér direkte omkostninger / vareforbrug'
                    : 'Edit monthly COGS / Direct costs'
                }
              />
            </td>
            <td className="py-2 pl-3 pr-5 text-right text-[#64748B]">
              {formatPercent(
                revenueDkk > 0 ? (cogsDkk / revenueDkk) * 100 : 0,
                1,
                language
              )}
            </td>
          </tr>

          <tr className="bg-[#F8FAFC] font-semibold">
            <td className="py-2.5 pl-5 pr-3 text-[#0F172A]">
              {da ? 'Bruttofortjeneste' : 'Gross Profit'}
            </td>
            <td className="py-2.5 px-3 text-right text-[#0F172A]">
              {formatMoney(grossProfitDkk, currency, { eurRate })}
            </td>
            <td className="py-2.5 pl-3 pr-5 text-right text-[#059669]">
              {formatPercent(grossMarginPct, 1, language)}
            </td>
          </tr>

          <tr>
            <td className="py-2 pl-5 pr-3 text-[#475569]">
              {da ? 'Driftsomkostninger (OPEX)' : 'Operating Expenses (OPEX)'}
            </td>
            <td className="py-2 px-3 text-right text-[#475569]">
              {formatMoney(-opexDkk, currency, { eurRate })}
            </td>
            <td className="py-2 pl-3 pr-5 text-right text-[#64748B]">
              {formatPercent(
                revenueDkk > 0 ? (opexDkk / revenueDkk) * 100 : 0,
                1,
                language
              )}
            </td>
          </tr>

          {payrollDkk > 0 && (
            <tr>
              <td className="py-2 pl-5 pr-3 text-[#475569]">
                {da
                  ? `Løn & medarbejderomkostninger (${workspace.payroll.length} ansatte)`
                  : `Payroll & Employer Burden (${workspace.payroll.length} FTE)`}
              </td>
              <td className="py-2 px-3 text-right text-[#475569]">
                {formatMoney(-payrollDkk, currency, { eurRate })}
              </td>
              <td className="py-2 pl-3 pr-5 text-right text-[#64748B]">
                {formatPercent(
                  revenueDkk > 0 ? (payrollDkk / revenueDkk) * 100 : 0,
                  1,
                  language
                )}
              </td>
            </tr>
          )}

          <tr className="bg-[#F8FAFC] font-semibold">
            <td className="py-2.5 pl-5 pr-3 text-[#0F172A]">EBITDA</td>
            <td
              className={`py-2.5 px-3 text-right ${
                ebitdaDkk >= 0 ? 'text-[#0F172A]' : 'text-[#BE123C]'
              }`}
            >
              {formatMoney(ebitdaDkk, currency, { eurRate, signed: true })}
            </td>
            <td
              className={`py-2.5 pl-3 pr-5 text-right ${
                ebitdaDkk >= 0 ? 'text-[#4338CA]' : 'text-[#BE123C]'
              }`}
            >
              {formatPercent(ebitdaMarginPct, 1, language)}
            </td>
          </tr>

          <tr>
            <td className="py-2 pl-5 pr-3 text-[#475569]">
              {da ? 'Afskrivninger' : 'Depreciation & Amortization'}
            </td>
            <td className="py-2 px-3 text-right">
              <InlineEditableAmount
                amountDkk={depreciationDkk}
                currency={currency}
                eurRate={eurRate}
                language={language}
                onSaveDkk={(val) => onUpdatePnlAdjustment('depreciationDkk', val)}
                className="text-[#475569]"
                title={da ? 'Redigér månedlige afskrivninger' : 'Edit monthly depreciation'}
              />
            </td>
            <td className="py-2 pl-3 pr-5 text-right text-[#64748B]">
              {formatPercent(
                revenueDkk > 0 ? (depreciationDkk / revenueDkk) * 100 : 0,
                1,
                language
              )}
            </td>
          </tr>

          <tr>
            <td className="py-2 pl-5 pr-3 text-[#475569]">
              {da ? 'Finansielle poster (netto)' : 'Financial Items (Net Interest / FX)'}
            </td>
            <td className="py-2 px-3 text-right">
              <InlineEditableAmount
                amountDkk={financialItemsDkk}
                currency={currency}
                eurRate={eurRate}
                language={language}
                allowNegative
                signed
                onSaveDkk={(val) => onUpdatePnlAdjustment('financialItemsDkk', val)}
                className="text-[#475569]"
                title={
                  da
                    ? 'Redigér finansielle indtægter eller udgifter'
                    : 'Edit financial income or expense'
                }
              />
            </td>
            <td className="py-2 pl-3 pr-5 text-right text-[#64748B]">
              {formatPercent(
                revenueDkk > 0 ? (financialItemsDkk / revenueDkk) * 100 : 0,
                1,
                language
              )}
            </td>
          </tr>

          <tr>
            <td className="py-2 pl-5 pr-3 text-[#475569]">
              {da
                ? `Estimeret skat (${Math.round(effectiveTaxRate * 100)}%)`
                : `Estimated Tax (${Math.round(effectiveTaxRate * 100)}%)`}
            </td>
            <td className="py-2 px-3 text-right text-[#475569]">
              {taxDkk > 0
                ? formatMoney(-taxDkk, currency, { eurRate })
                : formatMoney(0, currency, { eurRate })}
            </td>
            <td className="py-2 pl-3 pr-5 text-right text-[#64748B]">
              {formatPercent(
                revenueDkk > 0 ? (taxDkk / revenueDkk) * 100 : 0,
                1,
                language
              )}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr className="border-t border-[#CBD5E1] bg-[#F8FAFC] font-semibold text-[13px] tabular">
            <td className="py-3 pl-5 pr-3 text-[#0F172A]">
              {da ? 'Resultat (Netto)' : 'Net Profit / (Loss)'}
            </td>
            <td
              className={`py-3 px-3 text-right ${
                netProfitDkk >= 0 ? 'text-[#059669]' : 'text-[#BE123C]'
              }`}
            >
              {formatMoney(netProfitDkk, currency, { eurRate, signed: true })}
            </td>
            <td
              className={`py-3 pl-3 pr-5 text-right ${
                netProfitDkk >= 0 ? 'text-[#059669]' : 'text-[#BE123C]'
              }`}
            >
              {formatPercent(netMarginPct, 1, language)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
};
