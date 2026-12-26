import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  BudgetGroup,
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../../types/budget';
import { DerivedMetrics } from '../../utils/calculations';
import { convertToDkk, formatMoney, formatPercent } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface BudgetAllocationWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  metrics: DerivedMetrics;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateLimit: (budgetId: string, newLimitDkk: number) => void;
  onAddCategory: (name: string, group: BudgetGroup, limitDkk: number) => void;
  onDeleteCategory: (budgetId: string) => void;
}

export const BudgetAllocationWidget: React.FC<BudgetAllocationWidgetProps> = ({
  workspace,
  language = 'da',
  metrics,
  currency,
  eurRate,
  onUpdateLimit,
  onAddCategory,
  onDeleteCategory,
}) => {
  const da = language === 'da';
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState<BudgetGroup>(
    workspace.mode === 'personal' ? 'variable' : 'opex'
  );
  const [newLimit, setNewLimit] = useState('');

  const fixedTotalDkk = metrics.totalFixedCostsDkk;
  const variableAndOpexDkk = Math.max(
    0,
    metrics.totalExpensesExclPayrollDkk - metrics.totalFixedCostsDkk
  );
  const totalTrackedDkk = fixedTotalDkk + variableAndOpexDkk;
  const fixedSharePct = totalTrackedDkk > 0 ? (fixedTotalDkk / totalTrackedDkk) * 100 : 0;

  const groupLabel = (group: BudgetGroup): string => {
    if (group === 'fixed') return da ? 'Fast' : 'Fixed';
    if (group === 'variable') return da ? 'Variabel' : 'Variable';
    return 'OPEX';
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(newLimit.replace(',', '.'));
    if (!newName.trim() || Number.isNaN(parsed) || parsed <= 0) return;
    onAddCategory(
      newName.trim(),
      newGroup,
      Math.round(convertToDkk(parsed, currency, eurRate))
    );
    setNewName('');
    setNewLimit('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col gap-3.5">
      {/* Fixed vs Variable Summary Split */}
      <div className="pb-3 border-b border-[#F1F5F9] flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-3 tabular">
            <span className="text-[#475569]">
              {da ? 'Faste' : 'Fixed'}{' '}
              <strong className="font-semibold text-[#0F172A]">
                {formatMoney(fixedTotalDkk, currency, { eurRate })}
              </strong>
            </span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#475569]">
              {da ? 'Variable / OPEX' : 'Variable / OPEX'}{' '}
              <strong className="font-semibold text-[#4338CA]">
                {formatMoney(variableAndOpexDkk, currency, { eurRate })}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="no-print inline-flex items-center gap-1 text-[12px] font-medium text-[#4338CA] hover:text-[#312E81] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {adding
                ? da
                  ? 'Annullér'
                  : 'Cancel'
                : da
                ? 'Tilføj kategori'
                : 'Add line item'}
            </span>
          </button>
        </div>

        {/* Proportions bar */}
        <div className="h-1.5 bg-[#E2E8F0] rounded-full overflow-hidden flex">
          <div
            className="h-full bg-[#0F172A]"
            style={{ width: `${Math.min(100, fixedSharePct)}%` }}
            title={`${da ? 'Faste' : 'Fixed'}: ${formatPercent(fixedSharePct, 0, language)}`}
          />
          <div
            className="h-full bg-[#4338CA]"
            style={{
              width: `${totalTrackedDkk > 0 ? Math.max(0, 100 - fixedSharePct) : 0}%`,
            }}
            title={`${da ? 'Variable / OPEX' : 'Variable / OPEX'}: ${formatPercent(
              totalTrackedDkk > 0 ? 100 - fixedSharePct : 0,
              0,
              language
            )}`}
          />
        </div>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="no-print grid grid-cols-12 gap-2 p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={da ? 'Kategorinavn' : 'Category name'}
            className="col-span-12 sm:col-span-5 h-8 px-2.5 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded text-[#0F172A]"
            required
          />
          <select
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value as BudgetGroup)}
            className="col-span-6 sm:col-span-3 h-8 px-2 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded text-[#0F172A]"
          >
            <option value="fixed">{da ? 'Fast' : 'Fixed'}</option>
            <option value="variable">{da ? 'Variabel' : 'Variable'}</option>
            <option value="opex">OPEX</option>
          </select>
          <input
            type="number"
            min="1"
            step="any"
            value={newLimit}
            onChange={(e) => setNewLimit(e.target.value)}
            placeholder={da ? `Loft (${currency})` : `Cap (${currency})`}
            className="col-span-6 sm:col-span-2 h-8 px-2 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded text-[#0F172A] tabular"
            required
          />
          <button
            type="submit"
            className="col-span-12 sm:col-span-2 h-8 px-2.5 text-[12px] font-medium bg-[#0F172A] text-[#FFFFFF] rounded hover:bg-[#1E293B] transition-colors whitespace-nowrap"
          >
            {da ? 'Tilføj' : 'Add'}
          </button>
        </form>
      )}

      <div className="divide-y divide-[#F1F5F9]">
        {workspace.budgets.length === 0 && !adding && (
          <div className="py-5 text-center text-[12px] text-[#64748B]">
            {da
              ? 'Ingen budgetkategorier tilføjet endnu.'
              : 'No budget categories added yet.'}
          </div>
        )}
        {workspace.budgets.map((cat) => {
          const spentDkk = metrics.categoryActuals[cat.name] ?? 0;
          const pct = cat.monthlyLimitDkk > 0 ? (spentDkk / cat.monthlyLimitDkk) * 100 : 0;
          const clampedPct = Math.min(100, pct);
          const isOver = pct > 100;
          const isNear = pct >= 90 && pct <= 100;

          const barColor = isOver
            ? 'bg-[#BE123C]'
            : isNear
            ? 'bg-[#B45309]'
            : cat.group === 'fixed'
            ? 'bg-[#0F172A]'
            : 'bg-[#4338CA]';

          return (
            <div key={cat.id} className="group py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-[#0F172A] truncate">{cat.name}</span>
                  <span className="text-[#94A3B8]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[11px] text-[#64748B]">{groupLabel(cat.group)}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 tabular">
                  <span className="font-medium text-[#0F172A]">
                    {formatMoney(spentDkk, currency, { eurRate })}
                  </span>
                  <span className="text-[#94A3B8]">/</span>

                  <InlineEditableAmount
                    amountDkk={cat.monthlyLimitDkk}
                    currency={currency}
                    eurRate={eurRate}
                    language={language}
                    onSaveDkk={(val) => onUpdateLimit(cat.id, val)}
                    className="text-[#64748B]"
                    title={
                      da
                        ? `Redigér månedsloft for ${cat.name}`
                        : `Edit monthly cap for ${cat.name}`
                    }
                  />

                  <button
                    type="button"
                    onClick={() => onDeleteCategory(cat.id)}
                    aria-label={da ? `Fjern ${cat.name}` : `Remove ${cat.name}`}
                    className="no-print text-[#94A3B8] hover:text-[#BE123C] opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-2.5">
                <div className="flex-1 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${clampedPct}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] tabular w-16 text-right ${
                    isOver
                      ? 'text-[#BE123C] font-medium'
                      : isNear
                      ? 'text-[#B45309] font-medium'
                      : 'text-[#64748B]'
                  }`}
                >
                  {isOver
                    ? `${da ? 'Over' : 'Over'} ${formatPercent(pct - 100, 0, language)}`
                    : formatPercent(pct, 0, language)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
