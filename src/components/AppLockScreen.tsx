import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { CurrencyCode, LanguageCode } from '../types/budget';
import {
  AppSecurityConfig,
  decryptTotpSecret,
  redeemRecoveryCode,
  saveAppSecurityConfig,
  verifyAppPasscode,
  verifyTotpCode,
} from '../utils/appSecurity';
import { LocaleGlobeDropdown } from './LocaleGlobeDropdown';

interface AppLockScreenProps {
  securityConfig: AppSecurityConfig;
  language: LanguageCode;
  currency: CurrencyCode;
  lockReason?: 'startup' | 'manual' | 'inactivity' | 'tab_hidden';
  onChangeLocaleCurrency: (lang: LanguageCode, currency: CurrencyCode) => void;
  onUnlockSuccess: (updatedConfig: AppSecurityConfig, toastNote?: string) => void;
  onEmergencyResetLocalData: () => void;
}

const MAX_ATTEMPTS_BEFORE_COOLDOWN = 5;
const EMPTY_TOTP_DIGITS = ['', '', '', '', '', ''];

function formatRecoveryInput(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (clean.length <= 4) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4)}`;
}

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  securityConfig,
  language,
  currency,
  lockReason = 'startup',
  onChangeLocaleCurrency,
  onUnlockSuccess,
  onEmergencyResetLocalData,
}) => {
  const da = language === 'da';
  const [step, setStep] = useState<'passcode' | 'totp'>('passcode');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [decryptedTotpSecret, setDecryptedTotpSecret] = useState<string | null>(null);
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [totpDigits, setTotpDigits] = useState<string[]>(EMPTY_TOTP_DIGITS);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownLeftSec, setCooldownLeftSec] = useState(0);

  // Forgotten passcode local reset disclosure
  const [showResetPanel, setShowResetPanel] = useState(false);
  const [confirmResetText, setConfirmResetText] = useState('');

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const passcodeInputRef = useRef<HTMLInputElement | null>(null);
  const recoveryInputRef = useRef<HTMLInputElement | null>(null);

  // Clear sensitive transient state on unmount
  useEffect(() => {
    return () => {
      setPasscode('');
      setDecryptedTotpSecret(null);
      setTotpDigits(EMPTY_TOTP_DIGITS);
      setRecoveryInput('');
    };
  }, []);

  // Auto-focus first input cleanly on step or mode transition
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (step === 'passcode') {
        passcodeInputRef.current?.focus();
      } else if (useRecoveryMode) {
        recoveryInputRef.current?.focus();
      } else {
        otpInputRefs.current[0]?.focus();
      }
    }, 30);
    return () => window.clearTimeout(id);
  }, [step, useRecoveryMode]);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownLeftSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownLeftSec(rem);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const registerFailure = (message: string) => {
    const nextAttempts = failedAttempts + 1;
    setFailedAttempts(nextAttempts);
    if (nextAttempts >= MAX_ATTEMPTS_BEFORE_COOLDOWN) {
      const penaltySec = nextAttempts >= 8 ? 30 : 15;
      setCooldownUntil(Date.now() + penaltySec * 1000);
      setError(
        da
          ? `${message} For mange forsøg — vent ${penaltySec} sekunder.`
          : `${message} Too many attempts — please wait ${penaltySec} seconds.`
      );
    } else {
      setError(message);
    }
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownLeftSec > 0 || submitting) return;
    setError('');

    if (!passcode) {
      setError(
        da
          ? 'Indtast din app-adgangskode for at fortsætte.'
          : 'Enter your app passcode to continue.'
      );
      return;
    }

    try {
      setSubmitting(true);
      const ok = await verifyAppPasscode(securityConfig, passcode, language);
      if (!ok) {
        registerFailure(
          da
            ? 'Forkert app-adgangskode. Prøv igen.'
            : 'Incorrect app passcode. Please try again.'
        );
        return;
      }

      if (securityConfig.totpEnabled && securityConfig.encryptedTotpSecret) {
        const plainSecret = await decryptTotpSecret(
          securityConfig.encryptedTotpSecret,
          passcode,
          language
        );
        setDecryptedTotpSecret(plainSecret);
        setPasscode('');
        setTotpDigits(EMPTY_TOTP_DIGITS);
        setRecoveryInput('');
        setUseRecoveryMode(false);
        setFailedAttempts(0);
        setStep('totp');
        return;
      }

      setPasscode('');
      onUnlockSuccess(securityConfig);
    } catch {
      registerFailure(
        da
          ? 'Kunne ikke bekræfte adgangskoden. Prøv igen.'
          : 'Could not verify your passcode. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const verifyTotpSubmission = async (digitsStr: string) => {
    if (cooldownLeftSec > 0 || submitting) return;
    setError('');

    if (!decryptedTotpSecret) {
      setStep('passcode');
      return;
    }

    if (!/^\d{6}$/.test(digitsStr)) {
      setError(
        da
          ? 'Indtast alle 6 cifre fra din authenticator-app.'
          : 'Enter all 6 digits from your authenticator app.'
      );
      return;
    }

    try {
      setSubmitting(true);
      const check = await verifyTotpCode(decryptedTotpSecret, digitsStr, {
        lastAcceptedStep: securityConfig.lastAcceptedTotpStep,
        language,
      });

      if (!check.valid) {
        if (check.replayed) {
          setError(
            da
              ? 'Denne 6-cifrede kode er allerede brugt. Vent på næste kode i din authenticator-app.'
              : 'This 6-digit code was already used. Wait for the next code in your authenticator app.'
          );
        } else {
          registerFailure(
            da
              ? 'Ugyldig 6-cifret kode. Tjek uret på din enhed og prøv igen.'
              : 'Invalid 6-digit code. Check your device clock and try again.'
          );
        }
        setTotpDigits(EMPTY_TOTP_DIGITS);
        window.setTimeout(() => otpInputRefs.current[0]?.focus(), 20);
        return;
      }

      const nextConfig: AppSecurityConfig = {
        ...securityConfig,
        lastAcceptedTotpStep:
          check.matchedStep ?? securityConfig.lastAcceptedTotpStep,
      };
      saveAppSecurityConfig(nextConfig);
      setDecryptedTotpSecret(null);
      setTotpDigits(EMPTY_TOTP_DIGITS);
      onUnlockSuccess(nextConfig);
    } catch {
      registerFailure(
        da
          ? 'Kunne ikke bekræfte den 6-cifrede kode. Prøv igen.'
          : 'Could not verify the 6-digit code. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSecondFactorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownLeftSec > 0 || submitting) return;
    setError('');

    if (!useRecoveryMode) {
      await verifyTotpSubmission(totpDigits.join(''));
      return;
    }

    const normalized = recoveryInput.replace(/[^A-Z0-9]/gi, '');
    if (normalized.length < 8) {
      setError(
        da
          ? 'Indtast en gyldig engangs-gendannelseskode (XXXX-XXXX).'
          : 'Enter a valid one-time recovery code (XXXX-XXXX).'
      );
      return;
    }

    try {
      setSubmitting(true);
      const res = await redeemRecoveryCode(
        securityConfig,
        recoveryInput,
        language
      );
      if (!res.valid) {
        registerFailure(
          da
            ? 'Ugyldig eller allerede brugt gendannelseskode.'
            : 'Invalid or already used recovery code.'
        );
        return;
      }
      setDecryptedTotpSecret(null);
      setRecoveryInput('');
      setTotpDigits(EMPTY_TOTP_DIGITS);
      const note = da
        ? `Låst op med engangs-gendannelseskode (${res.remainingCount} ubrugte tilbage).`
        : `Unlocked with one-time recovery code (${res.remainingCount} unused remaining).`;
      onUnlockSuccess(res.updatedConfig, note);
    } catch {
      registerFailure(
        da
          ? 'Kunne ikke bekræfte gendannelseskoden. Prøv igen.'
          : 'Could not verify the recovery code. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawValue: string) => {
    if (cooldownLeftSec > 0 || submitting) return;
    const digitsOnly = rawValue.replace(/\D/g, '');
    setError('');

    // Handle multi-character input (e.g. OS OTP autofill or paste via onChange)
    if (digitsOnly.length > 1) {
      const next = [...totpDigits];
      for (let i = 0; i < 6; i++) {
        const ch = digitsOnly[i];
        if (ch !== undefined) {
          next[i] = ch;
        }
      }
      setTotpDigits(next);
      const nextFocus = Math.min(digitsOnly.length, 5);
      otpInputRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...totpDigits];
    next[index] = digitsOnly;
    setTotpDigits(next);

    if (digitsOnly && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace') {
      if (totpDigits[index]) {
        const next = [...totpDigits];
        next[index] = '';
        setTotpDigits(next);
      } else if (index > 0) {
        const next = [...totpDigits];
        next[index - 1] = '';
        setTotpDigits(next);
        otpInputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (cooldownLeftSec > 0 || submitting) return;
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    setError('');
    const next = EMPTY_TOTP_DIGITS.map((_, i) => pasted[i] ?? '');
    setTotpDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const reasonBadgeText =
    lockReason === 'inactivity'
      ? da
        ? 'Låst automatisk efter inaktivitet'
        : 'Automatically locked after inactivity'
      : lockReason === 'tab_hidden'
      ? da
        ? 'Låst automatisk da fanen blev skjult'
        : 'Automatically locked when the tab was hidden'
      : lockReason === 'manual'
      ? da
        ? 'Appen er låst'
        : 'App locked'
      : null;

  const resetKeyword = da ? 'NULSTIL' : 'RESET';
  const remainingRecoveryCount = securityConfig.recoveryCodeHashes?.length ?? 0;
  const totpJoined = totpDigits.join('');

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] flex flex-col">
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

      {/* Centered Focused Lock Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[424px] space-y-4">
          <div className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
            {/* Card Header with Brand Mark & Discreet Lock Icon */}
            <div className="px-6 py-5 border-b border-[#E2E8F0] dark:border-[#1E293B] space-y-3.5">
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
                      className="stroke-[#172A3A] dark:stroke-[#F1F5F9]"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="6"
                      y1="6.5"
                      x2="14"
                      y2="6.5"
                      className="stroke-[#6B5E4F] dark:stroke-[#D6C7B5]"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="6"
                      y1="10"
                      x2="11.5"
                      y2="10"
                      className="stroke-[#1A6B62] dark:stroke-[#34D399]"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="6"
                      y1="13.5"
                      x2="14"
                      y2="13.5"
                      className="stroke-[#3A4C86] dark:stroke-[#93A8E8]"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <span className="text-[15px] tracking-[-0.02em] whitespace-nowrap">
                    <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">maybee</span>{' '}
                    <span className="font-medium text-[#526273] dark:text-[#94A3B8]">budget</span>
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="w-8 h-8 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] inline-flex items-center justify-center text-[#475569] dark:text-[#94A3B8] shrink-0"
                >
                  {step === 'passcode' ? (
                    <Lock className="w-4 h-4" />
                  ) : useRecoveryMode ? (
                    <KeyRound className="w-4 h-4" />
                  ) : (
                    <Smartphone className="w-4 h-4" />
                  )}
                </div>
              </div>

              <div>
                <h1 className="text-[16px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em]">
                  {step === 'passcode'
                    ? da
                      ? 'Lås maybee budget op'
                      : 'Unlock maybee budget'
                    : useRecoveryMode
                    ? da
                      ? 'Brug engangs-gendannelseskode'
                      : 'Use one-time recovery code'
                    : da
                    ? 'Indtast 6-cifret kode fra din authenticator-app'
                    : 'Enter 6-digit code from your authenticator app'}
                </h1>
                <p className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed">
                  {step === 'passcode'
                    ? da
                      ? 'Indtast din app-adgangskode for at fortsætte.'
                      : 'Enter your app passcode to continue.'
                    : useRecoveryMode
                    ? da
                      ? `Indtast en af dine gemte engangs-gendannelseskoder (${remainingRecoveryCount} ubrugte tilbage).`
                      : `Enter one of your saved one-time recovery codes (${remainingRecoveryCount} unused remaining).`
                    : da
                    ? 'Åbn din authenticator-app (fx Google Authenticator, 1Password eller Apple Passwords) og indtast den aktuelle kode.'
                    : 'Open your authenticator app (e.g. Google Authenticator, 1Password, or Apple Passwords) and enter the current code.'}
                </p>

                {step === 'passcode' && reasonBadgeText && (
                  <p className="text-[11.5px] text-[#475569] dark:text-[#94A3B8] mt-2 pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                    {reasonBadgeText}
                  </p>
                )}
              </div>
            </div>

            {/* Step 1: Local App Passcode */}
            {step === 'passcode' ? (
              <form onSubmit={handlePasscodeSubmit} className="p-6 space-y-4">
                <div>
                  <label
                    htmlFor="app-lock-passcode"
                    className="block text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5"
                  >
                    {da ? 'App-adgangskode' : 'App passcode'}
                  </label>
                  <div className="relative">
                    <input
                      ref={passcodeInputRef}
                      id="app-lock-passcode"
                      type={showPasscode ? 'text' : 'password'}
                      value={passcode}
                      onChange={(e) => {
                        setPasscode(e.target.value);
                        if (error) setError('');
                      }}
                      autoComplete="current-password"
                      disabled={submitting || cooldownLeftSec > 0}
                      placeholder={da ? 'Indtast app-adgangskode' : 'Enter app passcode'}
                      className="w-full h-10 pl-3 pr-10 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[14px] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#172A3A] dark:focus:border-[#93A8E8] disabled:bg-[#F8FAFC] dark:disabled:bg-[#0F172A] disabled:text-[#94A3B8] dark:disabled:text-[#475569]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((v) => !v)}
                      aria-label={
                        showPasscode
                          ? da
                            ? 'Skjul adgangskode'
                            : 'Hide passcode'
                          : da
                          ? 'Vis adgangskode'
                          : 'Show passcode'
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                    >
                      {showPasscode ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {securityConfig.totpEnabled && (
                  <div className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5 tabular">
                    <Smartphone className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                    <span>
                      {da
                        ? 'Trin 1 af 2 · Herefter bekræftes med din authenticator-app.'
                        : 'Step 1 of 2 · Followed by verification with your authenticator app.'}
                    </span>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-md bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] text-[12px] text-[#B42840] dark:text-[#FB7185] flex items-start gap-2"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="tabular">{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || cooldownLeftSec > 0}
                  className="w-full h-10 px-4 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] text-[13px] font-medium hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] disabled:opacity-50 transition-colors tabular"
                >
                  {cooldownLeftSec > 0
                    ? da
                      ? `Vent ${cooldownLeftSec} sek.`
                      : `Wait ${cooldownLeftSec}s`
                    : submitting
                    ? da
                      ? 'Bekræfter...'
                      : 'Verifying...'
                    : da
                    ? 'Lås op'
                    : 'Unlock'}
                </button>
              </form>
            ) : (
              /* Step 2: 6-Digit Segmented TOTP or One-Time Recovery Code */
              <form onSubmit={handleSecondFactorSubmit} className="p-6 space-y-4">
                {!useRecoveryMode ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {da ? '6-cifret engangskode' : '6-digit verification code'}
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                        {da ? 'Trin 2 af 2' : 'Step 2 of 2'}
                      </span>
                    </div>

                    <div
                      role="group"
                      aria-label={
                        da
                          ? '6-cifret kode fra authenticator-app'
                          : '6-digit code from authenticator app'
                      }
                      className="flex items-center justify-between gap-1.5"
                    >
                      {totpDigits.map((digit, index) => (
                        <React.Fragment key={index}>
                          {index === 3 && (
                            <span
                              aria-hidden="true"
                              className="text-[#CBD5E1] dark:text-[#334155] font-mono text-[16px] select-none px-0.5"
                            >
                              –
                            </span>
                          )}
                          <input
                            ref={(el) => {
                              otpInputRefs.current[index] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={index === 0 ? 6 : 1}
                            value={digit}
                            onChange={(e) =>
                              handleOtpDigitChange(index, e.target.value)
                            }
                            onKeyDown={(e) => handleOtpKeyDown(index, e)}
                            onPaste={handleOtpPaste}
                            autoComplete={index === 0 ? 'one-time-code' : 'off'}
                            aria-label={
                              da
                                ? `Ciffer ${index + 1} af 6`
                                : `Digit ${index + 1} of 6`
                            }
                            disabled={submitting || cooldownLeftSec > 0}
                            className="w-11 h-12 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] font-mono text-[20px] font-semibold tabular text-center text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#172A3A] dark:focus:border-[#93A8E8] disabled:bg-[#F8FAFC] dark:disabled:bg-[#0F172A] disabled:text-[#94A3B8] dark:disabled:text-[#475569]"
                          />
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="app-lock-recovery"
                      className="block text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1.5"
                    >
                      {da
                        ? 'Engangs-gendannelseskode (XXXX-XXXX)'
                        : 'One-time recovery code (XXXX-XXXX)'}
                    </label>
                    <input
                      ref={recoveryInputRef}
                      id="app-lock-recovery"
                      type="text"
                      value={recoveryInput}
                      onChange={(e) => {
                        setRecoveryInput(formatRecoveryInput(e.target.value));
                        if (error) setError('');
                      }}
                      autoComplete="off"
                      spellCheck={false}
                      disabled={submitting || cooldownLeftSec > 0}
                      placeholder="ABCD-EFGH"
                      className="w-full h-11 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[16px] font-mono tabular tracking-[0.14em] text-center text-[#0F172A] dark:text-[#F1F5F9] uppercase focus:outline-none focus:border-[#172A3A] dark:focus:border-[#93A8E8] disabled:bg-[#F8FAFC] dark:disabled:bg-[#0F172A]"
                      required
                    />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-md bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] text-[12px] text-[#B42840] dark:text-[#FB7185] flex items-start gap-2"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="tabular">{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    cooldownLeftSec > 0 ||
                    (!useRecoveryMode && totpJoined.length !== 6)
                  }
                  className="w-full h-10 px-4 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] text-[13px] font-medium hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] disabled:opacity-50 transition-colors tabular"
                >
                  {cooldownLeftSec > 0
                    ? da
                      ? `Vent ${cooldownLeftSec} sek.`
                      : `Wait ${cooldownLeftSec}s`
                    : submitting
                    ? da
                      ? 'Bekræfter...'
                      : 'Verifying...'
                    : da
                    ? 'Bekræft'
                    : 'Verify'}
                </button>

                <div className="pt-2.5 border-t border-[#F1F5F9] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setDecryptedTotpSecret(null);
                      setTotpDigits(EMPTY_TOTP_DIGITS);
                      setRecoveryInput('');
                      setUseRecoveryMode(false);
                      setError('');
                      setStep('passcode');
                    }}
                    className="inline-flex items-center gap-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{da ? 'Tilbage' : 'Back'}</span>
                  </button>

                  {remainingRecoveryCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setUseRecoveryMode((v) => !v);
                        setError('');
                      }}
                      className="inline-flex items-center gap-1 font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                      <span>
                        {useRecoveryMode
                          ? da
                            ? 'Brug authenticator-app'
                            : 'Use authenticator app'
                          : da
                          ? 'Brug engangs-gendannelseskode'
                          : 'Use one-time recovery code'}
                      </span>
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* Calm Local-Only Privacy Footer */}
            <div className="px-6 py-3 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex items-start gap-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0 mt-0.5" />
              <span>
                {da
                  ? '100% lokal verificering i din browser. Ingen adgangskoder eller budgetdata sendes til nogen server.'
                  : '100% local verification in your browser. No passcodes or budget data ever leave this device.'}
              </span>
            </div>
          </div>

          {/* Quiet Forgotten Passcode Escape Hatch */}
          <div className="text-center">
            {!showResetPanel ? (
              <button
                type="button"
                onClick={() => setShowResetPanel(true)}
                className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline"
              >
                {da ? 'Glemt lokal adgangskode?' : 'Forgot local passcode?'}
              </button>
            ) : (
              <div className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-left space-y-3">
                <div className="flex items-start gap-2 text-[12px] text-[#334155] dark:text-[#CBD5E1]">
                  <AlertTriangle className="w-4 h-4 text-[#A65F14] dark:text-[#FBBF24] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {da
                      ? 'Da alle data gemmes udelukkende lokalt i denne browser, kan en glemt adgangskode ikke nulstilles via e-mail. Du kan kun fjerne låsen ved at slette alle lokale budgetter og sikkerhedsindstillinger på denne enhed.'
                      : 'Because all data is stored strictly locally in this browser, a forgotten passcode cannot be recovered by email. You can only remove the lock by wiping all local budgets and security settings on this device.'}
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="emergency-reset-confirm"
                    className="block text-[11.5px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da
                      ? `Skriv "${resetKeyword}" for at bekræfte fuld lokal nulstilling`
                      : `Type "${resetKeyword}" to confirm full local reset`}
                  </label>
                  <input
                    id="emergency-reset-confirm"
                    type="text"
                    value={confirmResetText}
                    onChange={(e) => setConfirmResetText(e.target.value)}
                    placeholder={resetKeyword}
                    className="w-full h-8 px-2.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] text-[12px] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowResetPanel(false);
                      setConfirmResetText('');
                    }}
                    className="h-8 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                  >
                    {da ? 'Annullér' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={confirmResetText.trim().toUpperCase() !== resetKeyword}
                    onClick={onEmergencyResetLocalData}
                    className="h-8 px-3 rounded-md bg-[#B42840] text-[#FFFFFF] text-[11.5px] font-medium hover:bg-[#991B32] disabled:opacity-40 transition-colors"
                  >
                    {da ? 'Nulstil lokal data' : 'Wipe local data'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
