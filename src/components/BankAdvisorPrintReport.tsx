import React, { useMemo } from 'react';
import {
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../types/budget';
import { buildBudgetReportModel } from '../utils/budgetExport';
import { convertFromDkk, formatMoney } from '../utils/format';
import { getTransactionStatusLabel, getTransactionTypeLabel } from '../utils/i18n';

interface BankAdvisorPrintReportProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  includeTransactions?: boolean;
}

function fmtCell(
  amountDkk: number,
  currency: CurrencyCode,
  eurRate: number,
  options?: { signed?: boolean; dashIfZero?: boolean }
): string {
  const val = convertFromDkk(amountDkk, currency, eurRate);
  if (options?.dashIfZero && Math.abs(val) < 0.5) return '—';
  const rounded = Math.round(val);
  const absVal = Math.abs(rounded);
  const sign = rounded < 0 ? '−' : options?.signed && rounded > 0 ? '+' : '';
  const locale = currency === 'DKK' ? 'da-DK' : 'en-US';
  return `${sign}${absVal.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export const BankAdvisorPrintReport: React.FC<BankAdvisorPrintReportProps> = ({
  workspace,
  language,
  currency,
  eurRate,
  includeTransactions = false,
}) => {
  const da = language === 'da';
  const model = useMemo(
    () => buildBudgetReportModel(workspace, language, currency, eurRate),
    [workspace, language, currency, eurRate]
  );

  const s = model.annualSummary;
  const fmt = (val: number, opts?: { signed?: boolean; decimals?: number }) =>
    formatMoney(val, currency, { eurRate, decimals: 0, ...opts });

  const disposableAnnualDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryAnnualDkk
    : s.projectedDisposableSalaryAnnualDkk;
  const disposableMonthlyDkk = s.hasActiveBudgetTransfer
    ? s.actualDisposableSalaryMonthlyAvgDkk
    : s.projectedDisposableSalaryMonthlyAvgDkk;

  const avgBudgetAccountEndDkk =
    model.budgetAccountEndMonthlyDkk.reduce((acc, v) => acc + v, 0) / 12;

  const lowestMonthName = model.monthLabels[s.budgetAccountLowestMonthIndex] ?? 'Jan';
  const peakMonthName = model.monthLabels[s.fixedBudgetTransferPeakMonthIndex] ?? 'Dec';

  return (
    <div
      className="bank-print-report hidden"
      aria-hidden="true"
    >
      {/* =====================================================================
          PAGE 1 — ØKONOMISK OVERBLIK & FAST OVERFØRSEL
         ===================================================================== */}
      <section className="print-page-section">
        {/* Executive Document Header ("Brevhoved") */}
        {(() => {
          const isBusinessReport = workspace.mode !== 'personal';
          return (
            <header className="pb-3 border-b-2 border-[#0F172A] grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-6">
              {/* Left Block: DK/EU Timestamp + Brand & Budget Title */}
              <div className="min-w-0 flex flex-col justify-between">
                <div className="text-[8.5px] font-medium text-[#64748B] tabular leading-none mb-2">
                  {model.exportDateTimeFormatted}
                </div>

                <div className="flex items-start gap-2.5 min-w-0">
                  <svg
                    width="22"
                    height="22"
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
                    <line x1="6" y1="6.5" x2="14" y2="6.5" stroke="#6B5E4F" strokeWidth="1.5" />
                    <line x1="6" y1="10" x2="11.5" y2="10" stroke="#1A6B62" strokeWidth="1.5" />
                    <line x1="6" y1="13.5" x2="14" y2="13.5" stroke="#3A4C86" strokeWidth="1.5" />
                  </svg>

                  <div className="min-w-0">
                    <div className="text-[9.5px] font-medium text-[#475569] flex items-center gap-1.5 leading-none">
                      <span className="font-semibold text-[#0F172A]">
                        maybee budget · {da ? 'Budgetrapport' : 'Budget Report'}
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-[#0F172A] px-1.5 py-0.5 border border-[#CBD5E1] rounded bg-[#F8FAFC]">
                        {model.subTypeLabel
                          ? `${model.modeLabel} · ${model.subTypeLabel}`
                          : model.modeLabel}
                      </span>
                      {workspace.archived && (
                        <>
                          <span>·</span>
                          <span className="text-[#475569]">
                            {da ? 'Arkiveret' : 'Archived'}
                          </span>
                        </>
                      )}
                    </div>
                    <h1 className="text-[19px] font-semibold tracking-[-0.02em] text-[#0F172A] leading-tight mt-1 truncate">
                      {workspace.workspaceName}
                    </h1>
                    {workspace.entitySubtitle && (
                      <p className="text-[9.5px] text-[#475569] mt-0.5 truncate">
                        {workspace.entitySubtitle}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Block: Aligned Budget Year, Currency & Conditional VAT Basis */}
              <div className="text-right text-[9.5px] text-[#475569] tabular shrink-0 flex flex-col justify-between items-end">
                <div className="text-[11px] font-semibold text-[#0F172A] leading-none">
                  {da ? 'Budget år' : 'Budget year'} {model.year}
                </div>

                <div className="space-y-0.5 mt-2">
                  <div>
                    {da ? 'Valuta' : 'Currency'}:{' '}
                    <strong className="text-[#0F172A]">{currency}</strong>
                    {currency === 'EUR'
                      ? ` (1 EUR = ${eurRate.toFixed(2)} DKK)`
                      : ' (kr.)'}
                  </div>
                  {isBusinessReport && (
                    <div>
                      {da ? 'Grundlag' : 'Basis'}:{' '}
                      <strong className="text-[#0F172A]">
                        {model.basis === 'net'
                          ? da
                            ? 'Ekskl. moms'
                            : 'Excl. VAT'
                          : da
                          ? 'Inkl. moms'
                          : 'Incl. VAT'}
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            </header>
          );
        })()}

        {/* Section Heading */}
        <div className="mt-4 mb-2.5 flex items-baseline justify-between">
          <h2 className="text-[12px] font-semibold text-[#0F172A] tracking-[-0.01em]">
            {da
              ? '1. Økonomisk overblik & fast overførsel'
              : '1. Financial Overview & Fixed Monthly Transfer'}
          </h2>
          <span className="text-[9px] text-[#64748B] tabular">
            {da
              ? `Alle beløb i ${currency === 'DKK' ? 'DKK (kr.)' : 'EUR'}`
              : `All amounts in ${currency}`}
          </span>
        </div>

        {/* 4 Key Executive KPI Boxes */}
        <div className="grid grid-cols-4 gap-3 tabular">
          <div className="border border-[#CBD5E1] rounded bg-[#FFFFFF] px-3.5 py-2.5">
            <div className="text-[8.5px] font-medium text-[#64748B]">
              {da ? 'Indtægter i alt / år' : 'Total Income / year'}
            </div>
            <div className="text-[15px] font-semibold text-[#0F172A] mt-1">
              {fmt(s.totalIncomeDkk)}
            </div>
            <div className="text-[9px] text-[#475569] mt-0.5">
              {da ? 'Gns./md.:' : 'Avg./mo:'} {fmt(s.avgMonthlyIncomeDkk)}
            </div>
          </div>

          <div className="border border-[#CBD5E1] rounded bg-[#FFFFFF] px-3.5 py-2.5">
            <div className="text-[8.5px] font-medium text-[#64748B]">
              {da ? 'Budgetudgifter i alt / år' : 'Total Budget Expenses / year'}
            </div>
            <div className="text-[15px] font-semibold text-[#0F172A] mt-1">
              {fmt(s.totalBudgetExpenseDkk)}
            </div>
            <div className="text-[9px] text-[#475569] mt-0.5">
              {da ? 'Gns./md.:' : 'Avg./mo:'} {fmt(s.avgMonthlyExpenseDkk)}
            </div>
          </div>

          <div className="border border-[#0F172A] rounded bg-[#F8FAFC] px-3.5 py-2.5">
            <div className="text-[8.5px] font-medium text-[#334155]">
              {da
                ? 'Fast månedlig overførsel til budgetkonto'
                : 'Fixed Monthly Transfer to Budget Account'}
            </div>
            <div className="text-[15px] font-semibold text-[#0F172A] mt-1">
              {fmt(model.effectiveFixedTransferMonthlyDkk)}
              <span className="text-[9.5px] font-normal text-[#475569]">
                {da ? ' / md.' : ' / mo'}
              </span>
            </div>
            <div className="text-[9px] text-[#475569] mt-0.5">
              {model.usingRecommendedTransfer
                ? da
                  ? `Anbefalet (dækker spids i ${peakMonthName})`
                  : `Recommended (covers ${peakMonthName} peak)`
                : da
                ? `År i alt: ${fmt(s.totalTransferDkk)}`
                : `Full year: ${fmt(s.totalTransferDkk)}`}
            </div>
          </div>

          <div className="border border-[#CBD5E1] rounded bg-[#FFFFFF] px-3.5 py-2.5">
            <div className="text-[8.5px] font-medium text-[#64748B]">
              {da
                ? 'Tilbage på lønkonto / Disponibel'
                : 'Remaining on Salary Account / Disposable'}
            </div>
            <div
              className={`text-[15px] font-semibold mt-1 ${
                disposableMonthlyDkk >= 0 ? 'text-[#157A5B]' : 'text-[#B42840]'
              }`}
            >
              {fmt(disposableMonthlyDkk)}
              <span className="text-[9.5px] font-normal text-[#475569]">
                {da ? ' / md.' : ' / mo'}
              </span>
            </div>
            <div className="text-[9px] text-[#475569] mt-0.5">
              {da ? 'Pr. år:' : 'Per year:'} {fmt(disposableAnnualDkk)}
            </div>
          </div>
        </div>

        {/* Account Flow Summary: Lønkonto -> Fast overførsel -> Budgetkonto */}
        <div className="mt-3.5 border border-[#CBD5E1] rounded bg-[#FFFFFF] overflow-hidden">
          <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
            <span className="text-[10px] font-semibold text-[#0F172A]">
              {da
                ? 'Kontoflow: Lønkonto → Fast månedlig overførsel → Budgetkonto'
                : 'Account Flow: Salary Account → Fixed Monthly Transfer → Budget Account'}
            </span>
            <span className="text-[9px] text-[#475569] tabular">
              {s.budgetAccountIsCovered
                ? da
                  ? 'Budgetkonto dækker alle 12 måneder uden overtræk'
                  : 'Budget account covers all 12 months without overdraft'
                : da
                ? `Bemærk: Laveste saldo på budgetkonto er ${fmt(s.budgetAccountMinBalanceDkk)} i ${lowestMonthName}`
                : `Note: Lowest budget account balance is ${fmt(s.budgetAccountMinBalanceDkk)} in ${lowestMonthName}`}
            </span>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] tabular">
            {/* Step 1: Lønkonto */}
            <div className="px-3.5 py-2.5">
              <div className="text-[9.5px] font-semibold text-[#0F172A] mb-1.5">
                {da ? '1. Lønkonto (Indtægt & rådighed)' : '1. Salary Account (Income & Disposable)'}
              </div>
              <div className="space-y-1 text-[9.5px]">
                <div className="flex justify-between">
                  <span className="text-[#475569]">{da ? 'Gns. indtægt / md.' : 'Avg. income / mo'}</span>
                  <span className="font-medium text-[#0F172A]">{fmt(s.avgMonthlyIncomeDkk)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">{da ? 'Fast overførsel ud' : 'Fixed transfer out'}</span>
                  <span className="font-medium text-[#0F172A]">
                    {fmt(-model.effectiveFixedTransferMonthlyDkk, { signed: true })}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#E2E8F0]">
                  <span className="font-medium text-[#0F172A]">{da ? 'Disponibel / md.' : 'Disposable / mo'}</span>
                  <span
                    className={`font-semibold ${
                      disposableMonthlyDkk >= 0 ? 'text-[#157A5B]' : 'text-[#B42840]'
                    }`}
                  >
                    {fmt(disposableMonthlyDkk)}
                  </span>
                </div>
              </div>
            </div>

            {/* Step 2: Fast overførsel */}
            <div className="px-3.5 py-2.5 bg-[#F8FAFC]/50">
              <div className="text-[9.5px] font-semibold text-[#0F172A] mb-1.5">
                {da ? '2. Fast overførsel (1. bankdag)' : '2. Fixed Transfer (1st banking day)'}
              </div>
              <div className="space-y-1 text-[9.5px]">
                <div className="flex justify-between">
                  <span className="text-[#475569]">{da ? 'Anbefalet overførsel / md.' : 'Recommended transfer / mo'}</span>
                  <span className="font-semibold text-[#0F172A]">{fmt(s.fixedBudgetTransferDkk)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">{da ? 'Aktuelt planlagt / md.' : 'Currently planned / mo'}</span>
                  <span className="font-medium text-[#0F172A]">{fmt(s.currentAvgMonthlyTransferDkk)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#E2E8F0]">
                  <span className="text-[#475569]">{da ? 'Spidsbelastningsmåned' : 'Peak expense month'}</span>
                  <span className="font-medium text-[#0F172A]">
                    {model.monthLabels[s.peakExpenseMonthIndex]} ({fmt(s.peakMonthlyExpenseDkk)})
                  </span>
                </div>
              </div>
            </div>

            {/* Step 3: Budgetkonto */}
            <div className="px-3.5 py-2.5">
              <div className="text-[9.5px] font-semibold text-[#0F172A] mb-1.5">
                {da ? '3. Budgetkonto (Faste & sæsonudgifter)' : '3. Budget Account (Fixed & Seasonal)'}
              </div>
              <div className="space-y-1 text-[9.5px]">
                <div className="flex justify-between">
                  <span className="text-[#475569]">{da ? 'Startsaldo (Primo)' : 'Opening balance'}</span>
                  <span className="font-medium text-[#0F172A]">{fmt(s.openingBalanceDkk)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">
                    {da ? `Laveste saldo (${lowestMonthName})` : `Lowest balance (${lowestMonthName})`}
                  </span>
                  <span
                    className={`font-medium ${
                      s.budgetAccountMinBalanceDkk < 0 ? 'text-[#B42840]' : 'text-[#0F172A]'
                    }`}
                  >
                    {fmt(s.budgetAccountMinBalanceDkk)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#E2E8F0]">
                  <span className="font-medium text-[#0F172A]">{da ? 'Slutsaldo (Dec)' : 'Year-end balance (Dec)'}</span>
                  <span
                    className={`font-semibold ${
                      s.budgetAccountYearEndDkk < 0 ? 'text-[#B42840]' : 'text-[#0F172A]'
                    }`}
                  >
                    {fmt(s.budgetAccountYearEndDkk)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {model.vatEnabled && (
            <div className="px-3.5 py-2 border-t border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-4 gap-3 text-[9px] tabular">
              <div>
                <span className="text-[#64748B]">{da ? 'Salgsmoms (25%): ' : 'Output VAT (25%): '}</span>
                <strong className="text-[#0F172A]">{fmt(s.totalOutputVatDkk)}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">{da ? 'Købsmoms (25%): ' : 'Input VAT (25%): '}</span>
                <strong className="text-[#157A5B]">{fmt(s.totalInputVatDkk)}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">{da ? 'Netto momsposition: ' : 'Net VAT position: '}</span>
                <strong className="text-[#3A4C86]">{fmt(s.totalNetVatDkk, { signed: true })}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">{da ? 'Est. skattereserve: ' : 'Est. tax reserve: '}</span>
                <strong className="text-[#0F172A]">{fmt(model.metrics.estimatedTaxProvisionDkk)}</strong>
              </div>
            </div>
          )}
        </div>

        {/* Monthly Closing Balances Summary Table (Jan–Dec) on Page 1 */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-baseline justify-between">
            <h3 className="text-[10.5px] font-semibold text-[#0F172A]">
              {da
                ? `Månedlige hovedtal & slutsaldi (${model.year})`
                : `Monthly Summary & Closing Balances (${model.year})`}
            </h3>
            <span className="text-[8.5px] text-[#64748B] tabular">
              {da ? 'Startsaldo Primo:' : 'Opening Balance:'} {fmt(s.openingBalanceDkk)}
              {workspace.annualPlan.targetReserveDkk > 0
                ? ` · ${da ? 'Målbuffer:' : 'Target Reserve:'} ${fmt(workspace.annualPlan.targetReserveDkk)}`
                : ''}
            </span>
          </div>

          <table className="bank-print-table w-full border-collapse border border-[#CBD5E1] tabular">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[#334155]">
                <th className="text-left font-semibold">{da ? 'Nøglerække' : 'Summary Row'}</th>
                {model.monthLabels.map((m) => (
                  <th key={m} className="text-right font-semibold">
                    {m}
                  </th>
                ))}
                <th className="text-right font-semibold bg-[#F1F5F9]">
                  {da ? 'Hele året' : 'Full Year'}
                </th>
                <th className="text-right font-semibold bg-[#F1F5F9]">
                  {da ? 'Gns./md.' : 'Avg./mo'}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[#E2E8F0]">
                <td className="font-medium text-[#0F172A]">{da ? 'Indtægter' : 'Income'}</td>
                {model.totalIncomeMonthlyDkk.map((v, i) => (
                  <td key={i} className="text-right text-[#0F172A]">
                    {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                  </td>
                ))}
                <td className="text-right font-semibold text-[#0F172A] bg-[#F8FAFC]">
                  {fmtCell(s.totalIncomeDkk, currency, eurRate)}
                </td>
                <td className="text-right text-[#475569] bg-[#F8FAFC]">
                  {fmtCell(s.avgMonthlyIncomeDkk, currency, eurRate)}
                </td>
              </tr>

              <tr className="border-b border-[#E2E8F0]">
                <td className="font-medium text-[#0F172A]">{da ? 'Budgetudgifter' : 'Budget Expenses'}</td>
                {model.totalBudgetExpenseMonthlyDkk.map((v, i) => (
                  <td key={i} className="text-right text-[#334155]">
                    {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                  </td>
                ))}
                <td className="text-right font-semibold text-[#0F172A] bg-[#F8FAFC]">
                  {fmtCell(s.totalBudgetExpenseDkk, currency, eurRate)}
                </td>
                <td className="text-right text-[#475569] bg-[#F8FAFC]">
                  {fmtCell(s.avgMonthlyExpenseDkk, currency, eurRate)}
                </td>
              </tr>

              <tr className="border-b border-[#E2E8F0]">
                <td className="font-medium text-[#0F172A]">{da ? 'Fast overførsel' : 'Fixed Transfer'}</td>
                {model.transferMonthlyDkk.map((v, i) => (
                  <td key={i} className="text-right text-[#334155]">
                    {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                  </td>
                ))}
                <td className="text-right font-semibold text-[#0F172A] bg-[#F8FAFC]">
                  {fmtCell(s.totalTransferDkk, currency, eurRate)}
                </td>
                <td className="text-right text-[#475569] bg-[#F8FAFC]">
                  {fmtCell(s.currentAvgMonthlyTransferDkk, currency, eurRate)}
                </td>
              </tr>

              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC]">
                <td className="font-semibold text-[#0F172A]">
                  {da ? 'Budgetkonto slutsaldo' : 'Budget Account Closing'}
                </td>
                {model.budgetAccountEndMonthlyDkk.map((v, i) => (
                  <td
                    key={i}
                    className={`text-right font-semibold ${
                      v < 0 ? 'text-[#B42840]' : 'text-[#0F172A]'
                    }`}
                  >
                    {fmtCell(v, currency, eurRate)}
                  </td>
                ))}
                <td
                  className={`text-right font-semibold bg-[#F1F5F9] ${
                    s.budgetAccountYearEndDkk < 0 ? 'text-[#B42840]' : 'text-[#0F172A]'
                  }`}
                >
                  {fmtCell(s.budgetAccountYearEndDkk, currency, eurRate)}
                </td>
                <td className="text-right text-[#475569] bg-[#F1F5F9]">
                  {fmtCell(avgBudgetAccountEndDkk, currency, eurRate)}
                </td>
              </tr>

              <tr>
                <td className="font-semibold text-[#0F172A]">
                  {da ? 'Tilbage på lønkonto' : 'Remaining on Salary Acc.'}
                </td>
                {model.disposableSalaryMonthlyDkk.map((v, i) => (
                  <td
                    key={i}
                    className={`text-right font-medium ${
                      v < 0 ? 'text-[#B42840]' : 'text-[#157A5B]'
                    }`}
                  >
                    {fmtCell(v, currency, eurRate)}
                  </td>
                ))}
                <td
                  className={`text-right font-semibold bg-[#F8FAFC] ${
                    disposableAnnualDkk < 0 ? 'text-[#B42840]' : 'text-[#157A5B]'
                  }`}
                >
                  {fmtCell(disposableAnnualDkk, currency, eurRate)}
                </td>
                <td
                  className={`text-right font-medium bg-[#F8FAFC] ${
                    disposableMonthlyDkk < 0 ? 'text-[#B42840]' : 'text-[#157A5B]'
                  }`}
                >
                  {fmtCell(disposableMonthlyDkk, currency, eurRate)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* =====================================================================
          PAGE 2 (AND PAGE 3 ONLY IF NEEDED) — 12-MÅNEDERS BUDGETMATRIX
         ===================================================================== */}
      <section className="print-page-break-before">
        <div className="pb-2 mb-2.5 border-b border-[#0F172A] flex items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[8.5px] font-medium text-[#64748B] tabular leading-none mb-1">
              {model.exportDateTimeFormatted}
            </div>
            <h2 className="text-[13px] font-semibold text-[#0F172A] tracking-[-0.01em]">
              {da
                ? `2. 12-Måneders Budgetmatrix (${model.year})`
                : `2. 12-Month Budget Matrix (${model.year})`}
            </h2>
            <p className="text-[9px] text-[#475569] mt-0.5">
              {workspace.workspaceName} · {model.modeLabel} ·{' '}
              {da
                ? 'Grupperet pr. udgiftskategori (uden rå enkeltposteringer)'
                : 'Grouped cleanly by expense category'}
            </p>
          </div>
          <div className="text-right text-[9px] text-[#475569] tabular shrink-0">
            <div className="font-semibold text-[#0F172A]">
              {da ? 'Budget år' : 'Budget year'} {model.year}
            </div>
            <div>
              {da ? 'Valuta:' : 'Currency:'} {currency}
            </div>
          </div>
        </div>

        <table className="bank-print-table w-full border-collapse border border-[#CBD5E1] tabular">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#94A3B8] text-[#0F172A]">
              <th className="text-left font-semibold">{da ? 'Kategori / Post' : 'Category / Line Item'}</th>
              {model.monthLabels.map((m) => (
                <th key={m} className="text-right font-semibold">
                  {m}
                </th>
              ))}
              <th className="text-right font-semibold bg-[#F1F5F9]">
                {da ? 'Hele året' : 'Full Year'}
              </th>
              <th className="text-right font-semibold bg-[#F1F5F9]">
                {da ? 'Gns./md.' : 'Avg./mo'}
              </th>
            </tr>
          </thead>
          <tbody>
            {/* INCOME SECTION */}
            <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
              <td colSpan={15} className="font-semibold text-[#0F172A] text-[8.5px] tracking-[0.03em] uppercase">
                {da ? 'Indtægter' : 'Income'}
              </td>
            </tr>
            {model.incomeRows.length === 0 ? (
              <tr className="border-b border-[#E2E8F0]">
                <td colSpan={15} className="text-[#64748B] italic">
                  {da ? 'Ingen registrerede indtægter' : 'No income items recorded'}
                </td>
              </tr>
            ) : (
              model.incomeRows.map((row) => (
                <tr key={row.id} className="border-b border-[#E2E8F0]">
                  <td className="text-[#0F172A] truncate">{row.label}</td>
                  {row.monthlyDkk.map((v, i) => (
                    <td key={i} className="text-right text-[#334155]">
                      {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                    </td>
                  ))}
                  <td className="text-right font-medium text-[#0F172A] bg-[#F8FAFC]">
                    {fmtCell(row.annualDkk, currency, eurRate)}
                  </td>
                  <td className="text-right text-[#475569] bg-[#F8FAFC]">
                    {fmtCell(row.avgMonthlyDkk, currency, eurRate)}
                  </td>
                </tr>
              ))
            )}
            <tr className="border-b border-[#94A3B8] bg-[#F8FAFC]">
              <td className="font-semibold text-[#0F172A]">
                {da ? 'Indtægter i alt' : 'Total Income'}
              </td>
              {model.totalIncomeMonthlyDkk.map((v, i) => (
                <td key={i} className="text-right font-semibold text-[#0F172A]">
                  {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                </td>
              ))}
              <td className="text-right font-semibold text-[#0F172A] bg-[#F1F5F9]">
                {fmtCell(s.totalIncomeDkk, currency, eurRate)}
              </td>
              <td className="text-right font-medium text-[#334155] bg-[#F1F5F9]">
                {fmtCell(s.avgMonthlyIncomeDkk, currency, eurRate)}
              </td>
            </tr>

            {/* EXPENSE CATEGORIES SECTION */}
            <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
              <td colSpan={15} className="font-semibold text-[#0F172A] text-[8.5px] tracking-[0.03em] uppercase">
                {da ? 'Udgiftskategorier' : 'Expense Categories'}
              </td>
            </tr>
            {model.expenseCategoryRows.length === 0 ? (
              <tr className="border-b border-[#E2E8F0]">
                <td colSpan={15} className="text-[#64748B] italic">
                  {da ? 'Ingen registrerede udgifter' : 'No expense categories recorded'}
                </td>
              </tr>
            ) : (
              model.expenseCategoryRows.map((row) => (
                <tr key={row.id} className="border-b border-[#E2E8F0]">
                  <td className="text-[#0F172A] truncate">
                    {row.label}
                    {row.itemCount && row.itemCount > 1 ? (
                      <span className="text-[#64748B] ml-1">({row.itemCount})</span>
                    ) : null}
                  </td>
                  {row.monthlyDkk.map((v, i) => (
                    <td key={i} className="text-right text-[#334155]">
                      {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                    </td>
                  ))}
                  <td className="text-right font-medium text-[#0F172A] bg-[#F8FAFC]">
                    {fmtCell(row.annualDkk, currency, eurRate)}
                  </td>
                  <td className="text-right text-[#475569] bg-[#F8FAFC]">
                    {fmtCell(row.avgMonthlyDkk, currency, eurRate)}
                  </td>
                </tr>
              ))
            )}

            {/* SAVINGS SECTION (if present) */}
            {(model.savingsRows.length > 0 || model.plannedSavingsGoalsMonthlyDkk > 0) && (
              <>
                <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1]">
                  <td colSpan={15} className="font-semibold text-[#0F172A] text-[8.5px] tracking-[0.03em] uppercase">
                    {da ? 'Opsparing' : 'Savings'}
                  </td>
                </tr>
                {model.savingsRows.length > 0 ? (
                  model.savingsRows.map((row) => (
                    <tr key={row.id} className="border-b border-[#E2E8F0]">
                      <td className="text-[#0F172A] truncate">{row.label}</td>
                      {row.monthlyDkk.map((v, i) => (
                        <td key={i} className="text-right text-[#334155]">
                          {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                        </td>
                      ))}
                      <td className="text-right font-medium text-[#0F172A] bg-[#F8FAFC]">
                        {fmtCell(row.annualDkk, currency, eurRate)}
                      </td>
                      <td className="text-right text-[#475569] bg-[#F8FAFC]">
                        {fmtCell(row.avgMonthlyDkk, currency, eurRate)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="border-b border-[#E2E8F0]">
                    <td className="text-[#0F172A]">
                      {da ? 'Opsparingsmål (planlagt)' : 'Savings goals (planned)'}
                    </td>
                    {Array.from({ length: 12 }, (_, i) => (
                      <td key={i} className="text-right text-[#334155]">
                        {fmtCell(model.plannedSavingsGoalsMonthlyDkk, currency, eurRate)}
                      </td>
                    ))}
                    <td className="text-right font-medium text-[#0F172A] bg-[#F8FAFC]">
                      {fmtCell(model.plannedSavingsGoalsMonthlyDkk * 12, currency, eurRate)}
                    </td>
                    <td className="text-right text-[#475569] bg-[#F8FAFC]">
                      {fmtCell(model.plannedSavingsGoalsMonthlyDkk, currency, eurRate)}
                    </td>
                  </tr>
                )}
              </>
            )}

            {/* TOTAL EXPENSES */}
            <tr className="border-b border-[#94A3B8] bg-[#F8FAFC]">
              <td className="font-semibold text-[#0F172A]">
                {da ? 'Budgetudgifter i alt' : 'Total Budget Expenses'}
              </td>
              {model.totalBudgetExpenseMonthlyDkk.map((v, i) => (
                <td key={i} className="text-right font-semibold text-[#0F172A]">
                  {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                </td>
              ))}
              <td className="text-right font-semibold text-[#0F172A] bg-[#F1F5F9]">
                {fmtCell(s.totalBudgetExpenseDkk, currency, eurRate)}
              </td>
              <td className="text-right font-medium text-[#334155] bg-[#F1F5F9]">
                {fmtCell(s.avgMonthlyExpenseDkk, currency, eurRate)}
              </td>
            </tr>

            {/* LIQUIDITY & TRANSFER FOOTER ROWS */}
            <tr className="border-b border-[#E2E8F0]">
              <td className="font-semibold text-[#0F172A]">
                {da ? 'Fast overførsel' : 'Fixed Transfer'}
              </td>
              {model.transferMonthlyDkk.map((v, i) => (
                <td key={i} className="text-right text-[#0F172A]">
                  {fmtCell(v, currency, eurRate, { dashIfZero: true })}
                </td>
              ))}
              <td className="text-right font-semibold text-[#0F172A] bg-[#F8FAFC]">
                {fmtCell(s.totalTransferDkk, currency, eurRate)}
              </td>
              <td className="text-right text-[#475569] bg-[#F8FAFC]">
                {fmtCell(s.currentAvgMonthlyTransferDkk, currency, eurRate)}
              </td>
            </tr>

            <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC]">
              <td className="font-semibold text-[#0F172A]">
                {da ? 'Budgetkonto slutsaldo' : 'Budget Account Closing'}
              </td>
              {model.budgetAccountEndMonthlyDkk.map((v, i) => (
                <td
                  key={i}
                  className={`text-right font-semibold ${
                    v < 0 ? 'text-[#B42840]' : 'text-[#0F172A]'
                  }`}
                >
                  {fmtCell(v, currency, eurRate)}
                </td>
              ))}
              <td
                className={`text-right font-semibold bg-[#F1F5F9] ${
                  s.budgetAccountYearEndDkk < 0 ? 'text-[#B42840]' : 'text-[#0F172A]'
                }`}
              >
                {fmtCell(s.budgetAccountYearEndDkk, currency, eurRate)}
              </td>
              <td className="text-right text-[#475569] bg-[#F1F5F9]">
                {fmtCell(avgBudgetAccountEndDkk, currency, eurRate)}
              </td>
            </tr>

            <tr>
              <td className="font-semibold text-[#0F172A]">
                {da ? 'Tilbage på lønkonto' : 'Remaining on Salary Acc.'}
              </td>
              {model.disposableSalaryMonthlyDkk.map((v, i) => (
                <td
                  key={i}
                  className={`text-right font-semibold ${
                    v < 0 ? 'text-[#B42840]' : 'text-[#157A5B]'
                  }`}
                >
                  {fmtCell(v, currency, eurRate)}
                </td>
              ))}
              <td
                className={`text-right font-semibold bg-[#F8FAFC] ${
                  disposableAnnualDkk < 0 ? 'text-[#B42840]' : 'text-[#157A5B]'
                }`}
              >
                {fmtCell(disposableAnnualDkk, currency, eurRate)}
              </td>
              <td
                className={`text-right font-semibold bg-[#F8FAFC] ${
                  disposableMonthlyDkk < 0 ? 'text-[#B42840]' : 'text-[#157A5B]'
                }`}
              >
                {fmtCell(disposableMonthlyDkk, currency, eurRate)}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Quiet Document Footer */}
        <div className="mt-3 pt-2 border-t border-[#CBD5E1] flex items-center justify-between text-[8.5px] text-[#64748B] tabular">
          <span>
            maybee budget · {workspace.workspaceName} ({da ? 'Budget år' : 'Budget year'} {model.year})
          </span>
          <span>
            {da
              ? `Udskrevet ${model.exportDateTimeFormatted} · Valuta: ${currency}`
              : `Generated ${model.exportDateTimeFormatted} · Currency: ${currency}`}
          </span>
        </div>
      </section>

      {/* =====================================================================
          OPTIONAL APPENDIX — ONLY WHEN USER EXPLICITLY ENABLES TRANSACTIONS
         ===================================================================== */}
      {includeTransactions && model.transactions.length > 0 && (
        <section className="print-page-break-before">
          <div className="pb-2 mb-2.5 border-b border-[#0F172A] flex items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[8.5px] font-medium text-[#64748B] tabular leading-none mb-1">
                {model.exportDateTimeFormatted}
              </div>
              <h2 className="text-[13px] font-semibold text-[#0F172A] tracking-[-0.01em]">
                {da
                  ? `3. Bilag: Enkeltposteringer (${model.transactions.length})`
                  : `3. Appendix: Individual Transactions (${model.transactions.length})`}
              </h2>
              <p className="text-[9px] text-[#475569] mt-0.5">
                {workspace.workspaceName} · {model.modeLabel}
              </p>
            </div>
            <div className="text-right text-[9px] text-[#475569] tabular shrink-0">
              <div className="font-semibold text-[#0F172A]">
                {da ? 'Budget år' : 'Budget year'} {model.year}
              </div>
              <div>
                {da ? 'Valuta:' : 'Currency:'} {currency}
              </div>
            </div>
          </div>

          <table className="bank-print-table w-full border-collapse border border-[#CBD5E1] tabular">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#94A3B8] text-[#0F172A]">
                <th className="text-left font-semibold">{da ? 'Dato' : 'Date'}</th>
                <th className="text-left font-semibold">{da ? 'Beskrivelse' : 'Description'}</th>
                <th className="text-left font-semibold">{da ? 'Kategori' : 'Category'}</th>
                <th className="text-left font-semibold">{da ? 'Type' : 'Type'}</th>
                <th className="text-left font-semibold">{da ? 'Status' : 'Status'}</th>
                <th className="text-right font-semibold">{da ? `Beløb (${currency})` : `Amount (${currency})`}</th>
              </tr>
            </thead>
            <tbody>
              {model.transactions.map((tx) => {
                const sign = tx.type === 'income' ? 1 : -1;
                const amt = model.vatEnabled ? tx.amountDkk : tx.enteredAmountDkk;
                return (
                  <tr key={tx.id} className="border-b border-[#E2E8F0]">
                    <td className="whitespace-nowrap text-[#475569]">{tx.date}</td>
                    <td className="text-[#0F172A]">{tx.description}</td>
                    <td className="text-[#475569]">{tx.category}</td>
                    <td className="text-[#475569]">{getTransactionTypeLabel(tx.type, language)}</td>
                    <td className="text-[#475569]">{getTransactionStatusLabel(tx.status, language)}</td>
                    <td
                      className={`text-right font-medium whitespace-nowrap ${
                        tx.type === 'income' ? 'text-[#157A5B]' : 'text-[#0F172A]'
                      }`}
                    >
                      {formatMoney(sign * amt, currency, { eurRate, signed: tx.type === 'income' })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
};
