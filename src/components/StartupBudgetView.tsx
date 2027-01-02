import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Link2,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AmountInputMode,
  CurrencyCode,
  LanguageCode,
  LoanAmortizationType,
  LoanRepaymentCadence,
  StartupBudgetData,
  StartupCostCategory,
  StartupCostItem,
  VatRateCode,
  WorkspaceDataset,
} from '../types/budget';
import {
  computeStartupBudgetSummary,
  computeWorkspaceAnnualSummary,
  getDefaultAnnualBasis,
} from '../utils/annualCalculations';
import { computeVatBreakdown, round2 } from '../utils/calculations';
import { convertToDkk, formatMoney } from '../utils/format';
import {
  ALL_VAT_RATES,
  CURRENT_ASSET_STARTUP_CATEGORIES,
  FIXED_ASSET_STARTUP_CATEGORIES,
  getAmountModeLabel,
  getStartupCategoryGroup,
  getStartupCategoryLabel,
  getStartupDebitGroupLabel,
  getVatRateShortLabel,
} from '../utils/i18n';
import { InlineEditableAmount } from './InlineEditableAmount';

interface StartupBudgetViewProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateFunding: (
    patch: Partial<
      Pick<
        StartupBudgetData,
        | 'startingCapitalDkk'
        | 'grantsOrInvestorDkk'
        | 'bankLoanDkk'
        | 'bankLoanType'
        | 'bankLoanTermMonths'
        | 'bankLoanGraceMonths'
        | 'bankLoanInterestRatePct'
        | 'bankLoanCadence'
        | 'bankLoanOriginationFeeDkk'
        | 'creditLineDkk'
      >
    >
  ) => void;
  onSetLiquidityReserve: (targetReserveDkk: number) => void;
  onAddStartupItem: (item: Omit<StartupCostItem, 'id'>) => void;
  onUpdateStartupItemAmount: (itemId: string, enteredAmountDkk: number) => void;
  onDeleteStartupItem: (itemId: string) => void;
  onAllocateSurplusToReserve: (
    surplusLiquidityDkk: number,
    switchToOperating?: boolean
  ) => void;
  onSwitchToOperating: () => void;
}

