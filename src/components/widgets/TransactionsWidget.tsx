import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  AmountInputMode,
  CurrencyCode,
  LanguageCode,
  TaxTag,
  Transaction,
  TransactionStatus,
  TransactionType,
  VatRateCode,
  WorkspaceDataset,
} from '../../types/budget';
import {
  computeVatBreakdown,
  getTransactionBreakdown,
  isVatAndTaxEnabled,
} from '../../utils/calculations';
import {
  convertFromDkk,
  convertToDkk,
  formatMoney,
  formatShortDate,
} from '../../utils/format';
import {
  ALL_TAX_TAGS,
  ALL_VAT_RATES,
  getAmountModeLabel,
  getTaxTagLabel,
  getTransactionStatusLabel,
  getVatRateLabel,
  getVatRateShortLabel,
  t,
} from '../../utils/i18n';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface TransactionsWidgetProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
  onUpdateTransaction: (txId: string, updated: Omit<Transaction, 'id'>) => void;
  onUpdateTransactionAmount: (txId: string, amountDkk: number) => void;
  onDeleteTransaction: (txId: string) => void;
  onCycleTransactionStatus: (txId: string) => void;
  onOpenAnnualItemEditor?: (tx: Transaction) => void;
}

function defaultTagFor(type: TransactionType, isPersonal: boolean): TaxTag {
  if (type === 'income') {
    return isPersonal ? 'personal_income' : 'taxable_revenue';
  }
  return isPersonal ? 'private_non_deductible' : 'operating_expense';
}

