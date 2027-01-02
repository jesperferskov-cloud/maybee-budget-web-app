import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  CurrencyCode,
  LanguageCode,
  PayrollEntry,
  WorkspaceDataset,
} from '../../types/budget';
import { calculatePayrollEntryTotal, DerivedMetrics } from '../../utils/calculations';
import { convertToDkk, formatMoney } from '../../utils/format';
import { InlineEditableAmount } from '../InlineEditableAmount';

interface PayrollWidgetProps {
  workspace: WorkspaceDataset;
  language?: LanguageCode;
  metrics: DerivedMetrics;
  currency: CurrencyCode;
  eurRate: number;
  onUpdatePayrollGross: (id: string, grossMonthlyDkk: number) => void;
  onAddPayroll: (entry: Omit<PayrollEntry, 'id'>) => void;
  onDeletePayroll: (id: string) => void;
}

export const PayrollWidget: React.FC<PayrollWidgetProps> = ({
  workspace,
  language = 'da',
  metrics,
  currency,
  eurRate,
  onUpdatePayrollGross,
  onAddPayroll,
  onDeletePayroll,
}) => {
  const da = language === 'da';
  const [adding, setAdding] = useState(false);
  const [role, setRole] = useState('');
  const [department, setDepartment] = useState(da ? 'Udvikling' : 'Engineering');
  const [grossInput, setGrossInput] = useState('');
  const [pensionPct, setPensionPct] = useState('8');

  const departmentOptions = da
    ? ['Udvikling', 'Design', 'Kommerciel', 'Drift', 'Ledelse']
    : ['Engineering', 'Design', 'Commercial', 'Operations', 'Leadership'];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedGross = parseFloat(grossInput.replace(',', '.'));
    const parsedPension = parseFloat(pensionPct.replace(',', '.')) || 8;
    if (!role.trim() || Number.isNaN(parsedGross) || parsedGross <= 0) return;

    const grossMonthlyDkk = Math.round(convertToDkk(parsedGross, currency, eurRate));
    const atpFerieDkk = Math.round(grossMonthlyDkk * 0.04);

    onAddPayroll({
      role: role.trim(),
      department,
      grossMonthlyDkk,
      pensionPct: parsedPension,
      atpFerieDkk,
    });

    setRole('');
    setGrossInput('');
    setAdding(false);
  };

  return (
    <div className="flex flex-col">
      <div className="px-5 py-3 flex items-center justify-between gap-3 border-b border-[#F1F5F9] dark:border-[#1E293B] text-[12px]">
        <div className="text-[#64748B] dark:text-[#94A3B8] tabular">
          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {workspace.payroll.length} {da ? 'ansatte' : 'FTE'}
          </strong>
          <span className="mx-2 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
            ·
          </span>
          {da ? 'Månedlig lønomkostning i alt' : 'Monthly employer total'}{' '}
          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(metrics.totalPayrollDkk, currency, { eurRate })}
          </strong>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!adding) setDepartment(departmentOptions[0]);
            setAdding((v) => !v);
          }}
          className="no-print inline-flex items-center gap-1 font-medium text-[#4338CA] dark:text-[#93A8E8] hover:text-[#312E81] dark:hover:text-[#B5C6F5] transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            {adding ? (da ? 'Annullér' : 'Cancel') : da ? 'Tilføj stilling' : 'Add role'}
          </span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleSubmit}
          className="no-print px-5 py-3 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-12 gap-2"
        >
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder={
              da ? 'Stilling (f.eks. Udvikler)' : 'Role title (e.g. QA Engineer)'
            }
            className="col-span-12 sm:col-span-4 h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
            required
          />
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="col-span-6 sm:col-span-3 h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded"
          >
            {departmentOptions.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            step="any"
            value={grossInput}
            onChange={(e) => setGrossInput(e.target.value)}
            placeholder={da ? `Brutto (${currency})` : `Gross (${currency})`}
            className="col-span-4 sm:col-span-2 h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
            required
          />
          <input
            type="number"
            min="0"
            max="30"
            step="0.5"
            value={pensionPct}
            onChange={(e) => setPensionPct(e.target.value)}
            title={da ? 'Arbejdsgiverpension %' : 'Employer pension %'}
            className="col-span-2 sm:col-span-1 h-8 px-1.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded tabular"
          />
          <button
            type="submit"
            className="col-span-12 sm:col-span-2 h-8 px-2.5 text-[12px] font-medium bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] rounded hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
          >
            {da ? 'Tilføj' : 'Add'}
          </button>
        </form>
      )}

      {workspace.payroll.length === 0 ? (
        <div className="px-5 py-8 text-center text-[13px] text-[#64748B] dark:text-[#94A3B8]">
          {da
            ? 'Ingen lønposter oprettet i dette budget.'
            : 'No payroll roles configured in this budget.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 pl-5 pr-3">
                  {da ? 'Stilling & Afdeling' : 'Role & Dept'}
                </th>
                <th className="py-2.5 px-3 text-right">{da ? 'Brutto' : 'Gross'}</th>
                <th className="py-2.5 px-3 text-right">Pension + ATP</th>
                <th className="py-2.5 pl-3 pr-5 text-right">
                  {da ? 'Samlet omkostning' : 'Total Cost'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-[12px]">
              {workspace.payroll.map((entry) => {
                const pensionDkk = Math.round(
                  entry.grossMonthlyDkk * (entry.pensionPct / 100)
                );
                const burdenDkk = pensionDkk + entry.atpFerieDkk;
                const totalDkk = calculatePayrollEntryTotal(entry);
                return (
                  <tr
                    key={entry.id}
                    className="group hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors"
                  >
                    <td className="py-2.5 pl-5 pr-3">
                      <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">{entry.role}</div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{entry.department}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular">
                      <InlineEditableAmount
                        amountDkk={entry.grossMonthlyDkk}
                        currency={currency}
                        eurRate={eurRate}
                        language={language}
                        onSaveDkk={(val) => onUpdatePayrollGross(entry.id, val)}
                        className="text-[#475569] dark:text-[#94A3B8]"
                        title={
                          da
                            ? `Redigér månedlig bruttoløn for ${entry.role}`
                            : `Edit gross monthly salary for ${entry.role}`
                        }
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right tabular text-[#64748B] dark:text-[#94A3B8]">
                      {formatMoney(burdenDkk, currency, { eurRate })}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right tabular font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      <div className="inline-flex items-center justify-end gap-2">
                        <span>{formatMoney(totalDkk, currency, { eurRate })}</span>
                        <button
                          type="button"
                          onClick={() => onDeletePayroll(entry.id)}
                          aria-label={da ? `Fjern ${entry.role}` : `Remove ${entry.role}`}
                          className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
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
