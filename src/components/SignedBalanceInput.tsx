import React, { useEffect, useState } from 'react';
import { CurrencyCode, LanguageCode } from '../types/budget';
import { convertFromDkk, convertToDkk, formatMoney } from '../utils/format';

interface SignedBalanceInputProps {
  id?: string;
  valueDkk: number;
  currency: CurrencyCode;
  eurRate: number;
  language: LanguageCode;
  /** Called immediately on valid input or sign flip (great for forms before submit) */
  onDraftChangeDkk?: (nextDkk: number) => void;
  /** Called when user blurs, presses Enter, or toggles sign */
  onCommitDkk?: (nextDkk: number) => void;
  /** Optional agreed credit/overdraft facility ("Kreditramme / budgetkredit", >= 0) */
  showCreditLimit?: boolean;
  creditLimitDkk?: number;
  onCreditLimitDraftChangeDkk?: (nextDkk: number) => void;
  onCreditLimitCommitDkk?: (nextDkk: number) => void;
  compact?: boolean;
  showResultSummary?: boolean;
}

function parsePositiveMagnitude(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/−/g, '-')
    .replace(/kr\.?/gi, '')
    .replace(/dkk|eur|€/gi, '')
    .replace(/\s+/g, '');

  if (cleaned === '' || cleaned === '-' || cleaned === '+') return 0;

  const unsigned = cleaned.replace(/^[+-]+/, '');
  if (unsigned === '') return 0;

  let normalized = unsigned;
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

function formatInputMagnitude(amountDkk: number, currency: CurrencyCode, eurRate: number): string {
  const converted = Math.abs(convertFromDkk(amountDkk, currency, eurRate));
  if (converted < 0.005) return '';
  const rounded = Math.round(converted * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.005) {
    return String(Math.round(rounded));
  }
  return currency === 'DKK' ? rounded.toFixed(2).replace('.', ',') : rounded.toFixed(2);
}