export const StartupBudgetView: React.FC<StartupBudgetViewProps> = ({
  workspace,
  language,
  currency,
  eurRate,
  onUpdateFunding,
  onSetLiquidityReserve,
  onAddStartupItem,
  onUpdateStartupItemAmount,
  onDeleteStartupItem,
  onAllocateSurplusToReserve,
  onSwitchToOperating,
}) => {
  const da = language === 'da';
  const startup = workspace.startupBudget;
  const summary = useMemo(() => computeStartupBudgetSummary(startup), [startup]);
  const operatingSummary = useMemo(
    () =>
      computeWorkspaceAnnualSummary(
        workspace,
        getDefaultAnnualBasis(workspace)
      ),
    [workspace]
  );

  // Add item form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<StartupCostCategory>('equipment');
  const [amountInput, setAmountInput] = useState('');
  const [amountInputMode, setAmountInputMode] = useState<AmountInputMode>('net');
  const [vatRateCode, setVatRateCode] = useState<VatRateCode>('25');
  const [notes, setNotes] = useState('');

  const fmt = (valDkk: number, signed = false) =>
    formatMoney(valDkk, currency, { eurRate, signed });

  const handleCategoryChange = (nextCat: StartupCostCategory) => {
    setCategory(nextCat);
    if (nextCat === 'reserve' || nextCat === 'deposit') {
      setVatRateCode('0');
      setAmountInputMode('gross');
    } else {
      setVatRateCode('25');
      setAmountInputMode('net');
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    const parsed = parseFloat(amountInput.replace(',', '.'));
    if (!trimmed || Number.isNaN(parsed) || parsed <= 0) return;

    const enteredDkk = round2(convertToDkk(parsed, currency, eurRate));
    if (category === 'reserve') {
      onSetLiquidityReserve(round2(summary.liquidityReserveDkk + enteredDkk));
    } else {
      onAddStartupItem({
        title: trimmed,
        category,
        enteredAmountDkk: enteredDkk,
        amountInputMode,
        vatRateCode,
        notes: notes.trim(),
      });
    }
    setTitle('');
    setAmountInput('');
    setNotes('');
  };

  const handleQuickAddPreset = (preset: {
    titleDa: string;
    titleEn: string;
    category: StartupCostCategory;
    vatRateCode: VatRateCode;
    amountInputMode: AmountInputMode;
  }) => {
    setTitle(da ? preset.titleDa : preset.titleEn);
    setCategory(preset.category);
    setVatRateCode(preset.vatRateCode);
    setAmountInputMode(preset.amountInputMode);
    const amountEl = document.getElementById('st-amt');
    if (amountEl instanceof HTMLInputElement) {
      amountEl.focus();
    }
  };

  const fixedAssetItems = useMemo(
    () =>
      (startup?.items ?? []).filter(
        (it) =>
          it.source !== 'establishment_loan_fee' &&
          getStartupCategoryGroup(it.category) === 'fixed_assets'
      ),
    [startup?.items]
  );

  const currentAssetNonReserveItems = useMemo(
    () =>
      (startup?.items ?? []).filter(
        (it) =>
          it.source !== 'establishment_loan_fee' &&
          getStartupCategoryGroup(it.category) === 'current_assets' &&
          it.category !== 'reserve'
      ),
    [startup?.items]
  );

  // Monthly average operating net burn for runway context
  const avgMonthlyOperatingBurn = Math.max(
    0,
    round2(
      (operatingSummary.totalBudgetExpenseDkk - operatingSummary.totalIncomeDkk) / 12
    )
  );
  const totalOperatingBufferDkk = round2(
    summary.liquidityReserveDkk + summary.surplusLiquidityDkk
  );
  const impliedRunwayMonths =
    avgMonthlyOperatingBurn > 0 && totalOperatingBufferDkk > 0
      ? totalOperatingBufferDkk / avgMonthlyOperatingBurn
      : null;

  const isBalanced =
    summary.fundingGapDkk < 0.5 && summary.surplusLiquidityDkk < 0.5;
  const hasGap = summary.fundingGapDkk >= 0.5;
  const hasSurplus = summary.surplusLiquidityDkk >= 0.5;
  const isReserveCategory = category === 'reserve';

  const periodUnitLabel =
    summary.loanCadence === 'quarterly'
      ? da
        ? 'kv.'
        : 'qtr'
      : da
      ? 'md.'
      : 'mo';

  const cashFinancingDkk = round2(
    summary.startingCapitalDkk + summary.grantsOrInvestorDkk + summary.bankLoanDkk
  );

  const syncedPartsCount =
    (summary.liquidityReserveDkk > 0 ? 1 : 0) +
    (summary.bankLoanDkk > 0 ? 1 : 0) +
    (summary.creditLineDkk > 0 ? 1 : 0);

  const renderDebitItemRow = (item: StartupCostItem) => {
    const bd = computeVatBreakdown(
      item.enteredAmountDkk,
      item.amountInputMode,
      item.vatRateCode
    );
    return (
      <tr key={item.id} className="group hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors">
        <td className="py-2.5 pl-5 pr-3">
          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{item.title}</div>
          {item.notes && (
            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{item.notes}</div>
          )}
        </td>
        <td className="py-2.5 px-3 text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
          {getStartupCategoryLabel(item.category, language)}
        </td>
        <td className="py-2.5 px-3 text-[#64748B] dark:text-[#94A3B8] tabular whitespace-nowrap">
          {getVatRateShortLabel(item.vatRateCode, language)}
        </td>
        <td className="py-2.5 px-3 text-right tabular text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
          {item.amountInputMode === 'net' ? (
            <InlineEditableAmount
              amountDkk={item.enteredAmountDkk}
              currency={currency}
              eurRate={eurRate}
              onSaveDkk={(val) => onUpdateStartupItemAmount(item.id, val)}
              title={item.title}
              className="font-medium text-[#0F172A] dark:text-[#F1F5F9]"
            />
          ) : (
            <span className="text-[#334155] dark:text-[#CBD5E1]">{fmt(bd.netDkk)}</span>
          )}
        </td>
        <td className="py-2.5 px-3 text-right tabular text-[#4338CA] dark:text-[#93A8E8] whitespace-nowrap">
          {bd.vatDkk > 0.005 ? fmt(bd.vatDkk) : '—'}
        </td>
        <td className="py-2.5 px-3 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
          {item.amountInputMode === 'gross' ? (
            <InlineEditableAmount
              amountDkk={item.enteredAmountDkk}
              currency={currency}
              eurRate={eurRate}
              onSaveDkk={(val) => onUpdateStartupItemAmount(item.id, val)}
              title={item.title}
              className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
            />
          ) : (
            fmt(bd.grossDkk)
          )}
        </td>
        <td className="no-print py-2.5 pl-2 pr-5 text-right">
          <button
            type="button"
            onClick={() => onDeleteStartupItem(item.id)}
            aria-label={da ? 'Slet post' : 'Delete item'}
            className="w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] hover:bg-[#FFF1F2] dark:hover:bg-[#4C1423]/70 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </td>
      </tr>
    );
  };

  const { annuity: annuitySchedule, serial: serialSchedule } =
    summary.loanComparison;
  const maxGraceMonths = Math.max(0, summary.loanTermMonths - 1);

  return (
    <div className="flex flex-col gap-5">
      {/* Header & Executive 4-KPI Strip */}
      <section className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onSwitchToOperating}
              className="no-print h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8]" />
              <span>
                {da ? 'Skift til Driftsbudget' : 'Switch to Operating Budget'}
              </span>
            </button>
            <div>
              <h2 className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em]">
                {da
                  ? `Etableringsbudget (Debet & Kredit) · ${workspace.workspaceName}`
                  : `Startup Budget (Debit & Credit) · ${workspace.workspaceName}`}
              </h2>
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {da
                  ? 'Én samlet kilde til sandhed: Anvendelse (Debet), Finansiering (Kredit) og direkte kobling til Driftsbudgettet.'
                  : 'Single source of truth: Capital Uses (Debit), Financing (Credit), and direct Operating Budget synchronization.'}
              </p>
            </div>
          </div>

          {/* Calm sync status indicator */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0" />
            <span>
              {da ? 'Synkroniseret med Driftsbudget' : 'Synced with Operating Budget'}
            </span>
            {syncedPartsCount > 0 && (
              <span className="text-[#64748B] dark:text-[#94A3B8] font-normal tabular">
                ·{' '}
                {da
                  ? `${syncedPartsCount} ${syncedPartsCount === 1 ? 'kobling' : 'koblinger'}`
                  : `${syncedPartsCount} ${syncedPartsCount === 1 ? 'link' : 'links'}`}
              </span>
            )}
          </div>
        </div>

        {/* Top 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
          <div className="px-5 py-4">
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
              {da
                ? 'Kapitalbehov (Anvendelse / Debet)'
                : 'Capital Required (Uses / Debit)'}
            </div>
            <div className="mt-1 text-[20px] font-semibold tracking-tight tabular text-[#0F172A] dark:text-[#F1F5F9]">
              {fmt(summary.totalGrossRequiredDkk)}
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
              {da ? 'Netto (CAPEX):' : 'Net (CAPEX):'}{' '}
              <strong className="font-medium text-[#475569] dark:text-[#94A3B8]">
                {fmt(summary.totalNetCapexDkk)}
              </strong>
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
              {da ? 'Købsmoms til gode (25%)' : 'Recoverable Input VAT (25%)'}
            </div>
            <div className="mt-1 text-[20px] font-semibold tracking-tight tabular text-[#4338CA] dark:text-[#93A8E8]">
              {fmt(summary.totalInputVatDkk)}
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {da
                ? 'Udlægges ved opstart · Refunderes via første momsangivelse'
                : 'Paid up front · Reclaimed on first Danish VAT filing'}
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
              {da ? 'Finansiering (Kredit)' : 'Financing (Credit)'}
            </div>
            <div className="mt-1 text-[20px] font-semibold tracking-tight tabular text-[#0F172A] dark:text-[#F1F5F9]">
              {fmt(summary.totalAvailableCapitalDkk)}
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
              {da ? 'Kontant kapital:' : 'Cash funding:'}{' '}
              <strong className="font-medium text-[#475569] dark:text-[#94A3B8]">
                {fmt(cashFinancingDkk)}
              </strong>
              {summary.creditLineDkk > 0 && (
                <>
                  {' · '}
                  {da ? 'Kreditbuffer:' : 'Credit buffer:'}{' '}
                  <strong className="font-medium text-[#475569] dark:text-[#94A3B8]">
                    {fmt(summary.creditLineDkk)}
                  </strong>
                </>
              )}
            </div>
          </div>

          <div className="px-5 py-4 bg-[#F8FAFC]/60 dark:bg-[#0F172A]/60">
            <div
              className={`text-[11px] font-medium uppercase tracking-[0.04em] ${
                hasGap ? 'text-[#BE123C] dark:text-[#FB7185]' : 'text-[#059669] dark:text-[#34D399]'
              }`}
            >
              {hasGap
                ? da
                  ? 'Balance / Manglende finansiering'
                  : 'Balance / Funding Gap'
                : hasSurplus
                ? da
                  ? 'Balance / Overskydende likviditet'
                  : 'Balance / Surplus Liquidity'
                : da
                ? 'Balance (Debet = Kredit)'
                : 'Balanced (Debit = Credit)'}
            </div>
            <div
              className={`mt-1 text-[20px] font-semibold tracking-tight tabular ${
                hasGap ? 'text-[#BE123C] dark:text-[#FB7185]' : 'text-[#059669] dark:text-[#34D399]'
              }`}
            >
              {hasGap
                ? fmt(-summary.fundingGapDkk, true)
                : isBalanced
                ? fmt(0)
                : fmt(summary.surplusLiquidityDkk, true)}
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
              {impliedRunwayMonths !== null
                ? da
                  ? `~${impliedRunwayMonths.toFixed(1)} mdr. driftsbuffer inkl. reserve`
                  : `~${impliedRunwayMonths.toFixed(1)} mo operating buffer incl. reserve`
                : summary.liquidityReserveDkk > 0
                ? da
                  ? `Likviditetsreserve i drift: ${fmt(summary.liquidityReserveDkk)}`
                  : `Operating reserve linked: ${fmt(summary.liquidityReserveDkk)}`
                : da
                ? 'Sæt evt. likviditetsreserve nedenfor'
                : 'Set an operating reserve below'}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION A: ANVENDELSE (DEBET / KAPITALBEHOV) */}
      <section className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {da
                ? 'A. Anvendelse (Debet / Kapitalbehov)'
                : 'A. Capital Uses (Debit / Capital Required)'}
            </h3>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {da
                ? 'Anlægsaktiver & indretning samt omsætningsaktiver & opstart — klik på et beløb for at redigere direkte.'
                : 'Fixed assets & fit-out plus current assets & setup — click any amount to edit inline.'}
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-[#64748B] dark:text-[#94A3B8] mr-1">
              {da ? 'Hurtig udfyldning:' : 'Quick fill:'}
            </span>
            {[
              {
                titleDa: 'Depositum (lokaler)',
                titleEn: 'Premises deposit',
                category: 'deposit' as StartupCostCategory,
                vatRateCode: '0' as VatRateCode,
                amountInputMode: 'gross' as AmountInputMode,
              },
              {
                titleDa: 'IT-udstyr',
                titleEn: 'IT equipment',
                category: 'it' as StartupCostCategory,
                vatRateCode: '25' as VatRateCode,
                amountInputMode: 'net' as AmountInputMode,
              },
              {
                titleDa: 'Varelager ved opstart',
                titleEn: 'Initial inventory',
                category: 'inventory' as StartupCostCategory,
                vatRateCode: '25' as VatRateCode,
                amountInputMode: 'net' as AmountInputMode,
              },
              {
                titleDa: 'Rådgivning (revisor/advokat)',
                titleEn: 'Advisory (accountant/legal)',
                category: 'legal' as StartupCostCategory,
                vatRateCode: '25' as VatRateCode,
                amountInputMode: 'net' as AmountInputMode,
              },
            ].map((preset) => (
              <button
                key={preset.category}
                type="button"
                onClick={() => handleQuickAddPreset(preset)}
                className="h-6 px-2 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#334155]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap"
              >
                + {da ? preset.titleDa : preset.titleEn}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Add Form */}
        <form
          onSubmit={handleAdd}
          className="no-print px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
        >
          <div className="md:col-span-3">
            <label
              htmlFor="st-title"
              className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
            >
              {da ? 'Anvendelsespost (Debet)' : 'Use / Asset Item (Debit)'}
            </label>
            <input
              id="st-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                da
                  ? 'f.eks. Depositum, Indretning, Varelager'
                  : 'e.g. Deposit, Fit-out, Inventory'
              }
              className="w-full h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="st-cat"
              className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
            >
              {da ? 'Gruppe & kategori' : 'Group & category'}
            </label>
            <select
              id="st-cat"
              value={category}
              onChange={(e) =>
                handleCategoryChange(e.target.value as StartupCostCategory)
              }
              className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
            >
              <optgroup
                label={getStartupDebitGroupLabel('fixed_assets', language)}
              >
                {FIXED_ASSET_STARTUP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getStartupCategoryLabel(cat, language)}
                  </option>
                ))}
              </optgroup>
              <optgroup
                label={getStartupDebitGroupLabel('current_assets', language)}
              >
                {CURRENT_ASSET_STARTUP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getStartupCategoryLabel(cat, language)}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="st-amt"
              className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
            >
              {da ? `Beløb (${currency})` : `Amount (${currency})`}
            </label>
            <input
              id="st-amt"
              type="number"
              step="any"
              min="0"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="25000"
              className="w-full h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular"
            />
          </div>

          <div className="md:col-span-1">
            <label
              htmlFor="st-mode"
              className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
            >
              {da ? 'Tilstand' : 'Basis'}
            </label>
            <select
              id="st-mode"
              value={isReserveCategory ? 'gross' : amountInputMode}
              disabled={isReserveCategory}
              onChange={(e) =>
                setAmountInputMode(e.target.value as AmountInputMode)
              }
              className="w-full h-8 px-1.5 text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] disabled:bg-[#F1F5F9] dark:disabled:bg-[#0F172A] disabled:text-[#64748B] dark:disabled:text-[#475569]"
            >
              <option value="net">{getAmountModeLabel('net', language)}</option>
              <option value="gross">
                {getAmountModeLabel('gross', language)}
              </option>
            </select>
          </div>

          <div className="md:col-span-1">
            <label
              htmlFor="st-vat"
              className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
            >
              {da ? 'Moms' : 'VAT'}
            </label>
            <select
              id="st-vat"
              value={isReserveCategory ? '0' : vatRateCode}
              disabled={isReserveCategory}
              onChange={(e) => setVatRateCode(e.target.value as VatRateCode)}
              className="w-full h-8 px-1.5 text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] disabled:bg-[#F1F5F9] dark:disabled:bg-[#0F172A] disabled:text-[#64748B] dark:disabled:text-[#475569]"
            >
              {ALL_VAT_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {getVatRateShortLabel(rate, language)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{da ? 'Tilføj post' : 'Add item'}</span>
            </button>
          </div>
        </form>

        {/* Debet Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 pl-5 pr-3">
                  {da ? 'Postering' : 'Line item'}
                </th>
                <th className="py-2.5 px-3">{da ? 'Kategori' : 'Category'}</th>
                <th className="py-2.5 px-3">{da ? 'Moms' : 'VAT'}</th>
                <th className="py-2.5 px-3 text-right">
                  {da ? 'Netto (CAPEX)' : 'Net (CAPEX)'}
                </th>
                <th className="py-2.5 px-3 text-right">
                  {da ? 'Købsmoms' : 'Input VAT'}
                </th>
                <th className="py-2.5 px-3 text-right">
                  {da ? 'Brutto / Likviditetsbehov' : 'Gross / Cash Needed'}
                </th>
                <th className="no-print py-2.5 pl-2 pr-5 text-right w-12" />
              </tr>
            </thead>

            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {/* Group A1: Anlægsaktiver & indretning */}
              <tr className="bg-[#F8FAFC]/90 dark:bg-[#0F172A]/90 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                <td
                  colSpan={7}
                  className="py-2 px-5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#334155] dark:text-[#CBD5E1]"
                >
                  {getStartupDebitGroupLabel('fixed_assets', language)}
                  <span className="ml-2 font-normal normal-case tracking-normal text-[#64748B] dark:text-[#94A3B8]">
                    {da
                      ? '(Depositum 0% moms, istandsættelse/indretning, IT-udstyr, inventar & møbler)'
                      : '(Deposit 0% VAT, fit-out, IT equipment, furniture & fixtures)'}
                  </span>
                </td>
              </tr>

              {fixedAssetItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-4 px-5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]"
                  >
                    {da
                      ? 'Ingen anlægsaktiver endnu — tilføj f.eks. depositum, indretning, IT-udstyr eller inventar ovenfor.'
                      : 'No fixed assets yet — add deposits, fit-out, IT equipment, or fixtures above.'}
                  </td>
                </tr>
              ) : (
                fixedAssetItems.map(renderDebitItemRow)
              )}

              <tr className="bg-[#F8FAFC]/50 dark:bg-[#0F172A]/50 border-t border-[#E2E8F0] dark:border-[#1E293B] font-medium">
                <td colSpan={3} className="py-2 pl-5 pr-3 text-[#334155] dark:text-[#CBD5E1]">
                  {da
                    ? 'Subtotal · Anlægsaktiver & indretning'
                    : 'Subtotal · Fixed assets & fit-out'}
                </td>
                <td className="py-2 px-3 text-right tabular text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                  {fmt(summary.fixedAssetsNetDkk)}
                </td>
                <td className="py-2 px-3 text-right tabular text-[#4338CA] dark:text-[#93A8E8] whitespace-nowrap">
                  {summary.fixedAssetsVatDkk > 0.005
                    ? fmt(summary.fixedAssetsVatDkk)
                    : '—'}
                </td>
                <td className="py-2 px-3 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                  {fmt(summary.fixedAssetsGrossDkk)}
                </td>
                <td className="no-print py-2 pr-5" />
              </tr>

              {/* Group A2: Omsætningsaktiver & opstart */}
              <tr className="bg-[#F8FAFC]/90 dark:bg-[#0F172A]/90 border-t border-b border-[#E2E8F0] dark:border-[#1E293B]">
                <td
                  colSpan={7}
                  className="py-2 px-5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#334155] dark:text-[#CBD5E1]"
                >
                  {getStartupDebitGroupLabel('current_assets', language)}
                  <span className="ml-2 font-normal normal-case tracking-normal text-[#64748B] dark:text-[#94A3B8]">
                    {da
                      ? '(Varelager, markedsføring/hjemmeside, rådgivning, stiftelsesomkostninger, likviditetsreserve)'
                      : '(Inventory, marketing/website, advisory, loan setup fee, liquidity reserve)'}
                  </span>
                </td>
              </tr>

              {currentAssetNonReserveItems.map(renderDebitItemRow)}

              {/* Auto-synced Loan Origination Fee Row (source: 'establishment_loan_fee') */}
              {summary.loanOriginationFeeDkk > 0 && (
                <tr
                  data-source="establishment_loan_fee"
                  className="bg-[#F8FAFC]/60 dark:bg-[#0F172A]/60 hover:bg-[#F1F5F9]/70 dark:hover:bg-[#1E293B] transition-colors"
                >
                  <td className="py-2.5 pl-5 pr-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Lock
                        aria-hidden="true"
                        className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8] shrink-0"
                      />
                      <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                        {da
                          ? 'Låne-/stiftelsesomkostninger (erhvervslån)'
                          : 'Loan origination / setup fee (bank loan)'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8]">
                        <Link2 className="w-3 h-3 shrink-0" />
                        <span>
                          {da
                            ? 'Auto-synkroniseret fra Erhvervslån'
                            : 'Auto-synced from Bank Loan'}
                        </span>
                      </span>
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      {da
                        ? 'Engangsgebyr ved låneoptagelse i sektion B (0% moms · Skrivebeskyttet · Ingen dobbeltregning).'
                        : 'One-time fee from Section B bank loan (0% VAT · Read-only · Zero double-counting).'}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                    {da ? 'Låneomkostning' : 'Loan fee'}
                  </td>
                  <td className="py-2.5 px-3 text-[#64748B] dark:text-[#94A3B8] tabular whitespace-nowrap">
                    {getVatRateShortLabel('0', language)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                    {fmt(summary.loanOriginationFeeDkk)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular text-[#94A3B8] dark:text-[#64748B] whitespace-nowrap">
                    —
                  </td>
                  <td className="py-2.5 px-3 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                    {fmt(summary.loanOriginationFeeDkk)}
                  </td>
                  <td className="no-print py-2.5 pl-2 pr-5 text-right">
                    <span
                      title={
                        da
                          ? 'Redigér stiftelsesomkostning under Erhvervslån i sektion B'
                          : 'Edit origination fee under Bank Loan in Section B'
                      }
                      className="inline-flex items-center justify-center w-7 h-7 text-[#94A3B8] dark:text-[#64748B]"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
                  </td>
                </tr>
              )}

              {/* Dedicated Linked Liquidity Reserve Row (source: 'establishment_reserve') */}
              <tr
                data-source="establishment_reserve"
                className="bg-[#F8FAFC]/40 dark:bg-[#0F172A]/40 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors"
              >
                <td className="py-2.5 pl-5 pr-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      {da
                        ? 'Likviditetsreserve (kassebeholdning)'
                        : 'Liquidity reserve (cash on hand)'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#157A5B] dark:text-[#34D399]">
                      <Link2 className="w-3 h-3 shrink-0" />
                      <span>
                        {da
                          ? 'Koblet som Startsaldo (Primo) i Driftsbudget'
                          : 'Linked as Opening Balance (Primo) in Operating Budget'}
                      </span>
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Overføres direkte som initial Startsaldo (Primo) i Driftsbudget (0% moms · Ikke omsætning · Ingen dobbeltregning).'
                      : 'Flows directly into Operating Budget as initial Opening Balance (0% VAT · Not revenue · Zero double-counting).'}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                  {getStartupCategoryLabel('reserve', language)}
                </td>
                <td className="py-2.5 px-3 text-[#64748B] dark:text-[#94A3B8] tabular whitespace-nowrap">
                  {getVatRateShortLabel('0', language)}
                </td>
                <td className="py-2.5 px-3 text-right tabular text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                  {fmt(summary.liquidityReserveDkk)}
                </td>
                <td className="py-2.5 px-3 text-right tabular text-[#94A3B8] dark:text-[#64748B] whitespace-nowrap">
                  —
                </td>
                <td className="py-2.5 px-3 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                  <InlineEditableAmount
                    amountDkk={summary.liquidityReserveDkk}
                    currency={currency}
                    eurRate={eurRate}
                    onSaveDkk={onSetLiquidityReserve}
                    showEditIcon
                    title={
                      da
                        ? 'Redigér likviditetsreserve (kassebeholdning)'
                        : 'Edit liquidity reserve (cash on hand)'
                    }
                    className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </td>
                <td className="no-print py-2.5 pl-2 pr-5 text-right">
                  {summary.liquidityReserveDkk > 0 && (
                    <button
                      type="button"
                      onClick={() => onSetLiquidityReserve(0)}
                      aria-label={da ? 'Nulstil reserve' : 'Clear reserve'}
                      title={
                        da
                          ? 'Nulstil likviditetsreserve'
                          : 'Clear liquidity reserve'
                      }
                      className="w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] hover:bg-[#FFF1F2] dark:hover:bg-[#4C1423]/70 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>

              <tr className="bg-[#F8FAFC]/50 dark:bg-[#0F172A]/50 border-t border-[#E2E8F0] dark:border-[#1E293B] font-medium">
                <td colSpan={3} className="py-2 pl-5 pr-3 text-[#334155] dark:text-[#CBD5E1]">
                  {da
                    ? 'Subtotal · Omsætningsaktiver & opstart'
                    : 'Subtotal · Current assets & setup'}
                </td>
                <td className="py-2 px-3 text-right tabular text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                  {fmt(summary.currentAssetsNetDkk)}
                </td>
                <td className="py-2 px-3 text-right tabular text-[#4338CA] dark:text-[#93A8E8] whitespace-nowrap">
                  {summary.currentAssetsVatDkk > 0.005
                    ? fmt(summary.currentAssetsVatDkk)
                    : '—'}
                </td>
                <td className="py-2 px-3 text-right tabular font-semibold text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                  {fmt(summary.currentAssetsGrossDkk)}
                </td>
                <td className="no-print py-2 pr-5" />
              </tr>
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] font-semibold">
                <td colSpan={3} className="py-3 pl-5 pr-3 text-[#0F172A] dark:text-[#F1F5F9]">
                  {da
                    ? 'I alt anvendelse (Debet)'
                    : 'Total Capital Uses (Debit)'}
                </td>
                <td className="py-3 px-3 text-right tabular text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                  {fmt(summary.totalNetCapexDkk)}
                </td>
                <td className="py-3 px-3 text-right tabular text-[#4338CA] dark:text-[#93A8E8] whitespace-nowrap">
                  {fmt(summary.totalInputVatDkk)}
                </td>
                <td className="py-3 px-3 text-right tabular text-[13px] text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                  {fmt(summary.totalGrossRequiredDkk)}
                </td>
                <td className="no-print py-3 pr-5" />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* SECTION B: FINANSIERING (KREDIT / KAPITALFREMSKAFFELSE) */}
      <section className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {da
                ? 'B. Finansiering (Kredit / Kapitalfremskaffelse)'
                : 'B. Financing Sources (Credit / Capital Raised)'}
            </h3>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {da
                ? 'Eget indskud, erhvervslån (Annuitet eller Serielån), kassekredit og evt. tilskud — synkroniseres automatisk til Driftsbudget.'
                : 'Owner equity, business bank loan (Annuity or Serial), credit facility, and optional grants — synced automatically to Operating Budget.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 pl-5 pr-3 w-[250px]">
                  {da ? 'Finansieringskilde' : 'Financing source'}
                </th>
                <th className="py-2.5 px-3">
                  {da
                    ? 'Vilkår, afvikling & kobling til Driftsbudget'
                    : 'Terms, amortization & Operating Budget link'}
                </th>
                <th className="py-2.5 pl-3 pr-5 text-right w-[170px]">
                  {da ? 'Beløb (Kredit)' : 'Amount (Credit)'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {/* Row 1: Eget indskud (egenkapital / opsparing) */}
              <tr className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors">
                <td className="py-3 pl-5 pr-3 align-top">
                  <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? 'Eget indskud (egenkapital / opsparing)'
                      : 'Owner equity (own savings)'}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Kontant indskud eller egen opsparing til virksomhedens opstart'
                      : 'Cash equity contribution or personal savings for startup'}
                  </div>
                </td>
                <td className="py-3 px-3 align-top text-[#64748B] dark:text-[#94A3B8]">
                  {da
                    ? 'Egenkapital · Ingen faste afdrag eller renter i Driftsbudgettet'
                    : 'Owner equity · No fixed principal or interest repayments in Operating Budget'}
                </td>
                <td className="py-3 pl-3 pr-5 text-right align-top tabular whitespace-nowrap">
                  <InlineEditableAmount
                    amountDkk={summary.startingCapitalDkk}
                    currency={currency}
                    eurRate={eurRate}
                    showEditIcon
                    onSaveDkk={(val) =>
                      onUpdateFunding({ startingCapitalDkk: val })
                    }
                    title={
                      da
                        ? 'Redigér eget indskud (egenkapital)'
                        : 'Edit owner equity'
                    }
                    className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </td>
              </tr>

              {/* Row 2: Erhvervslån i banken (Annuitet & Serielån + Afdragsfrihed + Stiftelsesomkostning) */}
              <tr className="hover:bg-[#F8FAFC]/50 dark:hover:bg-[#1E293B]/50 transition-colors">
                <td className="py-3.5 pl-5 pr-3 align-top">
                  <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da ? 'Erhvervslån i banken' : 'Business bank loan'}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Hovedstol til højre · Afdrag og renter skubbes særskilt til Driftsbudget'
                      : 'Principal on right · Principal and interest sync separately to Operating Budget'}
                  </div>
                </td>
                <td className="py-3.5 px-3 align-top">
                  {/* Structured Loan Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Lånetype segmented switch (Annuitet | Serielån) */}
                    <div
                      role="group"
                      aria-label={da ? 'Lånetype' : 'Loan type'}
                      className="no-print inline-flex items-center p-0.5 bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[11px]"
                    >
                      {(
                        [
                          {
                            id: 'annuity' as LoanAmortizationType,
                            label: da ? 'Annuitet' : 'Annuity',
                          },
                          {
                            id: 'serial' as LoanAmortizationType,
                            label: da ? 'Serielån' : 'Serial',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = summary.loanType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onUpdateFunding({ bankLoanType: opt.id })
                            }
                            className={`h-6 px-2.5 rounded-[4px] font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] shadow-sm'
                                : 'bg-transparent text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#334155]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      <span>{da ? 'Løbetid (md.):' : 'Term (mo):'}</span>
                      <input
                        type="number"
                        min={1}
                        max={360}
                        step={1}
                        value={summary.loanTermMonths}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          if (Number.isFinite(v) && v >= 1) {
                            onUpdateFunding({ bankLoanTermMonths: v });
                          }
                        }}
                        aria-label={
                          da ? 'Løbetid i måneder' : 'Loan term in months'
                        }
                        className="no-print w-16 h-7 px-2 text-right text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular"
                      />
                    </label>

                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      <span>{da ? 'Rente (% p.a.):' : 'Interest (% p.a.):'}</span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step={0.1}
                        value={summary.loanInterestRatePct}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v >= 0) {
                            onUpdateFunding({ bankLoanInterestRatePct: v });
                          }
                        }}
                        aria-label={
                          da ? 'Årlig rente i procent' : 'Annual interest rate'
                        }
                        className="no-print w-16 h-7 px-2 text-right text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular"
                      />
                    </label>

                    <select
                      value={summary.loanCadence}
                      onChange={(e) =>
                        onUpdateFunding({
                          bankLoanCadence: e.target.value as LoanRepaymentCadence,
                        })
                      }
                      aria-label={da ? 'Terminsrytme' : 'Payment cadence'}
                      className="no-print h-7 px-2 text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      <option value="monthly">
                        {da ? 'Månedlig termin' : 'Monthly'}
                      </option>
                      <option value="quarterly">
                        {da ? 'Kvartalsvis termin' : 'Quarterly'}
                      </option>
                    </select>

                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      <span>{da ? 'Afdragsfrihed (md.):' : 'Grace (mo):'}</span>
                      <input
                        type="number"
                        min={0}
                        max={maxGraceMonths}
                        step={1}
                        value={summary.loanGraceMonths}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          if (Number.isFinite(v) && v >= 0) {
                            onUpdateFunding({
                              bankLoanGraceMonths: Math.min(v, maxGraceMonths),
                            });
                          }
                        }}
                        aria-label={
                          da ? 'Afdragsfrihed i måneder' : 'Grace period in months'
                        }
                        className="no-print w-14 h-7 px-2 text-right text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular"
                      />
                    </label>

                    <div className="inline-flex items-center gap-1.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      <span>
                        {da ? 'Stiftelsesomkostning / gebyr:' : 'Origination fee:'}
                      </span>
                      <span className="inline-flex items-center h-7 px-2 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827]">
                        <InlineEditableAmount
                          amountDkk={summary.loanOriginationFeeDkk}
                          currency={currency}
                          eurRate={eurRate}
                          showEditIcon
                          onSaveDkk={(val) =>
                            onUpdateFunding({
                              bankLoanOriginationFeeDkk: Math.max(0, val),
                            })
                          }
                          title={
                            da
                              ? 'Redigér stiftelsesomkostning / lånegebyr'
                              : 'Edit loan origination fee'
                          }
                          className="text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9]"
                        />
                      </span>
                    </div>
                  </div>

                  {/* Live Sync Line */}
                  <div className="mt-2 text-[11px]">
                    {summary.bankLoanDkk > 0 ? (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#3A4C86] dark:text-[#93A8E8] font-medium">
                        <span className="inline-flex items-center gap-1">
                          <Link2 className="w-3 h-3 shrink-0" />
                          <span>
                            {da
                              ? 'Synkroniseret til Driftsbudget (0% moms):'
                              : 'Synced to Operating Budget (0% VAT):'}
                          </span>
                        </span>
                        <span className="tabular text-[#0F172A] dark:text-[#F1F5F9]">
                          {da ? 'Afdrag (År 1):' : 'Principal (Yr 1):'}{' '}
                          {fmt(summary.loanAnnualPrincipalDkk)}
                        </span>
                        <span className="text-[#CBD5E1] dark:text-[#334155]">·</span>
                        <span className="tabular text-[#0F172A] dark:text-[#F1F5F9]">
                          {da ? 'Renter (År 1):' : 'Interest (Yr 1):'}{' '}
                          {fmt(summary.loanAnnualInterestDkk)}
                        </span>
                        {summary.loanOriginationFeeDkk > 0 && (
                          <>
                            <span className="text-[#CBD5E1] dark:text-[#334155]">·</span>
                            <span className="text-[#475569] dark:text-[#94A3B8] font-normal">
                              {da
                                ? `Stiftelsesgebyr (${fmt(summary.loanOriginationFeeDkk)}) medtaget under Debet`
                                : `Setup fee (${fmt(summary.loanOriginationFeeDkk)}) linked under Debit`}
                            </span>
                          </>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#64748B] dark:text-[#94A3B8]">
                        {da
                          ? 'Angiv hovedstol til højre for automatisk beregning af Afdrag & Renter i Driftsbudgettet'
                          : 'Enter loan principal on the right to sync Principal & Interest rows to Operating Budget'}
                      </span>
                    )}
                  </div>

                  {/* Compact "Sammenlign begge" Liquidity Trade-off Panel */}
                  {summary.bankLoanDkk > 0 && (
                    <div className="mt-2.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#334155] dark:text-[#CBD5E1]">
                          {da
                            ? 'Sammenlign begge · Annuitet vs. Serielån'
                            : 'Compare both · Annuity vs. Serial loan'}
                        </span>
                        <span className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
                          {summary.loanTermMonths} {da ? 'md.' : 'mo'} ·{' '}
                          {summary.loanInterestRatePct}% p.a.
                          {summary.loanGraceMonths > 0
                            ? da
                              ? ` · ${summary.loanGraceMonths} md. afdragsfri`
                              : ` · ${summary.loanGraceMonths} mo grace`
                            : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {/* Annuitet card */}
                        <div
                          className={`rounded border px-2.5 py-2 bg-[#FFFFFF] dark:bg-[#111827] ${
                            summary.loanType === 'annuity'
                              ? 'border-[#0F172A] dark:border-[#94A3B8]'
                              : 'border-[#E2E8F0] dark:border-[#1E293B]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {da ? 'Annuitet' : 'Annuity'}
                            </span>
                            {summary.loanType === 'annuity' ? (
                              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#0F172A] dark:text-[#F1F5F9]">
                                {da ? 'Valgt' : 'Active'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateFunding({ bankLoanType: 'annuity' })
                                }
                                className="no-print text-[10.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8] hover:underline"
                              >
                                {da ? 'Vælg annuitet' : 'Use annuity'}
                              </button>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8] tabular">
                            {da ? '1. termin:' : '1st period:'}{' '}
                            <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                              {fmt(annuitySchedule.firstPeriodPaymentDkk)}/
                              {periodUnitLabel}
                            </strong>{' '}
                            → {da ? 'Sidste:' : 'Final:'}{' '}
                            <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                              {fmt(annuitySchedule.lastPeriodPaymentDkk)}/
                              {periodUnitLabel}
                            </strong>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                            {da ? 'Samlede renter:' : 'Total interest:'}{' '}
                            <strong className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                              {fmt(annuitySchedule.totalLifetimeInterestDkk)}
                            </strong>
                            {' · '}
                            {da
                              ? 'Fast ydelse, stigende afdrag'
                              : 'Fixed payment, rising principal'}
                          </div>
                        </div>

                        {/* Serielån card */}
                        <div
                          className={`rounded border px-2.5 py-2 bg-[#FFFFFF] dark:bg-[#111827] ${
                            summary.loanType === 'serial'
                              ? 'border-[#0F172A] dark:border-[#94A3B8]'
                              : 'border-[#E2E8F0] dark:border-[#1E293B]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {da ? 'Serielån' : 'Serial loan'}
                            </span>
                            {summary.loanType === 'serial' ? (
                              <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[#0F172A] dark:text-[#F1F5F9]">
                                {da ? 'Valgt' : 'Active'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateFunding({ bankLoanType: 'serial' })
                                }
                                className="no-print text-[10.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8] hover:underline"
                              >
                                {da ? 'Vælg serielån' : 'Use serial'}
                              </button>
                            )}
                          </div>
                          <div className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8] tabular">
                            {da ? '1. termin:' : '1st period:'}{' '}
                            <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                              {fmt(serialSchedule.firstPeriodPaymentDkk)}/
                              {periodUnitLabel}
                            </strong>{' '}
                            → {da ? 'Sidste:' : 'Final:'}{' '}
                            <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                              {fmt(serialSchedule.lastPeriodPaymentDkk)}/
                              {periodUnitLabel}
                            </strong>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                            {da ? 'Samlede renter:' : 'Total interest:'}{' '}
                            <strong className="font-medium text-[#334155] dark:text-[#CBD5E1]">
                              {fmt(serialSchedule.totalLifetimeInterestDkk)}
                            </strong>
                            {' · '}
                            {da
                              ? 'Fast afdrag, faldende ydelse'
                              : 'Fixed principal, falling payment'}
                          </div>
                        </div>
                      </div>

                      {/* Liquidity trade-off insight */}
                      <div className="mt-2 text-[11px] text-[#475569] dark:text-[#94A3B8] tabular">
                        {summary.loanInterestRatePct > 0 &&
                        summary.loanComparison.interestSavingsSerialDkk > 0.5 ? (
                          da ? (
                            <>
                              <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                                Likviditetsafvejning:
                              </strong>{' '}
                              Serielån sparer{' '}
                              <strong className="font-semibold text-[#157A5B] dark:text-[#34D399]">
                                {fmt(summary.loanComparison.interestSavingsSerialDkk)}
                              </strong>{' '}
                              i samlede renter over løbetiden
                              {summary.loanComparison
                                .firstPeriodDiffSerialVsAnnuityDkk > 0.5 ? (
                                <>
                                  , men kræver{' '}
                                  <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                                    {fmt(
                                      summary.loanComparison
                                        .firstPeriodDiffSerialVsAnnuityDkk
                                    )}
                                    /{periodUnitLabel}
                                  </strong>{' '}
                                  mere i startlikviditet (annuitet letter
                                  opstartsfasen).
                                </>
                              ) : (
                                <>
                                  {' '}
                                  og falder efter den afdragsfrie periode til{' '}
                                  <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                                    {fmt(serialSchedule.lastPeriodPaymentDkk)}/
                                    {periodUnitLabel}
                                  </strong>
                                  .
                                </>
                              )}
                            </>
                          ) : (
                            <>
                              <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                                Liquidity trade-off:
                              </strong>{' '}
                              Serial saves{' '}
                              <strong className="font-semibold text-[#157A5B] dark:text-[#34D399]">
                                {fmt(summary.loanComparison.interestSavingsSerialDkk)}
                              </strong>{' '}
                              in lifetime interest
                              {summary.loanComparison
                                .firstPeriodDiffSerialVsAnnuityDkk > 0.5 ? (
                                <>
                                  , but requires{' '}
                                  <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                                    {fmt(
                                      summary.loanComparison
                                        .firstPeriodDiffSerialVsAnnuityDkk
                                    )}
                                    /{periodUnitLabel}
                                  </strong>{' '}
                                  higher initial cashflow (annuity eases early
                                  runway).
                                </>
                              ) : (
                                <>
                                  {' '}
                                  and steps down to{' '}
                                  <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                                    {fmt(serialSchedule.lastPeriodPaymentDkk)}/
                                    {periodUnitLabel}
                                  </strong>{' '}
                                  by the final period.
                                </>
                              )}
                            </>
                          )
                        ) : da ? (
                          'Ved 0% rente giver Annuitet og Serielån identisk betaling pr. termin.'
                        ) : (
                          'At 0% interest, Annuity and Serial schedules produce identical period payments.'
                        )}
                      </div>
                    </div>
                  )}
                </td>
                <td className="py-3.5 pl-3 pr-5 text-right align-top tabular whitespace-nowrap">
                  <div className="text-[10px] uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8] mb-0.5">
                    {da ? 'Hovedstol' : 'Principal'}
                  </div>
                  <InlineEditableAmount
                    amountDkk={summary.bankLoanDkk}
                    currency={currency}
                    eurRate={eurRate}
                    showEditIcon
                    onSaveDkk={(val) => onUpdateFunding({ bankLoanDkk: val })}
                    title={
                      da
                        ? 'Redigér hovedstol på erhvervslån'
                        : 'Edit business bank loan principal'
                    }
                    className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </td>
              </tr>

              {/* Row 3A: Kassekredit / aftalt kreditramme */}
              <tr className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors">
                <td className="py-3 pl-5 pr-3 align-top">
                  <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? 'Kassekredit / aftalt kreditramme'
                      : 'Overdraft / agreed credit facility'}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Disponibel kreditbuffer til moms- og sæsonudsving — ikke egenkapital'
                      : 'Available credit buffer for VAT & seasonal swings — not equity'}
                  </div>
                </td>
                <td className="py-3 px-3 align-top">
                  {summary.creditLineDkk > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#3A4C86] dark:text-[#93A8E8]">
                      <Link2 className="w-3 h-3 shrink-0" />
                      <span>
                        {da
                          ? 'Koblet som disponibel kreditbuffer i Driftsbudget (tælles ikke som egenkapital eller kontant Primo)'
                          : 'Linked as available credit buffer in Operating Budget (not equity or cash opening balance)'}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {da
                        ? 'Disponibel buffer (ikke egenkapital) — klik til højre for at angive aftalt kreditramme'
                        : 'Available buffer (not equity) — click on the right to enter agreed credit limit'}
                    </span>
                  )}
                </td>
                <td className="py-3 pl-3 pr-5 text-right align-top tabular whitespace-nowrap">
                  <InlineEditableAmount
                    amountDkk={summary.creditLineDkk}
                    currency={currency}
                    eurRate={eurRate}
                    showEditIcon
                    onSaveDkk={(val) => onUpdateFunding({ creditLineDkk: val })}
                    title={
                      da
                        ? 'Redigér kassekredit / aftalt kreditramme'
                        : 'Edit credit facility'
                    }
                    className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </td>
              </tr>

              {/* Row 3B: Tilskud / investorindskud (valgfrit) */}
              <tr className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors">
                <td className="py-3 pl-5 pr-3 align-top">
                  <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? 'Tilskud / investorindskud (øvrig finansiering)'
                      : 'Grants / investor equity (other financing)'}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Valgfri — f.eks. Innovationsfonden, erhvervshus-tilskud eller business angel'
                      : 'Optional — e.g. public startup grant or angel investment'}
                  </div>
                </td>
                <td className="py-3 px-3 align-top text-[#64748B] dark:text-[#94A3B8]">
                  {da
                    ? 'Ingen løbende afdrag eller renter i Driftsbudgettet'
                    : 'No ongoing debt service in Operating Budget'}
                </td>
                <td className="py-3 pl-3 pr-5 text-right align-top tabular whitespace-nowrap">
                  <InlineEditableAmount
                    amountDkk={summary.grantsOrInvestorDkk}
                    currency={currency}
                    eurRate={eurRate}
                    showEditIcon
                    onSaveDkk={(val) =>
                      onUpdateFunding({ grantsOrInvestorDkk: val })
                    }
                    title={
                      da
                        ? 'Redigér tilskud / investorindskud'
                        : 'Edit grants / investor equity'
                    }
                    className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </td>
              </tr>
            </tbody>

            <tfoot>
              <tr className="border-t-2 border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] font-semibold">
                <td colSpan={2} className="py-3 pl-5 pr-3 text-[#0F172A] dark:text-[#F1F5F9]">
                  {da
                    ? 'I alt finansiering (Kredit)'
                    : 'Total Financing (Credit)'}
                </td>
                <td className="py-3 pl-3 pr-5 text-right tabular text-[13px] text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                  {fmt(summary.totalAvailableCapitalDkk)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* FOOTER BALANCEKONTROL (DEBET VS. KREDIT) */}
      <section className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-lg px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#475569] dark:text-[#94A3B8]">
              {da ? 'Balancekontrol' : 'Balance Check'}
            </div>
            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {da ? 'Debet mod Kredit' : 'Debit vs. Credit'}
            </div>
          </div>

          <div className="h-8 w-px bg-[#E2E8F0] dark:bg-[#1E293B] hidden sm:block" />

          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
              {da ? 'I alt anvendelse (Debet)' : 'Total Uses (Debit)'}
            </div>
            <div className="text-[17px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
              {fmt(summary.totalGrossRequiredDkk)}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="text-[12px] font-medium text-[#94A3B8] dark:text-[#64748B] select-none"
          >
            {da ? 'mod' : 'vs.'}
          </div>

          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B] dark:text-[#94A3B8]">
              {da ? 'I alt finansiering (Kredit)' : 'Total Financing (Credit)'}
            </div>
            <div className="text-[17px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
              {fmt(summary.totalAvailableCapitalDkk)}
            </div>
          </div>

          <div className="h-8 w-px bg-[#E2E8F0] dark:bg-[#1E293B] hidden sm:block" />

          <div>
            <div
              className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${
                hasGap ? 'text-[#BE123C] dark:text-[#FB7185]' : 'text-[#059669] dark:text-[#34D399]'
              }`}
            >
              {hasGap ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {hasGap
                  ? da
                    ? 'Manglende finansiering'
                    : 'Funding Gap'
                  : hasSurplus
                  ? da
                    ? 'Overskydende likviditet'
                    : 'Surplus Liquidity'
                  : da
                  ? 'I balance (difference 0)'
                  : 'Balanced (difference 0)'}
              </span>
            </div>
            <div
              className={`text-[18px] font-semibold tabular ${
                hasGap ? 'text-[#BE123C] dark:text-[#FB7185]' : 'text-[#059669] dark:text-[#34D399]'
              }`}
            >
              {hasGap
                ? fmt(-summary.fundingGapDkk, true)
                : isBalanced
                ? fmt(0)
                : fmt(summary.surplusLiquidityDkk, true)}
            </div>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          {hasSurplus && (
            <button
              type="button"
              onClick={() =>
                onAllocateSurplusToReserve(summary.surplusLiquidityDkk, false)
              }
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#334155]/70 transition-colors whitespace-nowrap"
            >
              <span>
                {da
                  ? 'Afsæt overskud i Likviditetsreserve'
                  : 'Allocate surplus to Liquidity Reserve'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToOperating}
            className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
          >
            <span>{da ? 'Skift til Driftsbudget' : 'Switch to Operating Budget'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};
