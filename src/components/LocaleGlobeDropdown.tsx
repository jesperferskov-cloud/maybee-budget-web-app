import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { CurrencyCode, LanguageCode } from '../types/budget';

export interface LocaleCurrencyOption {
  id: 'da-DKK' | 'en-EUR';
  language: LanguageCode;
  currency: CurrencyCode;
  label: string;
}

export const LOCALE_CURRENCY_OPTIONS: readonly LocaleCurrencyOption[] = [
  {
    id: 'da-DKK',
    language: 'da',
    currency: 'DKK',
    label: 'Dansk · DKK',
  },
  {
    id: 'en-EUR',
    language: 'en',
    currency: 'EUR',
    label: 'English · EUR',
  },
] as const;

interface LocaleGlobeDropdownProps {
  language: LanguageCode;
  currency: CurrencyCode;
  onSelectLocaleCurrency: (language: LanguageCode, currency: CurrencyCode) => void;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
}

export const LocaleGlobeDropdown: React.FC<LocaleGlobeDropdownProps> = ({
  language,
  currency,
  onSelectLocaleCurrency,
  size = 'sm',
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const da = language === 'da';

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activePreset = LOCALE_CURRENCY_OPTIONS.find(
    (opt) => opt.language === language && opt.currency === currency
  );
  const currentSummary = activePreset
    ? activePreset.label
    : `${language === 'da' ? 'Dansk' : 'English'} · ${currency}`;

  const triggerAriaLabel = da
    ? `Sprog og valuta (${currentSummary})`
    : `Language and currency (${currentSummary})`;

  const heightClass = size === 'md' ? 'h-8 px-2' : 'h-7 px-2';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerAriaLabel}
        title={triggerAriaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`${heightClass} inline-flex items-center justify-center gap-1 rounded-md border transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A4C86] dark:focus-visible:outline-[#93A8E8] focus-visible:outline-offset-1 ${
          open
            ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]'
            : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
        }`}
      >
        <Globe className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <ChevronDown
          className={`w-3 h-3 text-[#64748B] dark:text-[#94A3B8] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0F172A] dark:text-[#F1F5F9]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={da ? 'Vælg sprog og valuta' : 'Choose language and currency'}
          className={`absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } top-full mt-1.5 min-w-[168px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg shadow-lg py-1 z-50`}
        >
          {LOCALE_CURRENCY_OPTIONS.map((opt) => {
            const isActive = opt.language === language && opt.currency === currency;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                onClick={() => {
                  onSelectLocaleCurrency(opt.language, opt.currency);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-[12px] flex items-center justify-between gap-3 transition-colors duration-150 whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F8FAFC] dark:bg-[#0F172A] font-semibold text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'font-medium text-[#475569] dark:text-[#94A3B8] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <span className="tabular">{opt.label}</span>
                {isActive && (
                  <Check className="w-3.5 h-3.5 text-[#0F172A] dark:text-[#F1F5F9] shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}

          {!activePreset && (
            <div className="mt-1 pt-1.5 pb-1 px-3 border-t border-[#F1F5F9] dark:border-[#1E293B] text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular whitespace-nowrap">
              {da ? 'Aktiv:' : 'Active:'} {currentSummary}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