export const SignedBalanceInput: React.FC<SignedBalanceInputProps> = ({
  id,
  valueDkk,
  currency,
  eurRate,
  language,
  onDraftChangeDkk,
  onCommitDkk,
  showCreditLimit = false,
  creditLimitDkk = 0,
  onCreditLimitDraftChangeDkk,
  onCreditLimitCommitDkk,
  compact = false,
  showResultSummary = false,
}) => {
  const da = language === 'da';
  const [sign, setSign] = useState<'positive' | 'negative'>(() =>
    valueDkk < -0.005 ? 'negative' : 'positive'
  );
  const [rawText, setRawText] = useState<string>(() =>
    formatInputMagnitude(valueDkk, currency, eurRate)
  );
  const [isFocused, setIsFocused] = useState(false);

  const safeCreditLimit = Math.max(0, creditLimitDkk || 0);
  const [creditRawText, setCreditRawText] = useState<string>(() =>
    formatInputMagnitude(safeCreditLimit, currency, eurRate)
  );
  const [isCreditFocused, setIsCreditFocused] = useState(false);

  // Sync external updates when not actively typing
  useEffect(() => {
    if (isFocused) return;
    if (valueDkk < -0.005) {
      setSign('negative');
    } else if (valueDkk > 0.005) {
      setSign('positive');
    }
    setRawText(formatInputMagnitude(valueDkk, currency, eurRate));
  }, [valueDkk, currency, eurRate, isFocused]);

  useEffect(() => {
    if (isCreditFocused) return;
    setCreditRawText(formatInputMagnitude(safeCreditLimit, currency, eurRate));
  }, [safeCreditLimit, currency, eurRate, isCreditFocused]);

  const computeSignedDkk = (text: string, activeSign: 'positive' | 'negative'): number | null => {
    const mag = parsePositiveMagnitude(text);
    if (mag === null) return null;
    if (mag === 0) return 0;
    const signedDisplay = activeSign === 'negative' ? -mag : mag;
    return Math.round(convertToDkk(signedDisplay, currency, eurRate) * 100) / 100;
  };

  const computePositiveCreditDkk = (text: string): number | null => {
    const mag = parsePositiveMagnitude(text);
    if (mag === null) return null;
    if (mag === 0) return 0;
    return Math.max(0, Math.round(convertToDkk(mag, currency, eurRate) * 100) / 100);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let nextRaw = e.target.value;
    let nextSign = sign;

    // Seamless direct negative/positive typing (e.g. typing "-2500" flips toggle automatically)
    if (nextRaw.includes('-') || nextRaw.includes('−')) {
      nextSign = 'negative';
      nextRaw = nextRaw.replace(/[-−]/g, '');
      setSign('negative');
    } else if (nextRaw.includes('+')) {
      nextSign = 'positive';
      nextRaw = nextRaw.replace(/\+/g, '');
      setSign('positive');
    }

    setRawText(nextRaw);
    const dkk = computeSignedDkk(nextRaw, nextSign);
    if (dkk !== null && onDraftChangeDkk) {
      onDraftChangeDkk(dkk);
    }
  };

  const handleSelectSign = (nextSign: 'positive' | 'negative') => {
    setSign(nextSign);
    const dkk = computeSignedDkk(rawText, nextSign);
    if (dkk !== null) {
      onDraftChangeDkk?.(dkk);
      onCommitDkk?.(dkk);
    }
  };

  const commitNow = () => {
    setIsFocused(false);
    const dkk = computeSignedDkk(rawText, sign);
    if (dkk === null) {
      // Revert to last valid external value
      setSign(valueDkk < -0.005 ? 'negative' : 'positive');
      setRawText(formatInputMagnitude(valueDkk, currency, eurRate));
      return;
    }
    if (dkk === 0) {
      setRawText('');
    }
    onDraftChangeDkk?.(dkk);
    onCommitDkk?.(dkk);
  };

  const handleCreditChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Credit limit is always a non-negative facility amount
    const cleaned = e.target.value.replace(/[-−+]/g, '');
    setCreditRawText(cleaned);
    const dkk = computePositiveCreditDkk(cleaned);
    if (dkk !== null) {
      onCreditLimitDraftChangeDkk?.(dkk);
    }
  };

  const commitCreditNow = () => {
    setIsCreditFocused(false);
    const dkk = computePositiveCreditDkk(creditRawText);
    if (dkk === null) {
      setCreditRawText(formatInputMagnitude(safeCreditLimit, currency, eurRate));
      return;
    }
    if (dkk === 0) {
      setCreditRawText('');
    }
    onCreditLimitDraftChangeDkk?.(dkk);
    onCreditLimitCommitDkk?.(dkk);
  };

  const currentPreviewDkk = computeSignedDkk(rawText, sign) ?? valueDkk;
  const currentCreditPreviewDkk =
    computePositiveCreditDkk(creditRawText) ?? safeCreditLimit;
  const availableBufferDkk =
    Math.round((currentPreviewDkk + currentCreditPreviewDkk) * 100) / 100;

  const isNegative = currentPreviewDkk < -0.005;
  const isPositive = currentPreviewDkk > 0.005;
  const isNegativeMode = sign === 'negative';
  const creditInputId = id ? `${id}-credit-limit` : undefined;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* Explicit Surplus (+) / Deficit (−) segmented toggle */}
        <div
          role="group"
          aria-label={da ? 'Vælg overskud eller underskud' : 'Choose surplus or deficit'}
          className="inline-flex items-center rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] p-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => handleSelectSign('positive')}
            className={`${
              compact ? 'h-7 px-2.5 text-[11.5px]' : 'h-8 px-3 text-[12px]'
            } rounded-[4px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              !isNegativeMode
                ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#157A5B] dark:text-[#34D399] shadow-[0_1px_1px_rgba(15,23,42,0.06)]'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            {da ? '+ Overskud' : '+ Surplus'}
          </button>
          <button
            type="button"
            onClick={() => handleSelectSign('negative')}
            className={`${
              compact ? 'h-7 px-2.5 text-[11.5px]' : 'h-8 px-3 text-[12px]'
            } rounded-[4px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              isNegativeMode
                ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#B42840] dark:text-[#FB7185] shadow-[0_1px_1px_rgba(15,23,42,0.06)]'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            {da ? '− Underskud' : '− Deficit'}
          </button>
        </div>

        {/* Numeric input with clear semantic sign & currency suffix */}
        <div className="relative flex-1 min-w-[155px] max-w-[220px]">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] font-semibold tabular ${
              isNegativeMode
                ? 'text-[#B42840] dark:text-[#FB7185]'
                : isPositive
                ? 'text-[#157A5B] dark:text-[#34D399]'
                : 'text-[#94A3B8] dark:text-[#64748B]'
            }`}
          >
            {isNegativeMode ? '−' : '+'}
          </span>
          <input
            id={id}
            type="text"
            inputMode="decimal"
            value={rawText}
            onFocus={() => setIsFocused(true)}
            onChange={handleTextChange}
            onBlur={commitNow}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitNow();
              } else if (e.key === 'Escape') {
                setIsFocused(false);
                setSign(valueDkk < -0.005 ? 'negative' : 'positive');
                setRawText(formatInputMagnitude(valueDkk, currency, eurRate));
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            placeholder={isNegativeMode ? (da ? 'f.eks. 2.500' : 'e.g. 2500') : '0'}
            className={`w-full ${
              compact ? 'h-8 text-[12.5px]' : 'h-9 text-[13.5px]'
            } pl-7 pr-11 text-right bg-[#FFFFFF] dark:bg-[#111827] border rounded-md tabular font-medium transition-colors placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] ${
              isNegativeMode
                ? 'border-[#FDA4AF] dark:border-[#6B1D30] text-[#B42840] dark:text-[#FB7185] focus:border-[#B42840] dark:focus:border-[#FB7185]'
                : isPositive
                ? 'border-[#CBD5E1] dark:border-[#334155] text-[#157A5B] dark:text-[#34D399] focus:border-[#157A5B] dark:focus:border-[#34D399]'
                : 'border-[#CBD5E1] dark:border-[#334155] text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#172A3A] dark:focus:border-[#93A8E8]'
            }`}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
            {currency === 'DKK' ? 'kr.' : 'EUR'}
          </span>
        </div>
      </div>

      {/* Optional Credit Limit ("Kreditramme / budgetkredit (valgfri)") */}
      {showCreditLimit && (
        <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={creditInputId}
              className="text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]"
            >
              {da
                ? 'Kreditramme / budgetkredit (valgfri)'
                : 'Credit limit / overdraft facility (optional)'}
            </label>

            <div className="relative w-[170px] sm:w-[190px]">
              <input
                id={creditInputId}
                type="text"
                inputMode="decimal"
                value={creditRawText}
                onFocus={() => setIsCreditFocused(true)}
                onChange={handleCreditChange}
                onBlur={commitCreditNow}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCreditNow();
                  } else if (e.key === 'Escape') {
                    setIsCreditFocused(false);
                    setCreditRawText(
                      formatInputMagnitude(safeCreditLimit, currency, eurRate)
                    );
                    (e.currentTarget as HTMLInputElement).blur();
                  }
                }}
                placeholder="0"
                className={`w-full ${
                  compact ? 'h-8 text-[12.5px]' : 'h-8.5 text-[13px]'
                } pl-3 pr-11 text-right bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md tabular font-medium text-[#0F172A] dark:text-[#F1F5F9] transition-colors placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:border-[#172A3A] dark:focus:border-[#93A8E8]`}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                {currency === 'DKK' ? 'kr.' : 'EUR'}
              </span>
            </div>
          </div>

          {/* Calculated Available Buffer & Accurate Startsaldo Summary */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md px-3 py-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular">
              <span>
                {da ? 'Startsaldo (Primo):' : 'Opening balance:'}{' '}
                <strong
                  className={`font-semibold ${
                    isNegative
                      ? 'text-[#B42840] dark:text-[#FB7185]'
                      : isPositive
                      ? 'text-[#157A5B] dark:text-[#34D399]'
                      : 'text-[#0F172A] dark:text-[#F1F5F9]'
                  }`}
                >
                  {formatMoney(currentPreviewDkk, currency, {
                    eurRate,
                    signed: isPositive || isNegative,
                  })}
                </strong>
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                ·
              </span>
              <span>
                {da ? 'Disponibel buffer:' : 'Available buffer:'}{' '}
                <strong
                  className={`font-semibold ${
                    availableBufferDkk < -0.005
                      ? 'text-[#B42840] dark:text-[#FB7185]'
                      : availableBufferDkk > 0.005
                      ? 'text-[#157A5B] dark:text-[#34D399]'
                      : 'text-[#0F172A] dark:text-[#F1F5F9]'
                  }`}
                >
                  {formatMoney(availableBufferDkk, currency, {
                    eurRate,
                    signed: availableBufferDkk < -0.005,
                  })}
                </strong>
              </span>
            </div>

            {currentCreditPreviewDkk > 0.005 && (
              <span className="text-[11px] text-[#475569] dark:text-[#94A3B8] tabular">
                {da ? 'Underskudsadvarsel under' : 'Deficit alert below'}{' '}
                <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatMoney(-currentCreditPreviewDkk, currency, {
                    eurRate,
                    decimals: 0,
                  })}
                </strong>
              </span>
            )}
          </div>
        </div>
      )}

      {showResultSummary && !showCreditLimit && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
          <span>
            {da ? 'Synkroniseres til Startsaldo (Primo):' : 'Synced to Starting balance:'}{' '}
            <strong
              className={`font-semibold tabular ${
                isNegative
                  ? 'text-[#B42840] dark:text-[#FB7185]'
                  : isPositive
                  ? 'text-[#157A5B] dark:text-[#34D399]'
                  : 'text-[#334155] dark:text-[#CBD5E1]'
              }`}
            >
              {formatMoney(currentPreviewDkk, currency, {
                eurRate,
                signed: isPositive || isNegative,
              })}
            </strong>
          </span>
          <span
            className={`text-[11px] font-medium ${
              isNegative
                ? 'text-[#B42840] dark:text-[#FB7185]'
                : isPositive
                ? 'text-[#157A5B] dark:text-[#34D399]'
                : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            {isNegative
              ? da
                ? 'Starter i minus (overtræk)'
                : 'Starts in deficit'
              : isPositive
              ? da
                ? 'Starter med startbuffer'
                : 'Starts with cushion'
              : da
              ? 'Starter fra nul'
              : 'Starts from zero'}
          </span>
        </div>
      )}
    </div>
  );
};
