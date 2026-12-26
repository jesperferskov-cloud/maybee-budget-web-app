import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  ApArItem,
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../../types/budget';
import { convertToDkk, formatMoney, formatShortDate } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface ApArSummaryWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateAmount: (id: string, amountDkk: number) => void;
  onCycleStatus: (id: string) => void;
  onAddItem: (item: Omit<ApArItem, 'id'>) => void;
  onDeleteItem: (id: string) => void;
}

export const ApArSummaryWidget: React.FC<ApArSummaryWidgetProps> = ({
  workspace,
  language = 'da',
  currency,
  eurRate,
  onUpdateAmount,
  onCycleStatus,
  onAddItem,
  onDeleteItem,
}) => {
  const da = language === 'da';
  const [filter, setFilter] = useState<'all' | 'receivable' | 'payable'>('all');
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<'receivable' | 'payable'>('receivable');
  const [counterparty, setCounterparty] = useState('');
  const [reference, setReference] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountInput, setAmountInput] = useState('');

  const openReceivablesDkk = workspace.apArItems
    .filter((i) => i.kind === 'receivable' && i.status !== 'paid')
    .reduce((s, i) => s + i.amountDkk, 0);

  const openPayablesDkk = workspace.apArItems
    .filter((i) => i.kind === 'payable' && i.status !== 'paid')
    .reduce((s, i) => s + i.amountDkk, 0);

  const netPositionDkk = openReceivablesDkk - openPayablesDkk;

  const visibleItems = workspace.apArItems.filter((i) =>
    filter === 'all' ? true : i.kind === filter
  );

  const statusLabel = (status: ApArItem['status']): string => {
    if (status === 'paid') return da ? 'Betalt' : 'Paid';
    if (status === 'overdue') return da ? 'Forfalden' : 'Overdue';
    return da ? 'Åben' : 'Open';
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(amountInput.replace(',', '.'));
    if (!counterparty.trim() || Number.isNaN(parsed) || parsed <= 0) return;

    onAddItem({
      kind,
      counterparty: counterparty.trim(),
      reference:
        reference.trim() ||
        (kind === 'receivable' ? (da ? 'FAKT-NY' : 'INV-NEW') : da ? 'REGN-NY' : 'BILL-NEW'),
      dueDate,
      amountDkk: Math.round(convertToDkk(parsed, currency, eurRate)),
      status: 'open',
    });

    setCounterparty('');
    setReference('');
    setAmountInput('');
    setAdding(false);
  };

  const statusTone = (status: ApArItem['status']) => {
    switch (status) {
      case 'paid':
        return 'text-[#059669]';
      case 'overdue':
        return 'text-[#BE123C] font-medium';
      default:
        return 'text-[#4338CA]';
    }
  };

  return (
    <div className="flex flex-col">
      {/* AR / AP Summary Strip */}
      <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] border-b border-[#E2E8F0] bg-[#F8FAFC] text-[12px]">
        <div className="px-4 py-2.5">
          <div className="text-[11px] text-[#64748B]">
            {da ? 'Tilgodehavender (AR)' : 'Open Receivables (AR)'}
          </div>
          <div className="mt-0.5 font-semibold text-[#059669] tabular">
            {formatMoney(openReceivablesDkk, currency, { eurRate })}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] text-[#64748B]">
            {da ? 'Leverandørgæld (AP)' : 'Open Payables (AP)'}
          </div>
          <div className="mt-0.5 font-semibold text-[#0F172A] tabular">
            {formatMoney(openPayablesDkk, currency, { eurRate })}
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] text-[#64748B]">
            {da ? 'Netto arbejdskapital' : 'Net Working Position'}
          </div>
          <div
            className={`mt-0.5 font-semibold tabular ${
              netPositionDkk >= 0 ? 'text-[#4338CA]' : 'text-[#BE123C]'
            }`}
          >
            {formatMoney(netPositionDkk, currency, { eurRate, signed: true })}
          </div>
        </div>
      </div>

      {/* Filter & Add Bar */}
      <div className="no-print px-5 py-2.5 border-b border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] rounded text-[11px]">
          {(
            [
              { id: 'all', label: da ? 'Alle' : 'All' },
              { id: 'receivable', label: da ? 'Tilgodehavender (AR)' : 'Receivables (AR)' },
              { id: 'payable', label: da ? 'Leverandørgæld (AP)' : 'Payables (AP)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#FFFFFF] text-[#0F172A]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4338CA] hover:text-[#312E81] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            {adding
              ? da
                ? 'Annullér'
                : 'Cancel'
              : da
              ? 'Tilføj faktura / regning'
              : 'Add invoice / bill'}
          </span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="no-print px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] grid grid-cols-12 gap-2"
        >
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as 'receivable' | 'payable')}
            className="col-span-6 sm:col-span-2 h-8 px-2 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded"
          >
            <option value="receivable">{da ? 'AR (Ind)' : 'AR (In)'}</option>
            <option value="payable">{da ? 'AP (Ud)' : 'AP (Out)'}</option>
          </select>
          <input
            type="text"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            placeholder={da ? 'Kunde eller leverandør' : 'Client or Vendor'}
            className="col-span-6 sm:col-span-3 h-8 px-2.5 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded"
            required
          />
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={da ? 'Ref. nr.' : 'Ref #'}
            className="col-span-4 sm:col-span-2 h-8 px-2 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="col-span-4 sm:col-span-2 h-8 px-1.5 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded tabular"
            required
          />
          <input
            type="number"
            min="1"
            step="any"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder={currency}
            className="col-span-4 sm:col-span-2 h-8 px-2 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded tabular"
            required
          />
          <button
            type="submit"
            className="col-span-12 sm:col-span-1 h-8 px-2 text-[12px] font-medium bg-[#0F172A] text-[#FFFFFF] rounded hover:bg-[#1E293B]"
          >
            {da ? 'Tilføj' : 'Add'}
          </button>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[12px]">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-[11px] font-medium text-[#64748B]">
              <th className="py-2 pl-5 pr-3">{da ? 'Modpart' : 'Counterparty'}</th>
              <th className="py-2 px-3 whitespace-nowrap">{da ? 'Forfald' : 'Due'}</th>
              <th className="py-2 px-3 whitespace-nowrap">Status</th>
              <th className="py-2 pl-3 pr-5 text-right whitespace-nowrap">
                {da ? 'Beløb' : 'Amount'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {visibleItems.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 px-5 text-center text-[#64748B]">
                  {da
                    ? 'Ingen åbne fakturaer eller leverandørregninger registreret endnu.'
                    : 'No open customer invoices or vendor bills recorded yet.'}
                </td>
              </tr>
            ) : (
              visibleItems.map((item) => (
                <tr key={item.id} className="group hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-2.5 pl-5 pr-3">
                    <div className="font-medium text-[#0F172A]">{item.counterparty}</div>
                    <div className="text-[11px] text-[#64748B] tabular">
                      {item.kind === 'receivable' ? 'AR' : 'AP'} · {item.reference}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 tabular text-[#64748B] whitespace-nowrap">
                    {formatShortDate(item.dueDate, language)}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onCycleStatus(item.id)}
                      title={
                        da
                          ? 'Klik for at skifte mellem Åben / Forfalden / Betalt'
                          : 'Click to toggle Open / Overdue / Paid'
                      }
                      className={`hover:underline ${statusTone(item.status)}`}
                    >
                      {statusLabel(item.status)}
                    </button>
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right tabular whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <InlineEditableAmount
                        amountDkk={item.amountDkk}
                        currency={currency}
                        eurRate={eurRate}
                        language={language}
                        onSaveDkk={(val) => onUpdateAmount(item.id, val)}
                        className={
                          item.kind === 'receivable'
                            ? 'font-medium text-[#059669]'
                            : 'font-medium text-[#0F172A]'
                        }
                        title={
                          da
                            ? `Redigér beløb for ${item.counterparty}`
                            : `Edit ${item.counterparty} amount`
                        }
                      />
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={
                          da ? `Slet ${item.counterparty}` : `Delete ${item.counterparty}`
                        }
                        className="no-print text-[#94A3B8] hover:text-[#BE123C] opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
