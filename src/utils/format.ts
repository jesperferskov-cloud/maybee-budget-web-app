import { CurrencyCode, LanguageCode } from '../types/budget';

export const DEFAULT_EUR_RATE = 7.46;

export function convertFromDkk(
  amountDkk: number,
  currency: CurrencyCode,
  eurRate = DEFAULT_EUR_RATE
): number {
  if (currency === 'EUR') {
    return amountDkk / eurRate;
  }
  return amountDkk;
}

export function convertToDkk(
  amountInCurrency: number,
  currency: CurrencyCode,
  eurRate = DEFAULT_EUR_RATE
): number {
  if (currency === 'EUR') {
    return amountInCurrency * eurRate;
  }
  return amountInCurrency;
}

/**
 * Formats currency following Danish/European conventions:
 * - DKK: `2.000,00 kr.`
 * - EUR: `€2,000.00`
 */
export function formatMoney(
  amountDkk: number,
  currency: CurrencyCode,
  options?: {
    eurRate?: number;
    compact?: boolean;
    signed?: boolean;
    decimals?: number;
  }
): string {
  const rate = options?.eurRate ?? DEFAULT_EUR_RATE;
  const converted = convertFromDkk(amountDkk, currency, rate);
  const absVal = Math.abs(converted);
  const sign = converted < 0 ? '−' : options?.signed && converted > 0 ? '+' : '';

  if (options?.compact && absVal >= 1_000_000) {
    const locale = currency === 'DKK' ? 'da-DK' : 'en-US';
    const formatted = (absVal / 1_000_000).toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return currency === 'DKK' ? `${sign}${formatted} mio. kr.` : `${sign}€${formatted}M`;
  }

  if (options?.compact && absVal >= 100_000) {
    const locale = currency === 'DKK' ? 'da-DK' : 'en-US';
    const formatted = (absVal / 1_000).toLocaleString(locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    return currency === 'DKK' ? `${sign}${formatted} t.kr.` : `${sign}€${formatted}k`;
  }

  const decimals = options?.decimals ?? 2;

  if (currency === 'DKK') {
    const formatted = absVal.toLocaleString('da-DK', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return `${sign}${formatted} kr.`;
  }

  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}€${formatted}`;
}

export function formatPercent(value: number, decimals = 1, lang: LanguageCode = 'da'): string {
  const locale = lang === 'da' ? 'da-DK' : 'en-US';
  return `${value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatShortDate(isoDate: string, lang: LanguageCode = 'da'): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthsDa = [
    'jan',
    'feb',
    'mar',
    'apr',
    'maj',
    'jun',
    'jul',
    'aug',
    'sep',
    'okt',
    'nov',
    'dec',
  ];
  const monthsEn = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  const day = parseInt(parts[2], 10);
  return lang === 'da' ? `${day}. ${monthsDa[monthIdx]}` : `${day} ${monthsEn[monthIdx]}`;
}

export function formatTimeHHMM(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
