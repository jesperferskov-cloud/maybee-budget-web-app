import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CurrencyCode, CustomBucket, LanguageCode } from '../../types/budget';
import { convertToDkk, formatMoney, formatPercent } from '../../utils/format';

interface CustomBucketWidgetProps {
  bucket: CustomBucket;
  language?: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onAddItem: (bucketId: string, label: string, amountDkk: number) => void;
  onDeleteItem: (bucketId: string, itemId: string) => void;
}

export const CustomBucketWidget: React.FC<CustomBucketWidgetProps> = ({
  bucket,
  language = 'da',
  currency,
  eurRate,
  onAddItem,
  onDeleteItem,
}) => {
  const da = language === 'da';
  const [label, setLabel] = useState('');
  const [amountInput, setAmountInput] = useState('');

  const totalDkk = bucket.items.reduce((sum, item) => sum + item.amountDkk, 0);
  const pct =
    bucket.monthlyTargetDkk > 0 ? (totalDkk / bucket.monthlyTargetDkk) * 100 : 0;
  const isOver = pct > 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(amountInput.replace(',', '.'));
    if (!label.trim() || Number.isNaN(parsed) || parsed <= 0) return;
    onAddItem(bucket.id, label.trim(), Math.round(convertToDkk(parsed, currency, eurRate)));
    setLabel('');
    setAmountInput('');
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div>
        <div className="flex items-baseline justify-between text-[12px] tabular">
          <span className="font-semibold text-[18px] text-[#0F172A] dark:text-[#F1F5F9]">
            {formatMoney(totalDkk, currency, { eurRate })}
          </span>
          <span className={isOver ? 'text-[#BE123C] dark:text-[#FB7185] font-medium' : 'text-[#64748B] dark:text-[#94A3B8]'}>
            {formatPercent(pct, 0, language)} {da ? 'af' : 'of'}{' '}
            {formatMoney(bucket.monthlyTargetDkk, currency, { eurRate })}
          </span>
        </div>
        <div className="mt-2 h-1.5 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${isOver ? 'bg-[#BE123C]' : 'bg-[#4338CA]'}`}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </div>
      </div>

      <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-[12px]">
        {bucket.items.length === 0 ? (
          <p className="py-3 text-[#64748B] dark:text-[#94A3B8]">
            {da ? 'Ingen poster registreret endnu.' : 'No line items recorded yet.'}
          </p>
        ) : (
          bucket.items.map((item) => (
            <div key={item.id} className="group py-2 flex items-center justify-between gap-2">
              <span className="text-[#0F172A] dark:text-[#F1F5F9] truncate">{item.label}</span>
              <div className="inline-flex items-center gap-2 shrink-0 tabular">
                <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatMoney(item.amountDkk, currency, { eurRate })}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteItem(bucket.id, item.id)}
                  aria-label={da ? `Fjern ${item.label}` : `Remove ${item.label}`}
                  className="no-print text-[#94A3B8] dark:text-[#64748B] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="no-print flex items-center gap-2 pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]"
      >
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={da ? 'Tilføj post' : 'Add line item'}
          className="flex-1 h-8 px-2.5 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded"
          required
        />
        <input
          type="number"
          min="1"
          step="any"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          placeholder={currency}
          className="w-24 h-8 px-2 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded tabular"
          required
        />
        <button
          type="submit"
          aria-label={da ? 'Tilføj post' : 'Add line item'}
          className="h-8 w-8 inline-flex items-center justify-center rounded bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
