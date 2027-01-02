import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  CurrencyCode,
  LanguageCode,
  SavingsGoal,
  WorkspaceDataset,
} from '../../types/budget';
import { convertToDkk, formatMoney, formatPercent } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface SavingsGoalsWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateGoalField: (
    goalId: string,
    field: 'currentDkk' | 'targetDkk' | 'monthlyContributionDkk',
    valueDkk: number
  ) => void;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onDeleteGoal: (goalId: string) => void;
}

export const SavingsGoalsWidget: React.FC<SavingsGoalsWidgetProps> = ({
  workspace,
  language = 'da',
  currency,
  eurRate,
  onUpdateGoalField,
  onAddGoal,
  onDeleteGoal,
}) => {
  const da = language === 'da';
  const defaultAccountType = da ? 'Opsparingskonto' : 'Savings Reserve';
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState(defaultAccountType);
  const [targetInput, setTargetInput] = useState('');
  const [monthlyInput, setMonthlyInput] = useState('');

  const totalSavedDkk = workspace.savingsGoals.reduce((sum, g) => sum + g.currentDkk, 0);
  const totalMonthlyDkk = workspace.savingsGoals.reduce(
    (sum, g) => sum + g.monthlyContributionDkk,
    0
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTarget = parseFloat(targetInput.replace(',', '.'));
    const parsedMonthly = parseFloat(monthlyInput.replace(',', '.')) || 0;
    if (!name.trim() || Number.isNaN(parsedTarget) || parsedTarget <= 0) return;

    onAddGoal({
      name: name.trim(),
      accountType: accountType.trim() || defaultAccountType,
      currentDkk: 0,
      targetDkk: Math.round(convertToDkk(parsedTarget, currency, eurRate)),
      monthlyContributionDkk: Math.round(convertToDkk(parsedMonthly, currency, eurRate)),
    });
    setName('');
    setAccountType(defaultAccountType);
    setTargetInput('');
    setMonthlyInput('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
        <span className="text-[#64748B] dark:text-[#94A3B8]">
          {da ? 'Reserveret' : 'Reserves'}{' '}
          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
            {formatMoney(totalSavedDkk, currency, { eurRate })}
          </strong>
          <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#059669] dark:text-[#34D399] font-medium tabular">
            +{formatMoney(totalMonthlyDkk, currency, { eurRate })}
            {da ? '/md.' : '/mo'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            if (!adding) setAccountType(defaultAccountType);
            setAdding((v) => !v);
          }}
          className="no-print inline-flex items-center gap-1 font-medium text-[#4338CA] dark:text-[#93A8E8] hover:text-[#312E81] dark:hover:text-[#B5C6F5] transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{adding ? (da ? 'Annullér' : 'Cancel') : da ? 'Tilføj mål' : 'Add goal'}</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="no-print grid grid-cols-12 gap-2 p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              da ? 'Navn på mål (f.eks. Boligopsparing)' : 'Goal name (e.g. Home Deposit)'
            }
            className="col-span-12 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
            required
          />
          <input
            type="text"
            value={accountType}
            onChange={(e) => setAccountType(e.target.value)}
            placeholder={da ? 'Kontotype' : 'Account type'}
            className="col-span-12 sm:col-span-4 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
          />
          <input
            type="number"
            min="1"
            step="any"
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            placeholder={da ? `Mål (${currency})` : `Target (${currency})`}
            className="col-span-6 sm:col-span-3 h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
            required
          />
          <input
            type="number"
            min="0"
            step="any"
            value={monthlyInput}
            onChange={(e) => setMonthlyInput(e.target.value)}
            placeholder={da ? `${currency}/md.` : `${currency}/mo`}
            className="col-span-6 sm:col-span-3 h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
          />
          <button
            type="submit"
            className="col-span-12 sm:col-span-2 h-8 px-2 text-[12px] font-medium bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] rounded hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0]"
          >
            {da ? 'Tilføj' : 'Add'}
          </button>
        </form>
      )}

      <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
        {workspace.savingsGoals.length === 0 && !adding && (
          <div className="py-5 text-center text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            <p>
              {da
                ? 'Ingen opsparingsmål oprettet endnu (0,00 kr.).'
                : 'No savings goals created yet (0.00).'}
            </p>
            <button
              type="button"
              onClick={() => {
                setAccountType(defaultAccountType);
                setAdding(true);
              }}
              className="no-print mt-1.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#4338CA] dark:text-[#93A8E8] hover:text-[#312E81] dark:hover:text-[#B5C6F5]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{da ? 'Tilføj første opsparingsmål' : 'Add first savings goal'}</span>
            </button>
          </div>
        )}
        {workspace.savingsGoals.map((goal) => {
          const pct = goal.targetDkk > 0 ? Math.min(100, (goal.currentDkk / goal.targetDkk) * 100) : 0;
          const remainingDkk = Math.max(0, goal.targetDkk - goal.currentDkk);
          const monthsLeft =
            goal.monthlyContributionDkk > 0 && remainingDkk > 0
              ? Math.ceil(remainingDkk / goal.monthlyContributionDkk)
              : 0;

          const statusHint =
            remainingDkk <= 0
              ? da
                ? ' · Mål nået'
                : ' · Target reached'
              : monthsLeft > 0
              ? da
                ? ` · ${monthsLeft} md. til mål`
                : ` · ${monthsLeft} mo to target`
              : da
              ? ' · Ingen månedlig overførsel'
              : ' · No monthly transfer';

          return (
            <div key={goal.id} className="group py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                    {goal.name}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                    {goal.accountType}
                    {statusHint}
                  </div>
                </div>

                <div className="text-right shrink-0 tabular text-[12px]">
                  <div className="inline-flex items-center gap-1.5">
                    <InlineEditableAmount
                      amountDkk={goal.currentDkk}
                      currency={currency}
                      eurRate={eurRate}
                      language={language}
                      onSaveDkk={(val) => onUpdateGoalField(goal.id, 'currentDkk', val)}
                      className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                      title={
                        da
                          ? `Redigér aktuel saldo for ${goal.name}`
                          : `Edit current balance for ${goal.name}`
                      }
                    />
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label={da ? `Fjern ${goal.name}` : `Remove ${goal.name}`}
                      className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'af' : 'of'}{' '}
                    <InlineEditableAmount
                      amountDkk={goal.targetDkk}
                      currency={currency}
                      eurRate={eurRate}
                      language={language}
                      onSaveDkk={(val) => onUpdateGoalField(goal.id, 'targetDkk', val)}
                      className="text-[11px] text-[#64748B] dark:text-[#94A3B8]"
                      inputWidthClass="w-20"
                      title={
                        da ? `Redigér mål for ${goal.name}` : `Edit target for ${goal.name}`
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2.5">
                <div className="flex-1 h-1.5 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#059669]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[11px] text-[#475569] dark:text-[#94A3B8] tabular w-10 text-right">
                  {formatPercent(pct, 0, language)}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                <span>{da ? 'Månedlig overførsel' : 'Monthly transfer'}</span>
                <InlineEditableAmount
                  amountDkk={goal.monthlyContributionDkk}
                  currency={currency}
                  eurRate={eurRate}
                  language={language}
                  onSaveDkk={(val) =>
                    onUpdateGoalField(goal.id, 'monthlyContributionDkk', val)
                  }
                  className="text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9]"
                  inputWidthClass="w-20"
                  suffix={da ? '/md.' : '/mo'}
                  title={
                    da
                      ? `Redigér månedlig overførsel for ${goal.name}`
                      : `Edit monthly transfer for ${goal.name}`
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
