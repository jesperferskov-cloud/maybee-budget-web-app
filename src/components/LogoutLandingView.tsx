import React from 'react';
import { ArrowRight, ExternalLink, Lock, ShieldCheck } from 'lucide-react';
import { CurrencyCode, LanguageCode } from '../types/budget';
import { t } from '../utils/i18n';
import { LocaleGlobeDropdown } from './LocaleGlobeDropdown';

interface LogoutLandingViewProps {
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  buildLabel?: string;
  buildTimestamp?: string;
  appPasscodeEnabled?: boolean;
  landingPageUrl?: string;
  onReopenApp: () => void;
  onChangeLocaleCurrency: (lang: LanguageCode, currency: CurrencyCode) => void;
}

function getSafeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const LogoutLandingView: React.FC<LogoutLandingViewProps> = ({
  language,
  currency,
  eurRate,
  buildLabel,
  buildTimestamp,
  appPasscodeEnabled = false,
  landingPageUrl,
  onReopenApp,
  onChangeLocaleCurrency,
}) => {
  const da = language === 'da';
  const safeLandingUrl = getSafeExternalUrl(landingPageUrl);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Quiet Viewport Corner Globe Locale & Currency Switch */}
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-4 flex items-center justify-end">
        <LocaleGlobeDropdown
          language={language}
          currency={currency}
          onSelectLocaleCurrency={onChangeLocaleCurrency}
          size="sm"
          align="right"
        />
      </div>

      {/* Centered Calm Logout Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[440px]">
          <div className="bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg overflow-hidden">
            {/* Card Header: Brand Mark + Subtle Check/Lock Icon */}
            <div className="px-6 py-5 border-b border-[#E2E8F0]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <rect
                      x="1.5"
                      y="1.5"
                      width="17"
                      height="17"
                      rx="4"
                      stroke="#0F172A"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="6"
                      y1="7"
                      x2="14"
                      y2="7"
                      stroke="#6B5E4F"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="6"
                      y1="10.5"
                      x2="11.5"
                      y2="10.5"
                      stroke="#0F172A"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="6"
                      y1="14"
                      x2="14"
                      y2="14"
                      stroke="#3A4C86"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <span className="text-[15px] tracking-[-0.02em] whitespace-nowrap">
                    <span className="font-semibold text-[#0F172A]">maybee</span>{' '}
                    <span className="font-medium text-[#475569]">budget</span>
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="w-8 h-8 rounded-md bg-[#F4FBF8] border border-[#B8D8CC] inline-flex items-center justify-center text-[#157A5B] shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Card Body */}
            <div className="p-6 space-y-5">
              <div className="space-y-2">
                <h1 className="text-[17px] font-semibold text-[#0F172A] tracking-[-0.015em]">
                  {da ? 'Du er nu logget ud' : 'You are now logged out'}
                </h1>
                <p className="text-[13px] text-[#475569] leading-relaxed">
                  {da
                    ? 'Dine budgetter er gemt lokalt i denne browser, og eventuelle beskyttede budgetter er låst igen. Sidder du på en delt enhed, anbefales det at lukke fanen.'
                    : 'Your budgets are saved locally in this browser, and any protected budgets have been locked again. If you are on a shared device, we recommend closing this tab.'}
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={onReopenApp}
                  className="w-full h-10 px-4 rounded-md bg-[#0F172A] text-[#FFFFFF] text-[13px] font-medium hover:bg-[#1E293B] transition-colors inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A4C86] focus-visible:ring-offset-2"
                >
                  <span>
                    {da ? 'Åbn maybee budget igen' : 'Open maybee budget again'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>

                {safeLandingUrl && (
                  <div className="text-center pt-1">
                    <a
                      href={safeLandingUrl}
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#64748B] hover:text-[#0F172A] underline-offset-2 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A4C86] rounded px-1.5 py-0.5"
                    >
                      <span>{da ? 'Tilbage til forsiden' : 'Back to home'}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Quiet Local Security Strip */}
            <div className="px-6 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-start gap-2 text-[11.5px] text-[#64748B]">
              <Lock className="w-3.5 h-3.5 text-[#475569] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {appPasscodeEnabled
                  ? da
                    ? 'App-lås er aktiv — næste åbning kræver din lokale adgangskode.'
                    : 'App lock is active — reopening requires your local passcode.'
                  : da
                  ? '100% lokal lagring i din browser. Ingen budgetdata forlader denne enhed.'
                  : '100% local storage in your browser. No budget data leaves this device.'}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Exact Same Calm Footer Disclaimer */}
      <footer className="no-print mt-auto border-t border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-x-6 gap-y-1.5 text-[11px] leading-relaxed text-[#64748B]">
          <p className="m-0">{t(language, 'footerDisclaimer')}</p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums shrink-0 lg:justify-end">
            <span>
              {t(language, 'footerRate')}: 1 EUR = {eurRate.toFixed(2)} DKK ·{' '}
              {t(language, 'footerAutoSaved')}
            </span>
            {buildLabel && (
              <>
                <span aria-hidden="true" className="text-[#CBD5E1]">
                  ·
                </span>
                <span
                  title={buildTimestamp ? `Build: ${buildTimestamp}` : buildLabel}
                  data-build-version={buildLabel}
                  className="text-[#94A3B8] select-all"
                >
                  {buildLabel}
                </span>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
