import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  CurrencyCode,
  LanguageCode,
  RecurringSubscription,
  WorkspaceDataset,
} from '../../types/budget';
import { convertToDkk, formatMoney } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface SubscriptionAuditWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateSubscriptionCost: (id: string, monthlyCostDkk: number) => void;
  onToggleSubscriptionActive: (id: string) => void;
  onAddSubscription: (sub: Omit<RecurringSubscription, 'id'>) => void;
  onDeleteSubscription: (id: string) => void;
}

export const SubscriptionAuditWidget: React.FC<SubscriptionAuditWidgetProps> = ({
  workspace,
  language = 'da',
  currency,
  eurRate,
  onUpdateSubscriptionCost,
  onToggleSubscriptionActive,
  onAddSubscription,
  onDeleteSubscription,
}) => {
  const da = language === 'da';
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('SaaS');
  const [billingCycle, setBillingCycle] = useState<'Monthly' | 'Annual'>('Monthly');
  const [costInput, setCostInput] = useState('');

  const activeSubs = workspace.subscriptions.filter((s) => s.active);
  const activeMonthlyDkk = activeSubs.reduce((sum, s) => sum + s.monthlyCostDkk, 0);
  const annualImpactDkk = activeMonthlyDkk * 12;

  const billingCycleLabel = (cycle: 'Monthly' | 'Annual'): string =>
    cycle === 'Monthly' ? (da ? 'Månedlig' : 'Monthly') : da ? 'Årlig' : 'Annual';

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(costInput.replace(',', '.'));
    if (!name.trim() || Number.isNaN(parsed) || parsed <= 0) return;

    onAddSubscription({
      name: name.trim(),
      category: category.trim() || 'SaaS',
      billingCycle,
      monthlyCostDkk: Math.round(convertToDkk(parsed, currency, eurRate)),
      active: true,
    });
    setName('');
    setCostInput('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col">
      <div className="px-5 py-3 border-b border-[#F1F5F9] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[12px] tabular">
        <div className="text-[#64748B] dark:text-[#94A3B8]">
          {da ? 'Aktive' : 'Active'}{' '}
          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(activeMonthlyDkk, currency, { eurRate })}
            {da ? '/md.' : '/mo'}
          </strong>
          <span className="mx-2 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
            ·
          </span>
          <span>
            {formatMoney(annualImpactDkk, currency, { eurRate })}
            {da ? '/år' : '/yr'}
          </span>
          <span className="mx-2 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#157A5B] dark:text-[#34D399]">
            {da ? 'Indgår automatisk i 12-mdr. matricen' : 'Synced to 12-mo matrix'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="no-print inline-flex items-center gap-1 font-medium text-[#4338CA] dark:text-[#93A8E8] hover:text-[#312E81] dark:hover:text-[#B5C6F5] transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            {adding
              ? da
                ? 'Annullér'
                : 'Cancel'
              : da
              ? 'Tilføj abonnement'
              : 'Add recurring'}
          </span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="no-print px-5 py-3 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-12 gap-2"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={da ? 'Udbyder eller tjeneste' : 'Vendor or service'}
            className="col-span-12 sm:col-span-4 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
            required
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder={da ? 'Kategori' : 'Category'}
            className="col-span-6 sm:col-span-3 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
          />
          <select
            value={billingCycle}
            onChange={(e) => setBillingCycle(e.target.value as 'Monthly' | 'Annual')}
            className="col-span-6 sm:col-span-2 h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
          >
            <option value="Monthly">{da ? 'Månedlig' : 'Monthly'}</option>
            <option value="Annual">{da ? 'Årlig' : 'Annual'}</option>
          </select>
          <input
            type="number"
            min="1"
            step="any"
            value={costInput}
            onChange={(e) => setCostInput(e.target.value)}
            placeholder={da ? `${currency}/md.` : `${currency}/mo`}
            className="col-span-6 sm:col-span-2 h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
            required
          />
          <button
            type="submit"
            className="col-span-6 sm:col-span-1 h-8 px-2 text-[12px] font-medium bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] rounded hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0]"
          >
            {da ? 'Tilføj' : 'Add'}
          </button>
        </form>
      )}

      {workspace.subscriptions.length === 0 ? (
        <div className="px-5 py-8 text-center text-[13px] text-[#64748B] dark:text-[#94A3B8]">
          {da
            ? 'Ingen faste abonnementer registreret endnu.'
            : 'No recurring costs tracked yet.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 pl-5 pr-3">{da ? 'Tjeneste' : 'Service'}</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">{da ? 'Månedlig' : 'Monthly'}</th>
                <th className="py-2.5 pl-3 pr-5 text-right">
                  {da ? 'Årligt' : 'Annualized'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {workspace.subscriptions.map((sub) => (
                <tr
                  key={sub.id}
                  className={`group hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors ${
                    sub.active ? '' : 'opacity-55'
                  }`}
                >
                  <td className="py-2.5 pl-5 pr-3">
                    <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{sub.name}</div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {sub.category} · {billingCycleLabel(sub.billingCycle)}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onToggleSubscriptionActive(sub.id)}
                      className={`text-[12px] font-medium hover:underline ${
                        sub.active ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {sub.active
                        ? da
                          ? 'Aktiv'
                          : 'Active'
                        : da
                        ? 'Sat på pause'
                        : 'Paused'}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular">
                    <InlineEditableAmount
                      amountDkk={sub.monthlyCostDkk}
                      currency={currency}
                      eurRate={eurRate}
                      language={language}
                      onSaveDkk={(val) => onUpdateSubscriptionCost(sub.id, val)}
                      title={
                        da
                          ? `Redigér månedlig pris for ${sub.name}`
                          : `Edit ${sub.name} monthly cost`
                      }
                    />
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right tabular text-[#475569] dark:text-[#94A3B8]">
                    <div className="inline-flex items-center justify-end gap-2">
                      <span>{formatMoney(sub.monthlyCostDkk * 12, currency, { eurRate })}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteSubscription(sub.id)}
                        aria-label={da ? `Slet ${sub.name}` : `Delete ${sub.name}`}
                        className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
