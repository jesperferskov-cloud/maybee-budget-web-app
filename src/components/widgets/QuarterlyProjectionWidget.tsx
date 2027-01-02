import React from 'react';
import { resolveWorkspacePeriodLabel } from '../../data/seedData';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../../types/budget';
import { formatMoney, formatPercent } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface QuarterlyProjectionWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateQuarter: (
    quarterId: string,
    field: 'projectedRevenueDkk' | 'projectedExpensesDkk',
    valueDkk: number
  ) => void;
}

export const QuarterlyProjectionWidget: React.FC<QuarterlyProjectionWidgetProps> = ({
  workspace,
  language = 'da',
  currency,
  eurRate,
  onUpdateQuarter,
}) => {
  const da = language === 'da';
  const activePeriod = resolveWorkspacePeriodLabel(workspace);
  const rows = workspace.quarterlyProjection;
  const totalRev = rows.reduce((s, r) => s + r.projectedRevenueDkk, 0);
  const totalExp = rows.reduce((s, r) => s + r.projectedExpensesDkk, 0);
  const totalNet = totalRev - totalExp;
  const maxVal = Math.max(
    1,
    ...rows.flatMap((r) => [r.projectedRevenueDkk, r.projectedExpensesDkk])
  );

  return (
    <div className="flex flex-col">
      <div className="px-5 py-3 border-b border-[#F1F5F9] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[12px] tabular">
        <span className="text-[#64748B] dark:text-[#94A3B8]">
          {da ? `Årsprognose (${activePeriod})` : `Annual Forecast (${activePeriod})`}{' '}
          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(totalRev, currency, { eurRate })}
          </strong>
        </span>
        <span
          className={
            totalNet >= 0 ? 'text-[#059669] dark:text-[#34D399] font-medium' : 'text-[#BE123C] dark:text-[#FB7185] font-medium'
          }
        >
          {da ? 'Netto' : 'Net'}{' '}
          {formatMoney(totalNet, currency, { eurRate, signed: true })}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              <th className="py-2.5 pl-5 pr-3">{da ? 'Kvartal' : 'Quarter'}</th>
              <th className="py-2.5 px-3 text-right">
                {da ? 'Forv. omsætning' : 'Proj. Revenue'}
              </th>
              <th className="py-2.5 px-3 text-right">
                {da ? 'Forv. udgifter' : 'Proj. Expenses'}
              </th>
              <th className="py-2.5 px-3 text-right">
                {da ? 'Netto cashflow' : 'Net Cashflow'}
              </th>
              <th className="py-2.5 pl-3 pr-5 text-right">{da ? 'Margin' : 'Margin'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {rows.map((row) => {
              const net = row.projectedRevenueDkk - row.projectedExpensesDkk;
              const margin =
                row.projectedRevenueDkk > 0 ? (net / row.projectedRevenueDkk) * 100 : 0;
              const revBarPct = (row.projectedRevenueDkk / maxVal) * 100;
              const expBarPct = (row.projectedExpensesDkk / maxVal) * 100;

              return (
                <tr key={row.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors">
                  <td className="py-2.5 pl-5 pr-3">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">{row.quarter}</div>
                    <div className="mt-1 flex flex-col gap-0.5 w-20">
                      <div className="h-1 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#059669] rounded-full"
                          style={{ width: `${revBarPct}%` }}
                        />
                      </div>
                      <div className="h-1 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#334155] rounded-full"
                          style={{ width: `${expBarPct}%` }}
                        />
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 text-right tabular">
                    <InlineEditableAmount
                      amountDkk={row.projectedRevenueDkk}
                      currency={currency}
                      eurRate={eurRate}
                      language={language}
                      onSaveDkk={(val) =>
                        onUpdateQuarter(row.id, 'projectedRevenueDkk', val)
                      }
                      title={
                        da
                          ? `Redigér forventet omsætning for ${row.quarter}`
                          : `Edit ${row.quarter} projected revenue`
                      }
                    />
                  </td>

                  <td className="py-2.5 px-3 text-right tabular">
                    <InlineEditableAmount
                      amountDkk={row.projectedExpensesDkk}
                      currency={currency}
                      eurRate={eurRate}
                      language={language}
                      onSaveDkk={(val) =>
                        onUpdateQuarter(row.id, 'projectedExpensesDkk', val)
                      }
                      className="text-[#475569] dark:text-[#94A3B8]"
                      title={
                        da
                          ? `Redigér forventede udgifter for ${row.quarter}`
                          : `Edit ${row.quarter} projected expenses`
                      }
                    />
                  </td>

                  <td
                    className={`py-2.5 px-3 text-right tabular font-medium ${
                      net >= 0 ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#BE123C] dark:text-[#FB7185]'
                    }`}
                  >
                    {formatMoney(net, currency, { eurRate, signed: true })}
                  </td>

                  <td className="py-2.5 pl-3 pr-5 text-right tabular text-[#64748B] dark:text-[#94A3B8]">
                    {formatPercent(margin, 1, language)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
              <td className="py-2.5 pl-5 pr-3">
                {da ? `År i alt (${activePeriod})` : `FY Total (${activePeriod})`}
              </td>
              <td className="py-2.5 px-3 text-right">
                {formatMoney(totalRev, currency, { eurRate })}
              </td>
              <td className="py-2.5 px-3 text-right">
                {formatMoney(totalExp, currency, { eurRate })}
              </td>
              <td
                className={`py-2.5 px-3 text-right ${
                  totalNet >= 0 ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#BE123C] dark:text-[#FB7185]'
                }`}
              >
                {formatMoney(totalNet, currency, { eurRate, signed: true })}
              </td>
              <td className="py-2.5 pl-3 pr-5 text-right text-[#475569] dark:text-[#94A3B8]">
                {formatPercent(totalRev > 0 ? (totalNet / totalRev) * 100 : 0, 1, language)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