export const TransactionsWidget: React.FC<TransactionsWidgetProps> = ({
  workspace,
  language,
  currency,
  eurRate,
  onAddTransaction,
  onUpdateTransaction,
  onUpdateTransactionAmount,
  onDeleteTransaction,
  onCycleTransactionStatus,
  onOpenAnnualItemEditor,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);

  const showVatAndTax = isVatAndTaxEnabled(workspace);
  const isPersonal = workspace.mode === 'personal';

  const da = language === 'da';
  const fallbackCategory = da ? 'Drift' : 'Operations';

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(
    workspace.budgets[0]?.name ?? fallbackCategory
  );
  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [amountInputMode, setAmountInputMode] = useState<AmountInputMode>(
    showVatAndTax ? 'net' : 'gross'
  );
  const [vatRateCode, setVatRateCode] = useState<VatRateCode>(
    showVatAndTax ? '25' : '0'
  );
  const [taxTag, setTaxTag] = useState<TaxTag>(defaultTagFor('expense', isPersonal));
  const [status, setStatus] = useState<TransactionStatus>('cleared');

  const categoryOptions = useMemo(() => {
    const names = new Set<string>(workspace.budgets.map((b) => b.name));
    if (workspace.domain === 'private') {
      names.add(da ? 'Indkomst' : 'Income');
      names.add(da ? 'Investering' : 'Investments');
      names.add(da ? 'Kontantbuffer' : 'Cash Reserve');
    } else {
      names.add(da ? 'Omsætning & Salg' : 'Revenue & Sales');
      names.add(da ? 'Konsulentydelser' : 'Consulting Services');
      names.add(da ? 'Skattereserve' : 'Tax Reserve');
    }
    return Array.from(names);
  }, [workspace, da]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...workspace.transactions]
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (!q) return true;
        return (
          tx.description.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          getTaxTagLabel(tx.taxTag, language).toLowerCase().includes(q) ||
          (tx.counterparty?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [workspace.transactions, search, typeFilter, language]);

  const openNewForm = () => {
    setEditingTxId(null);
    setDate(new Date().toISOString().slice(0, 10));
    setDescription('');
    setCategory(workspace.budgets[0]?.name ?? categoryOptions[0] ?? fallbackCategory);
    setType('expense');
    setAmountInput('');
    setAmountInputMode(showVatAndTax ? 'net' : 'gross');
    setVatRateCode(showVatAndTax ? '25' : '0');
    setTaxTag(defaultTagFor('expense', isPersonal));
    setStatus('cleared');
    setFormOpen(true);
  };

  const openEditForm = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setDate(tx.date);
    setDescription(tx.description);
    setCategory(tx.category);
    setType(tx.type);
    const converted = convertFromDkk(tx.enteredAmountDkk, currency, eurRate);
    setAmountInput(String(Math.round(converted * 100) / 100));
    setAmountInputMode(tx.amountInputMode);
    setVatRateCode(tx.vatRateCode);
    setTaxTag(tx.taxTag);
    setStatus(tx.status);
    setFormOpen(true);
  };

  const handleTypeSelect = (nextType: TransactionType) => {
    setType(nextType);
    setTaxTag(defaultTagFor(nextType, isPersonal));
    if (nextType === 'savings') {
      setVatRateCode('0');
    }
  };

  const parsedInputNum = parseFloat(amountInput.replace(',', '.'));
  const previewEnteredDkk =
    !Number.isNaN(parsedInputNum) && parsedInputNum > 0
      ? convertToDkk(parsedInputNum, currency, eurRate)
      : 0;
  const livePreview = computeVatBreakdown(
    previewEnteredDkk,
    showVatAndTax ? amountInputMode : 'gross',
    showVatAndTax ? vatRateCode : '0'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(amountInput.replace(',', '.'));
    if (!description.trim() || Number.isNaN(parsed) || parsed <= 0) return;

    const enteredDkk = Math.round(convertToDkk(parsed, currency, eurRate) * 100) / 100;
    const effectiveInputMode: AmountInputMode = showVatAndTax ? amountInputMode : 'gross';
    const effectiveVatRate: VatRateCode = showVatAndTax ? vatRateCode : '0';
    const effectiveTag: TaxTag = showVatAndTax
      ? taxTag
      : defaultTagFor(type, isPersonal);

    const breakdown = computeVatBreakdown(enteredDkk, effectiveInputMode, effectiveVatRate);

    const payload: Omit<Transaction, 'id'> = {
      date,
      description: description.trim(),
      category: category || categoryOptions[0] || 'Drift',
      type,
      amountDkk: breakdown.netDkk,
      enteredAmountDkk: enteredDkk,
      amountInputMode: effectiveInputMode,
      vatRateCode: effectiveVatRate,
      taxTag: effectiveTag,
      vatApplicable: effectiveVatRate === '25',
      status,
    };

    if (editingTxId) {
      onUpdateTransaction(editingTxId, payload);
    } else {
      onAddTransaction(payload);
    }

    setEditingTxId(null);
    setDescription('');
    setAmountInput('');
    setFormOpen(false);
  };

  const statusTextClass = (s: TransactionStatus) => {
    switch (s) {
      case 'cleared':
        return 'text-[#059669] dark:text-[#34D399]';
      case 'overdue':
        return 'text-[#BE123C] dark:text-[#FB7185] font-medium';
      case 'invoiced':
        return 'text-[#4338CA] dark:text-[#93A8E8]';
      default:
        return 'text-[#64748B] dark:text-[#94A3B8]';
    }
  };

  const filterTabs: { id: 'all' | TransactionType; label: string }[] = [
    { id: 'all', label: t(language, 'txAll') },
    { id: 'income', label: t(language, 'txIncome') },
    { id: 'expense', label: t(language, 'txExpense') },
    ...(isPersonal ? [{ id: 'savings' as const, label: t(language, 'txSavings') }] : []),
  ];

  return (
    <div className="flex flex-col">
      {/* Toolbar */}
      <div className="no-print px-5 py-3 border-b border-[#F1F5F9] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
          <div className="relative flex-1 max-w-[300px]">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(language, 'txFilterPlaceholder')}
              className="w-full h-8 pl-8 pr-2.5 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-[#FFFFFF] dark:focus:bg-[#111827] focus:border-[#94A3B8] dark:focus:border-[#64748B] transition-colors"
            />
          </div>

          <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-md text-[11px]">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                  typeFilter === tab.id
                    ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => (formOpen ? setFormOpen(false) : openNewForm())}
          className="inline-flex items-center gap-1 h-8 px-3 rounded-md text-[12px] font-medium bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap shrink-0"
        >
          {formOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{formOpen ? t(language, 'txCloseForm') : t(language, 'txAddEntry')}</span>
        </button>
      </div>

      {/* Add / Edit Transaction Form with Danish VAT & Tax Model */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="no-print px-5 py-4 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-3"
        >
          <div className="grid grid-cols-12 gap-2.5 items-end">
            <div className="col-span-6 sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                {t(language, 'txDate')}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
                required
              />
            </div>

            <div className="col-span-12 sm:col-span-4">
              <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                {t(language, 'txDescription')}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t(language, 'txDescription')}
                className="w-full h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
                required
              />
            </div>

            <div className="col-span-6 sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                {t(language, 'txCategory')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
              >
                {!categoryOptions.includes(category) && (
                  <option value={category}>{category}</option>
                )}
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-6 sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                {t(language, 'txType')}
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeSelect(e.target.value as TransactionType)}
                className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
              >
                <option value="expense">{t(language, 'txExpense')}</option>
                <option value="income">{t(language, 'txIncome')}</option>
                {isPersonal && <option value="savings">{t(language, 'txSavings')}</option>}
              </select>
            </div>

            <div className="col-span-12 sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                {t(language, 'txAmountCol')} ({currency})
              </label>
              <input
                type="number"
                min="0.01"
                step="any"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder={da ? '0,00' : '0.00'}
                className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
                required
              />
            </div>
          </div>

          {/* Danish VAT & Tax Row (shown exclusively for Business domain budgets) */}
          {showVatAndTax && (
            <div className="grid grid-cols-12 gap-2.5 items-end pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <div className="col-span-12 sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                  {t(language, 'txAmountInputMode')}
                </label>
                <div className="grid grid-cols-2 p-0.5 bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[11px] h-8">
                  {(['net', 'gross'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAmountInputMode(m)}
                      className={`rounded font-medium transition-colors whitespace-nowrap ${
                        amountInputMode === m
                          ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                      }`}
                    >
                      {getAmountModeLabel(m, language)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="col-span-6 sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                  {t(language, 'txVatRate')}
                </label>
                <select
                  value={vatRateCode}
                  onChange={(e) => setVatRateCode(e.target.value as VatRateCode)}
                  className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
                >
                  {ALL_VAT_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {getVatRateLabel(rate, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-6 sm:col-span-4">
                <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                  {t(language, 'txTaxTag')}
                </label>
                <select
                  value={taxTag}
                  onChange={(e) => setTaxTag(e.target.value as TaxTag)}
                  className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
                >
                  {ALL_TAX_TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {getTaxTagLabel(tag, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-12 sm:col-span-2 flex items-center justify-end gap-1.5">
                <button
                  type="submit"
                  className="w-full h-8 px-3 text-[12px] font-medium bg-[#059669] text-[#FFFFFF] rounded hover:bg-[#047857] transition-colors whitespace-nowrap"
                >
                  {editingTxId ? t(language, 'txUpdateEntry') : t(language, 'txSaveEntry')}
                </button>
              </div>
            </div>
          )}

          {/* Live VAT calculation preview or Personal submit bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
            {showVatAndTax ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular">
                <span>
                  {t(language, 'txPreviewNet')}:{' '}
                  <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {formatMoney(livePreview.netDkk, currency, { eurRate })}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                  ·
                </span>
                <span>
                  {t(language, 'txPreviewVat')} ({getVatRateShortLabel(vatRateCode, language)}):{' '}
                  <strong className="font-semibold text-[#4338CA] dark:text-[#93A8E8]">
                    {formatMoney(livePreview.vatDkk, currency, { eurRate })}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                  ·
                </span>
                <span>
                  {t(language, 'txPreviewGross')}:{' '}
                  <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {formatMoney(livePreview.grossDkk, currency, { eurRate })}
                  </strong>
                </span>
                {vatRateCode === 'reverse_charge' && (
                  <>
                    <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                      ·
                    </span>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">{t(language, 'txPreviewReverseNote')}</span>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-end w-full">
                <button
                  type="submit"
                  className="h-8 px-4 text-[12px] font-medium bg-[#059669] text-[#FFFFFF] rounded hover:bg-[#047857] transition-colors whitespace-nowrap"
                >
                  {editingTxId ? t(language, 'txUpdateEntry') : t(language, 'txSaveEntry')}
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      {/* Table */}
      {filteredTransactions.length === 0 ? (
        <div className="px-5 py-10 text-center text-[13px] text-[#64748B] dark:text-[#94A3B8]">
          {t(language, 'txNoMatch')}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                  {t(language, 'txDate')}
                </th>
                <th className="py-2.5 px-3">{t(language, 'txDescription')}</th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  {t(language, 'txCategory')}
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">
                  {t(language, 'txStatus')}
                </th>
                {showVatAndTax && (
                  <>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      {t(language, 'txVatRate')}
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      {t(language, 'txVatCol')}
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      {t(language, 'txNetCol')}
                    </th>
                    <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                      {t(language, 'txGrossCol')}
                    </th>
                  </>
                )}
                {!showVatAndTax && (
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                    {t(language, 'txAmountCol')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-[12px]">
              {filteredTransactions.map((tx) => {
                const breakdown = getTransactionBreakdown(tx);
                const signChar = tx.type === 'income' ? '+' : '−';
                const amountTone =
                  tx.type === 'income'
                    ? 'text-[#059669] dark:text-[#34D399]'
                    : tx.type === 'savings'
                    ? 'text-[#4338CA] dark:text-[#93A8E8]'
                    : 'text-[#0F172A] dark:text-[#F1F5F9]';

                return (
                  <tr
                    key={tx.id}
                    className="group hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors"
                  >
                    <td className="py-2.5 pl-5 pr-3 tabular text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap align-top">
                      {formatShortDate(tx.date, language)}
                    </td>

                    <td className="py-2.5 px-3 max-w-[280px] align-top">
                      <div className="text-[#0F172A] dark:text-[#F1F5F9] font-medium truncate">
                        {tx.description}
                      </div>
                      {showVatAndTax && (
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 flex items-center gap-1.5 truncate">
                          <span>{getTaxTagLabel(tx.taxTag, language)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getAmountModeLabel(tx.amountInputMode, language)}</span>
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap align-top">
                      {tx.category}
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap align-top">
                      <button
                        type="button"
                        onClick={() => onCycleTransactionStatus(tx.id)}
                        className={`text-[12px] hover:underline ${statusTextClass(tx.status)}`}
                      >
                        {getTransactionStatusLabel(tx.status, language)}
                      </button>
                    </td>

                    {showVatAndTax ? (
                      <>
                        <td className="py-2.5 px-3 text-[#475569] dark:text-[#94A3B8] tabular whitespace-nowrap align-top">
                          {getVatRateShortLabel(tx.vatRateCode, language)}
                        </td>

                        <td className="py-2.5 px-3 text-right tabular text-[#475569] dark:text-[#94A3B8] whitespace-nowrap align-top">
                          {breakdown.vatDkk > 0
                            ? formatMoney(
                                tx.type === 'income'
                                  ? breakdown.vatDkk
                                  : -breakdown.vatDkk,
                                currency,
                                { eurRate }
                              )
                            : '—'}
                        </td>

                        <td className="py-2.5 px-3 text-right tabular whitespace-nowrap align-top">
                          <span className="text-[11px] text-[#94A3B8] dark:text-[#64748B] mr-1">
                            {signChar}
                          </span>
                          <InlineEditableAmount
                            amountDkk={breakdown.netDkk}
                            currency={currency}
                            eurRate={eurRate}
                            onSaveDkk={(val) => onUpdateTransactionAmount(tx.id, val)}
                            className={`font-medium ${amountTone}`}
                            title={tx.description}
                          />
                        </td>

                        <td className="py-2.5 pl-3 pr-5 text-right tabular whitespace-nowrap align-top">
                          <div className="inline-flex items-center justify-end gap-2">
                            <span className="text-[#475569] dark:text-[#94A3B8]">
                              {formatMoney(breakdown.grossDkk, currency, { eurRate })}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAnnualItemEditor
                                  ? onOpenAnnualItemEditor(tx)
                                  : openEditForm(tx)
                              }
                              title={
                                da
                                  ? 'Redigér budgetpost (1–12 mdr.)'
                                  : 'Edit budget item (1–12 mo)'
                              }
                              aria-label={`${t(language, 'txEdit')} ${tx.description}`}
                              className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTransaction(tx.id)}
                              aria-label={`${t(language, 'txDelete')} ${tx.description}`}
                              className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <td className="py-2.5 pl-3 pr-5 text-right tabular whitespace-nowrap align-top">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span className="text-[11px] text-[#94A3B8] dark:text-[#64748B]">{signChar}</span>
                          <InlineEditableAmount
                            amountDkk={breakdown.netDkk}
                            currency={currency}
                            eurRate={eurRate}
                            onSaveDkk={(val) => onUpdateTransactionAmount(tx.id, val)}
                            className={`font-medium ${amountTone}`}
                            title={tx.description}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAnnualItemEditor
                                ? onOpenAnnualItemEditor(tx)
                                : openEditForm(tx)
                            }
                            title={
                              da
                                ? 'Redigér budgetpost (1–12 mdr.)'
                                : 'Edit budget item (1–12 mo)'
                            }
                            aria-label={`${t(language, 'txEdit')} ${tx.description}`}
                            className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            aria-label={`${t(language, 'txDelete')} ${tx.description}`}
                            className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
