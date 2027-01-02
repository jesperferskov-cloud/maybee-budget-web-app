import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  CurrencyCode,
  DepartmentBudget,
  LanguageCode,
  WorkspaceDataset,
} from '../../types/budget';
import { calculatePayrollEntryTotal } from '../../utils/calculations';
import { convertToDkk, formatMoney, formatPercent } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface DepartmentCostsWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onUpdateDepartment: (
    id: string,
    field: 'monthlyBudgetDkk' | 'nonPayrollSpendDkk',
    valueDkk: number
  ) => void;
  onAddDepartment: (dept: Omit<DepartmentBudget, 'id'>) => void;
  onDeleteDepartment: (id: string) => void;
}

export const DepartmentCostsWidget: React.FC<DepartmentCostsWidgetProps> = ({
  workspace,
  language = 'da',
  currency,
  eurRate,
  onUpdateDepartment,
  onAddDepartment,
  onDeleteDepartment,
}) => {
  const da = language === 'da';
  const [adding, setAdding] = useState(false);
  const [deptName, setDeptName] = useState('');
  const [budgetInput, setBudgetInput] = useState('');
  const [spendInput, setSpendInput] = useState('');

  const payrollByDept = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of workspace.payroll) {
      map[p.department] = (map[p.department] ?? 0) + calculatePayrollEntryTotal(p);
    }
    return map;
  }, [workspace.payroll]);

  const rows = workspace.departmentBudgets.map((d) => {
    const payrollDkk = payrollByDept[d.department] ?? 0;
    const totalSpendDkk = payrollDkk + d.nonPayrollSpendDkk;
    const pct = d.monthlyBudgetDkk > 0 ? (totalSpendDkk / d.monthlyBudgetDkk) * 100 : 0;
    return { ...d, payrollDkk, totalSpendDkk, pct };
  });

  const totalActualDkk = rows.reduce((s, r) => s + r.totalSpendDkk, 0);
  const totalBudgetDkk = rows.reduce((s, r) => s + r.monthlyBudgetDkk, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBudget = parseFloat(budgetInput.replace(',', '.'));
    const parsedSpend = parseFloat(spendInput.replace(',', '.')) || 0;
    if (!deptName.trim() || Number.isNaN(parsedBudget) || parsedBudget <= 0) return;

    onAddDepartment({
      department: deptName.trim(),
      monthlyBudgetDkk: Math.round(convertToDkk(parsedBudget, currency, eurRate)),
      nonPayrollSpendDkk: Math.round(convertToDkk(parsedSpend, currency, eurRate)),
    });
    setDeptName('');
    setBudgetInput('');
    setSpendInput('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B] text-[12px] tabular">
        <span className="text-[#64748B] dark:text-[#94A3B8]">
          {da ? 'Allokeret' : 'Allocated'}{' '}
          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(totalActualDkk, currency, { eurRate })}
          </strong>{' '}
          {da ? 'af' : 'of'} {formatMoney(totalBudgetDkk, currency, { eurRate })}
        </span>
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
              ? 'Tilføj afdeling'
              : 'Add department'}
          </span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAdd}
          className="no-print grid grid-cols-12 gap-2 p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]"
        >
          <input
            type="text"
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            placeholder={da ? 'Afdelingsnavn' : 'Department name'}
            className="col-span-12 sm:col-span-4 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
            required
          />
          <input
            type="number"
            min="1"
            step="any"
            value={budgetInput}
            onChange={(e) => setBudgetInput(e.target.value)}
            placeholder={`Budget (${currency})`}
            className="col-span-6 sm:col-span-3 h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
            required
          />
          <input
            type="number"
            min="0"
            step="any"
            value={spendInput}
            onChange={(e) => setSpendInput(e.target.value)}
            placeholder={`OPEX (${currency})`}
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
        {rows.length === 0 && !adding && (
          <div className="py-5 text-center text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            {da
              ? 'Ingen afdelingsbudgetter oprettet endnu.'
              : 'No department budgets created yet.'}
          </div>
        )}
        {rows.map((dept) => {
          const isOver = dept.pct > 100;
          const isNear = dept.pct >= 90 && dept.pct <= 100;
          const barColor = isOver
            ? 'bg-[#BE123C]'
            : isNear
            ? 'bg-[#B45309]'
            : 'bg-[#4338CA]';

          return (
            <div key={dept.id} className="group py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-2 text-[12px]">
                <div className="min-w-0">
                  <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{dept.department}</span>
                  <span className="ml-2 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                    {da ? 'Løn' : 'Payroll'} {formatMoney(dept.payrollDkk, currency, { eurRate })}{' '}
                    · OPEX{' '}
                    <InlineEditableAmount
                      amountDkk={dept.nonPayrollSpendDkk}
                      currency={currency}
                      eurRate={eurRate}
                      language={language}
                      onSaveDkk={(val) =>
                        onUpdateDepartment(dept.id, 'nonPayrollSpendDkk', val)
                      }
                      className="text-[11px] text-[#475569] dark:text-[#94A3B8] font-medium"
                      inputWidthClass="w-20"
                      title={
                        da
                          ? `Redigér OPEX for ${dept.department}`
                          : `Edit ${dept.department} non-payroll OPEX`
                      }
                    />
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 shrink-0 tabular">
                  <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {formatMoney(dept.totalSpendDkk, currency, { eurRate })}
                  </span>
                  <span className="text-[#94A3B8] dark:text-[#64748B]">/</span>
                  <InlineEditableAmount
                    amountDkk={dept.monthlyBudgetDkk}
                    currency={currency}
                    eurRate={eurRate}
                    language={language}
                    onSaveDkk={(val) =>
                      onUpdateDepartment(dept.id, 'monthlyBudgetDkk', val)
                    }
                    className="text-[#64748B] dark:text-[#94A3B8]"
                    title={
                      da
                        ? `Redigér månedligt budget for ${dept.department}`
                        : `Edit ${dept.department} monthly budget`
                    }
                  />
                  <button
                    type="button"
                    onClick={() => onDeleteDepartment(dept.id)}
                    aria-label={da ? `Fjern ${dept.department}` : `Remove ${dept.department}`}
                    className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] opacity-0 group-hover:opacity-100 transition-opacity ml-0.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2.5">
                <div className="flex-1 h-1.5 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.min(100, dept.pct)}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] tabular w-16 text-right ${
                    isOver
                      ? 'text-[#BE123C] dark:text-[#FB7185] font-medium'
                      : isNear
                      ? 'text-[#B45309] dark:text-[#FBBF24] font-medium'
                      : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {isOver
                    ? `Over ${formatPercent(dept.pct - 100, 0, language)}`
                    : formatPercent(dept.pct, 0, language)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
