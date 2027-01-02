import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { CurrencyCode, LanguageCode } from '../types/budget';
import { convertFromDkk, convertToDkk, formatMoney } from '../utils/format';

interface InlineEditableAmountProps {
  amountDkk: number;
  currency: CurrencyCode;
  eurRate: number;
  language?: LanguageCode;
  onSaveDkk: (newAmountDkk: number) => void;
  allowNegative?: boolean;
  signed?: boolean;
  className?: string;
  inputWidthClass?: string;
  title?: string;
  suffix?: string;
  /** Optional inline label rendered inside the clickable trigger so clicking the label also begins editing */
  label?: string;
  showEditIcon?: boolean;
}

function parseEditableAmount(raw: string): number {
  let cleaned = raw
    .replace(/\u00A0/g, '')
    .replace(/\s+/g, '')
    .replace(/kr\.?|DKK|EUR|€|\$/gi, '')
    .replace(/−/g, '-')
    .trim();

  if (!cleaned) return NaN;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(',', '.');
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  return parseFloat(cleaned);
}

export const InlineEditableAmount: React.FC<InlineEditableAmountProps> = ({
  amountDkk,
  currency,
  eurRate,
  language = 'da',
  onSaveDkk,
  allowNegative = false,
  signed = false,
  className = 'font-medium text-[#0F172A] dark:text-[#F1F5F9]',
  inputWidthClass = 'w-24',
  title,
  suffix = '',
  label,
  showEditIcon = false,
}) => {
  const effectiveTitle =
    title ?? (language === 'da' ? 'Klik for at redigere beløb' : 'Click to edit value');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const beginEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    const converted = Math.round(convertFromDkk(amountDkk, currency, eurRate) * 100) / 100;
    setDraft(
      currency === 'DKK'
        ? String(converted).replace('.', ',')
        : String(converted)
    );
    setEditing(true);
  };

  const commit = () => {
    const parsed = parseEditableAmount(draft);
    if (!Number.isNaN(parsed) && (allowNegative || parsed >= 0)) {
      onSaveDkk(Math.round(convertToDkk(parsed, currency, eurRate) * 100) / 100);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <span
        className="inline-flex items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {label && <span className="text-[#64748B] dark:text-[#94A3B8]">{label}:</span>}
        <input
          type="text"
          inputMode="decimal"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditing(false);
            }
          }}
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
          aria-label={effectiveTitle}
          className={`${inputWidthClass} h-6 px-1.5 text-right text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#4338CA] dark:border-[#93A8E8] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular focus:outline-none`}
        />
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={beginEdit}
      title={effectiveTitle}
      className={`group inline-flex items-center gap-1.5 tabular rounded px-1.5 py-0.5 -mx-1 hover:bg-[#FFFFFF] dark:hover:bg-[#1E293B] hover:ring-1 hover:ring-[#CBD5E1] dark:hover:ring-[#475569] transition-colors cursor-text ${
        label ? '' : className
      }`}
    >
      {label && (
        <span className="text-[#64748B] dark:text-[#94A3B8] font-normal group-hover:text-[#0F172A] dark:group-hover:text-[#F1F5F9] transition-colors">
          {label}:
        </span>
      )}
      <span className={`${label ? className : ''} group-hover:text-[#4338CA] dark:group-hover:text-[#B5C6F5] transition-colors`}>
        {formatMoney(amountDkk, currency, { eurRate, signed })}
      </span>
      {suffix && <span className="text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">{suffix}</span>}
      {showEditIcon && (
        <Pencil className="w-2.5 h-2.5 text-[#94A3B8] dark:text-[#64748B] group-hover:text-[#4338CA] dark:group-hover:text-[#B5C6F5] transition-colors shrink-0" />
      )}
    </button>
  );
};
