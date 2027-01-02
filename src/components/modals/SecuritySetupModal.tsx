import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { LanguageCode } from '../../types/budget';
import {
  activateTotpWithPasscode,
  AppSecurityConfig,
  buildTotpOtpAuthUri,
  changeAppPasscode,
  disableAppPasscode,
  disableTotp,
  enableAppPasscode,
  formatTotpSecretForDisplay,
  generateTotpSecret,
  RecoveryCodeStatusEntry,
  regenerateRecoveryCodes,
  revealRecoveryCodesWithAuth,
  triggerRecoveryCodesDownload,
  verifyAppPasscode,
} from '../../utils/appSecurity';

export type SecurityModalAction =
  | 'enable-passcode'
  | 'change-passcode'
  | 'disable-passcode'
  | 'setup-totp'
  | 'view-recovery'
  | 'regenerate-recovery'
  | 'disable-totp';

interface SecuritySetupModalProps {
  isOpen: boolean;
  action: SecurityModalAction | null;
  securityConfig: AppSecurityConfig;
  language: LanguageCode;
  onClose: () => void;
  onUpdated: (nextConfig: AppSecurityConfig, toastMessage: string) => void;
}

export const SecuritySetupModal: React.FC<SecuritySetupModalProps> = ({
  isOpen,
  action,
  securityConfig,
  language,
  onClose,
  onUpdated,
}) => {
  const da = language === 'da';

  const [activeAction, setActiveAction] = useState<SecurityModalAction | null>(action);

  // Passcode form fields
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');

  // TOTP enrollment / step-up verification state
  const [totpStage, setTotpStage] = useState<
    'confirm-passcode' | 'scan-verify' | 'recovery-codes'
  >('confirm-passcode');
  const [accountLabel, setAccountLabel] = useState(da ? 'Lokal enhed' : 'Local device');
  const [pendingSecret, setPendingSecret] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Newly generated recovery codes (requires mandatory confirmation before closing)
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [pendingFinalConfig, setPendingFinalConfig] =
    useState<AppSecurityConfig | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [savedCodesConfirmed, setSavedCodesConfirmed] = useState(false);

  // Viewed existing recovery codes (decrypted in-memory only until modal closes)
  const [viewedRecoveryState, setViewedRecoveryState] = useState<{
    entries: RecoveryCodeStatusEntry[];
    unusedCodes: string[];
    hasEncryptedBackup: boolean;
  } | null>(null);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetModalFields = (nextAct: SecurityModalAction | null) => {
    setActiveAction(nextAct);
    setCurrentPasscode('');
    setNewPasscode('');
    setConfirmPasscode('');
    setTotpStage('confirm-passcode');
    setAccountLabel(
      securityConfig.totpAccountLabel || (da ? 'Lokal enhed' : 'Local device')
    );
    setPendingSecret('');
    setQrDataUrl('');
    setTotpCode('');
    setCopiedSecret(false);
    setGeneratedCodes([]);
    setPendingFinalConfig(null);
    setCopiedCodes(false);
    setSavedCodesConfirmed(false);
    setViewedRecoveryState(null);
    setError('');
    setSubmitting(false);
  };

  useEffect(() => {
    if (!isOpen || !action) return;
    resetModalFields(action);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, action, da, securityConfig.totpAccountLabel]);

  // Generate local QR code data URL strictly in-browser when pendingSecret or accountLabel updates
  useEffect(() => {
    if (!pendingSecret) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    const uri = buildTotpOtpAuthUri(
      pendingSecret,
      accountLabel.trim() || (da ? 'Lokal enhed' : 'Local device'),
      'maybee budget'
    );
    QRCode.toDataURL(uri, {
      width: 200,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [pendingSecret, accountLabel, da]);

  const handleSafeClose = () => {
    // Wipe sensitive decrypted strings from component state before closing
    setCurrentPasscode('');
    setNewPasscode('');
    setConfirmPasscode('');
    setPendingSecret('');
    setQrDataUrl('');
    setTotpCode('');
    setViewedRecoveryState(null);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Block accidental Escape dismissal while newly generated recovery codes require confirmation
      if (e.key === 'Escape' && generatedCodes.length === 0) {
        handleSafeClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, generatedCodes.length]);

  if (!isOpen || !activeAction) return null;

  const handleCopyText = async (text: string, which: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'secret') {
        setCopiedSecret(true);
        window.setTimeout(() => setCopiedSecret(false), 1800);
      } else {
        setCopiedCodes(true);
        window.setTimeout(() => setCopiedCodes(false), 1800);
      }
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handlePasscodeFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      setSubmitting(true);
      if (activeAction === 'enable-passcode') {
        if (newPasscode.length < 4) {
          setError(
            da
              ? 'App-adgangskoden skal være mindst 4 tegn.'
              : 'App passcode must be at least 4 characters.'
          );
          return;
        }
        if (newPasscode !== confirmPasscode) {
          setError(
            da ? 'Adgangskoderne stemmer ikke overens.' : 'Passcodes do not match.'
          );
          return;
        }
        const next = await enableAppPasscode(securityConfig, newPasscode, language);
        onUpdated(
          next,
          da
            ? 'App-adgangskode (lokal lås) er aktiveret.'
            : 'App passcode (local lock) has been enabled.'
        );
        handleSafeClose();
      } else if (activeAction === 'change-passcode') {
        if (newPasscode.length < 4) {
          setError(
            da
              ? 'Ny adgangskode skal være mindst 4 tegn.'
              : 'New passcode must be at least 4 characters.'
          );
          return;
        }
        if (newPasscode !== confirmPasscode) {
          setError(
            da
              ? 'De nye adgangskoder stemmer ikke overens.'
              : 'New passcodes do not match.'
          );
          return;
        }
        const next = await changeAppPasscode(
          securityConfig,
          currentPasscode,
          newPasscode,
          language
        );
        onUpdated(
          next,
          da ? 'App-adgangskoden er opdateret.' : 'App passcode has been updated.'
        );
        handleSafeClose();
      } else if (activeAction === 'disable-passcode') {
        const next = await disableAppPasscode(
          securityConfig,
          currentPasscode,
          language
        );
        onUpdated(
          next,
          da
            ? 'App-adgangskode (og eventuel 2FA) er deaktiveret.'
            : 'App passcode (and any 2FA) has been disabled.'
        );
        handleSafeClose();
      } else if (activeAction === 'disable-totp') {
        const next = await disableTotp(securityConfig, currentPasscode, language);
        onUpdated(
          next,
          da
            ? 'To-faktor-godkendelse (TOTP) er deaktiveret.'
            : 'Two-factor authentication (TOTP) has been disabled.'
        );
        handleSafeClose();
      } else if (activeAction === 'view-recovery') {
        const revealed = await revealRecoveryCodesWithAuth(
          securityConfig,
          currentPasscode,
          totpCode,
          language
        );
        setCurrentPasscode('');
        setTotpCode('');
        setViewedRecoveryState(revealed);
      } else if (activeAction === 'regenerate-recovery') {
        const { config, recoveryCodes } = await regenerateRecoveryCodes(
          securityConfig,
          currentPasscode,
          totpCode,
          language
        );
        setCurrentPasscode('');
        setTotpCode('');
        setGeneratedCodes(recoveryCodes);
        setPendingFinalConfig(config);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : da
          ? 'Handling fejlede.'
          : 'Action failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTotpConfirmPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setSubmitting(true);
      const ok = await verifyAppPasscode(securityConfig, currentPasscode, language);
      if (!ok) {
        setError(da ? 'Forkert app-adgangskode.' : 'Incorrect app passcode.');
        return;
      }
      const secret = generateTotpSecret();
      setPendingSecret(secret);
      setTotpStage('scan-verify');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : da
          ? 'Kunne ikke starte 2FA-opsætning.'
          : 'Could not start 2FA setup.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTotpVerifyAndActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      setSubmitting(true);
      const { config, recoveryCodes } = await activateTotpWithPasscode({
        currentConfig: securityConfig,
        passcode: currentPasscode,
        base32Secret: pendingSecret,
        verificationCode: totpCode,
        accountLabel,
        language,
      });
      setCurrentPasscode('');
      setPendingSecret('');
      setQrDataUrl('');
      setTotpCode('');
      setGeneratedCodes(recoveryCodes);
      setPendingFinalConfig(config);
      setTotpStage('recovery-codes');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : da
          ? 'Kunne ikke bekræfte 6-cifret kode.'
          : 'Could not verify 6-digit code.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteRecoveryReveal = () => {
    if (!pendingFinalConfig) {
      handleSafeClose();
      return;
    }
    onUpdated(
      pendingFinalConfig,
      activeAction === 'regenerate-recovery'
        ? da
          ? 'Nye engangs-gendannelseskoder er oprettet.'
          : 'New one-time recovery codes have been created.'
        : da
        ? 'To-faktor-godkendelse (Authenticator-app) er nu aktiv.'
        : 'Two-factor authentication (Authenticator app) is now active.'
    );
    handleSafeClose();
  };

  const titleByAction: Record<SecurityModalAction, string> = {
    'enable-passcode': da
      ? 'Aktivér app-adgangskode (lokal lås)'
      : 'Enable app passcode (local lock)',
    'change-passcode': da ? 'Skift app-adgangskode' : 'Change app passcode',
    'disable-passcode': da ? 'Deaktivér app-adgangskode' : 'Disable app passcode',
    'setup-totp': da
      ? 'Aktivér to-faktor-godkendelse (TOTP)'
      : 'Enable two-factor authentication (TOTP)',
    'view-recovery': da ? 'Vis gendannelseskoder' : 'View recovery codes',
    'regenerate-recovery': da
      ? 'Opret nye gendannelseskoder'
      : 'Generate new recovery codes',
    'disable-totp': da
      ? 'Deaktivér to-faktor-godkendelse'
      : 'Disable two-factor authentication',
  };

  const isNewlyGeneratedRevealVisible = generatedCodes.length > 0;
  const isExistingRecoveryViewVisible =
    activeAction === 'view-recovery' && viewedRecoveryState !== null;
  const requiresTotpStepUp =
    activeAction === 'view-recovery' || activeAction === 'regenerate-recovery';

  return (
    <div
      className="no-print fixed inset-0 z-[70] bg-[#0F172A]/45 dark:bg-black/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-setup-modal-title"
    >
      <div className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg w-full max-w-[490px] max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {activeAction === 'setup-totp' || activeAction === 'disable-totp' ? (
                <Smartphone className="w-4 h-4 text-[#172A3A] dark:text-[#F1F5F9] shrink-0" />
              ) : activeAction === 'view-recovery' ? (
                <Eye className="w-4 h-4 text-[#172A3A] dark:text-[#F1F5F9] shrink-0" />
              ) : activeAction === 'regenerate-recovery' ? (
                <KeyRound className="w-4 h-4 text-[#172A3A] dark:text-[#F1F5F9] shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-[#172A3A] dark:text-[#F1F5F9] shrink-0" />
              )}
              <h2
                id="security-setup-modal-title"
                className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
              >
                {titleByAction[activeAction]}
              </h2>
            </div>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {da
                ? '100% lokal beskyttelse med Web Crypto API — ingen ekstern konto.'
                : '100% local protection via Web Crypto API — no external account.'}
            </p>
          </div>
          {!isNewlyGeneratedRevealVisible && (
            <button
              type="button"
              onClick={handleSafeClose}
              aria-label={da ? 'Luk' : 'Close'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Quiet 3-step progress bar during 2FA setup */}
        {activeAction === 'setup-totp' && (
          <div
            aria-label={da ? 'Opsætningstrin' : 'Setup steps'}
            className="px-5 py-2.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-3 gap-2 text-[11px]"
          >
            {(
              [
                {
                  id: 'confirm-passcode',
                  num: '1',
                  label: da ? 'Adgangskode' : 'Passcode',
                },
                {
                  id: 'scan-verify',
                  num: '2',
                  label: da ? 'Authenticator' : 'Authenticator',
                },
                {
                  id: 'recovery-codes',
                  num: '3',
                  label: da ? 'Gendannelseskoder' : 'Recovery codes',
                },
              ] as const
            ).map((step, idx) => {
              const stageOrder =
                totpStage === 'confirm-passcode'
                  ? 0
                  : totpStage === 'scan-verify'
                  ? 1
                  : 2;
              const isCurrent = idx === stageOrder;
              const isDone = idx < stageOrder;
              return (
                <div
                  key={step.id}
                  className={`flex items-center gap-1.5 min-w-0 ${
                    isCurrent
                      ? 'text-[#0F172A] dark:text-[#F1F5F9] font-semibold'
                      : isDone
                      ? 'text-[#157A5B] dark:text-[#34D399] font-medium'
                      : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-sm inline-flex items-center justify-center text-[10px] tabular shrink-0 border ${
                      isCurrent
                        ? 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#172A3A] dark:border-[#94A3B8] text-[#FFFFFF]'
                        : isDone
                        ? 'bg-[#FFFFFF] dark:bg-[#111827] border-[#157A5B] dark:border-[#34D399] text-[#157A5B] dark:text-[#34D399]'
                        : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    {isDone ? <Check className="w-2.5 h-2.5" /> : step.num}
                  </span>
                  <span className="truncate">{step.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="overflow-y-auto p-5">
          {/* Newly Generated Recovery Codes Reveal (2FA Setup Step 3 & Regenerate Step 2) */}
          {isNewlyGeneratedRevealVisible ? (
            <div className="space-y-4">
              {activeAction === 'setup-totp' && (
                <div className="px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] text-[12px] text-[#0F172A] dark:text-[#F1F5F9] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#157A5B] dark:text-[#34D399] shrink-0" />
                  <span>
                    {da
                      ? 'Din 6-cifrede kode er bekræftet. Gem dine engangs-gendannelseskoder for at afslutte opsætningen.'
                      : 'Your 6-digit code is verified. Save your one-time recovery codes to complete setup.'}
                  </span>
                </div>
              )}

              <div className="p-3 rounded-md bg-[#FEF9EE] dark:bg-[#38230A]/55 border border-[#E5CFA8] dark:border-[#6B4214] text-[12px] text-[#78350F] dark:text-[#FBBF24] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#A65F14] dark:text-[#FBBF24] shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <div className="font-semibold">
                    {da
                      ? 'Gem dine engangs-gendannelseskoder sikkert nu'
                      : 'Save your one-time recovery codes safely now'}
                  </div>
                  <p>
                    {da
                      ? 'Alle data i maybee budget gemmes udelukkende lokalt i din browser. Hver kode kan kun bruges én gang og er din eneste fallback, hvis du mister adgangen til din authenticator-app.'
                      : 'All data in maybee budget is stored strictly locally in your browser. Each code can only be used once and is your sole fallback if you lose access to your authenticator app.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
                {generatedCodes.map((code, index) => (
                  <div
                    key={code}
                    className="px-2.5 py-1.5 rounded bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-2"
                  >
                    <span className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular select-none">
                      {String(index + 1).padStart(2, '0')}.
                    </span>
                    <span className="font-mono text-[13px] font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular tracking-[0.06em] select-all">
                      {code}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyText(generatedCodes.join('\n'), 'codes')}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 whitespace-nowrap"
                >
                  {copiedCodes ? (
                    <Check className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                  )}
                  <span>
                    {copiedCodes
                      ? da
                        ? 'Kopieret'
                        : 'Copied'
                      : da
                      ? 'Kopiér alle'
                      : 'Copy all'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerRecoveryCodesDownload(generatedCodes, language)
                  }
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                  <span>{da ? 'Download .txt' : 'Download .txt'}</span>
                </button>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] text-[12px] text-[#0F172A] dark:text-[#F1F5F9] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={savedCodesConfirmed}
                  onChange={(e) => setSavedCodesConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-[#CBD5E1] dark:border-[#334155] accent-[#172A3A] dark:accent-[#93A8E8]"
                />
                <span className="font-medium">
                  {da
                    ? 'Jeg har gemt mine gendannelseskoder sikkert'
                    : 'I have saved my recovery codes safely'}
                </span>
              </label>

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {da
                    ? 'Kan også vises eller fornyes senere under Indstillinger → Sikkerhed.'
                    : 'Can also be viewed or regenerated later in Settings → Security.'}
                </span>
                <button
                  type="button"
                  disabled={!savedCodesConfirmed}
                  onClick={handleCompleteRecoveryReveal}
                  className="h-9 px-4 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] text-[12.5px] font-medium hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                >
                  {activeAction === 'setup-totp'
                    ? da
                      ? 'Afslut opsætning'
                      : 'Complete setup'
                    : da
                    ? 'Færdig'
                    : 'Done'}
                </button>
              </div>
            </div>
          ) : isExistingRecoveryViewVisible && viewedRecoveryState ? (
            /* Viewed Existing Recovery Codes (from Indstillinger -> Sikkerhed) */
            <div className="space-y-4">
              <div className="p-3 rounded-md bg-[#FEF9EE] dark:bg-[#38230A]/55 border border-[#E5CFA8] dark:border-[#6B4214] text-[12px] text-[#78350F] dark:text-[#FBBF24] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#A65F14] dark:text-[#FBBF24] shrink-0 mt-0.5" />
                <div className="space-y-1 leading-relaxed">
                  <div className="font-semibold">
                    {da
                      ? 'Alle data gemmes udelukkende lokalt'
                      : 'All data is stored strictly locally'}
                  </div>
                  <p>
                    {da
                      ? 'Opbevar dine ubrugte engangs-gendannelseskoder et sikkert sted uden for denne browser (fx i din adgangskodeadministrator). Hver kode kan kun bruges én gang.'
                      : 'Keep your unused one-time recovery codes in a safe place outside this browser (e.g. your password manager). Each code can only be used once.'}
                  </p>
                </div>
              </div>

              {!viewedRecoveryState.hasEncryptedBackup ? (
                <div className="p-3.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5 text-[12px] text-[#334155] dark:text-[#CBD5E1]">
                  <p className="leading-relaxed">
                    {da
                      ? 'Dine eksisterende gendannelseskoder blev oprettet i en ældre version, hvor kun engangs-hashes blev gemt lokalt. Opret et nyt sæt på 8 krypterede koder for at kunne vise og gemme dem her.'
                      : 'Your existing recovery codes were created in an earlier version storing one-way hashes only. Generate a fresh set of 8 encrypted codes to view and save them here.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => resetModalFields('regenerate-recovery')}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] text-[12px] font-medium hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {da ? 'Opret 8 nye gendannelseskoder' : 'Generate 8 new recovery codes'}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      {da ? 'Dine engangs-gendannelseskoder' : 'Your one-time recovery codes'}
                    </span>
                    <span className="text-[#475569] dark:text-[#94A3B8] tabular">
                      {viewedRecoveryState.unusedCodes.length}{' '}
                      {da ? 'af' : 'of'} {viewedRecoveryState.entries.length}{' '}
                      {da ? 'ubrugte' : 'unused'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
                    {viewedRecoveryState.entries.map((entry, index) => (
                      <div
                        key={`${entry.code}-${index}`}
                        className={`px-2.5 py-1.5 rounded border flex items-center justify-between gap-2 ${
                          entry.used
                            ? 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-[#1E293B] text-[#94A3B8] dark:text-[#64748B]'
                            : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9]'
                        }`}
                      >
                        <span className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] tabular select-none">
                          {String(index + 1).padStart(2, '0')}.
                        </span>
                        <span
                          className={`font-mono text-[13px] font-medium tabular tracking-[0.06em] ${
                            entry.used ? 'line-through text-[#94A3B8] dark:text-[#64748B]' : 'select-all'
                          }`}
                        >
                          {entry.code}
                        </span>
                        {entry.used && (
                          <span className="text-[10px] text-[#94A3B8] dark:text-[#64748B] shrink-0">
                            {da ? 'Brugt' : 'Used'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={viewedRecoveryState.unusedCodes.length === 0}
                        onClick={() =>
                          handleCopyText(
                            viewedRecoveryState.unusedCodes.join('\n'),
                            'codes'
                          )
                        }
                        className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 disabled:opacity-45 whitespace-nowrap"
                      >
                        {copiedCodes ? (
                          <Check className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                        )}
                        <span>
                          {copiedCodes
                            ? da
                              ? 'Kopieret'
                              : 'Copied'
                            : da
                            ? 'Kopiér ubrugte'
                            : 'Copy unused'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={viewedRecoveryState.unusedCodes.length === 0}
                        onClick={() =>
                          triggerRecoveryCodesDownload(
                            viewedRecoveryState.unusedCodes,
                            language
                          )
                        }
                        className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 disabled:opacity-45 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                        <span>{da ? 'Download .txt' : 'Download .txt'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => resetModalFields('regenerate-recovery')}
                      className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#FFFFFF] dark:hover:bg-[#1E293B] whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8]" />
                      <span>{da ? 'Opret nye koder' : 'Regenerate codes'}</span>
                    </button>
                  </div>
                </>
              )}

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] flex justify-end">
                <button
                  type="button"
                  onClick={handleSafeClose}
                  className="h-9 px-4 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] text-[12.5px] font-medium hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] transition-colors"
                >
                  {da ? 'Luk og skjul koder' : 'Close and hide codes'}
                </button>
              </div>
            </div>
          ) : activeAction === 'setup-totp' && totpStage === 'confirm-passcode' ? (
            /* TOTP Stage 1: Confirm current passcode */
            <form onSubmit={handleTotpConfirmPasscode} className="space-y-4">
              <p className="text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                {da
                  ? 'Bekræft din nuværende app-adgangskode for at oprette en krypteret 2FA-nøgle til din egen authenticator-app (fx Google Authenticator, 1Password eller Apple Passwords).'
                  : 'Confirm your current app passcode to generate an encrypted 2FA key for your own authenticator app (e.g. Google Authenticator, 1Password, or Apple Passwords).'}
              </p>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="totp-account-label"
                    className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                  >
                    {da
                      ? 'Navn i authenticator-app (valgfrit)'
                      : 'Label in authenticator app (optional)'}
                  </label>
                  <input
                    id="totp-account-label"
                    type="text"
                    value={accountLabel}
                    onChange={(e) => setAccountLabel(e.target.value)}
                    placeholder={da ? 'fx Min MacBook' : 'e.g. My Laptop'}
                    className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="totp-confirm-pw"
                    className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                  >
                    {da ? 'Nuværende app-adgangskode' : 'Current app passcode'}
                  </label>
                  <input
                    id="totp-confirm-pw"
                    type="password"
                    value={currentPasscode}
                    onChange={(e) => setCurrentPasscode(e.target.value)}
                    autoFocus
                    autoComplete="current-password"
                    placeholder={da ? 'Indtast app-adgangskode' : 'Enter app passcode'}
                    className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] text-[#0F172A] dark:text-[#F1F5F9]"
                    required
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-md bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] text-[12px] text-[#B42840] dark:text-[#FB7185]"
                >
                  {error}
                </div>
              )}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleSafeClose}
                  className="h-8 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                >
                  {da ? 'Annullér' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-8 px-3.5 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] text-[12px] font-medium hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting
                    ? da
                      ? 'Verificerer...'
                      : 'Verifying...'
                    : da
                    ? 'Fortsæt til QR-kode'
                    : 'Continue to QR code'}
                </button>
              </div>
            </form>
          ) : activeAction === 'setup-totp' && totpStage === 'scan-verify' ? (
            /* TOTP Stage 2: Local QR code + manual key + 6-digit verification */
            <form onSubmit={handleTotpVerifyAndActivate} className="space-y-4">
              <div className="space-y-3">
                <p className="text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {da
                    ? '1. Scan QR-koden nedenfor i din authenticator-app (Google Authenticator, 1Password, Apple Passwords m.fl.) — eller indtast opsætningsnøglen manuelt.'
                    : '1. Scan the QR code below in your authenticator app (Google Authenticator, 1Password, Apple Passwords, etc.) — or enter the setup key manually.'}
                </p>

                <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col items-center gap-3">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={
                        da
                          ? 'QR-kode til authenticator-app'
                          : 'QR code for authenticator app'
                      }
                      width={184}
                      height={184}
                      className="rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] p-1.5"
                    />
                  ) : (
                    <div className="w-[184px] h-[184px] rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] flex items-center justify-center text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                      {da ? 'Genererer QR-kode lokalt...' : 'Generating QR code locally...'}
                    </div>
                  )}

                  <div className="w-full space-y-1">
                    <div className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] text-center">
                      {da
                        ? 'Manuel opsætningsnøgle (TOTP / SHA-1 · 30 sek.)'
                        : 'Manual setup key (TOTP / SHA-1 · 30s)'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <code className="flex-1 px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] font-mono text-[11.5px] text-[#0F172A] dark:text-[#F1F5F9] text-center select-all break-all tabular">
                        {formatTotpSecretForDisplay(pendingSecret)}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyText(pendingSecret, 'secret')}
                        title={da ? 'Kopiér opsætningsnøgle' : 'Copy setup key'}
                        className="h-8 px-2.5 inline-flex items-center gap-1 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] shrink-0"
                      >
                        {copiedSecret ? (
                          <Check className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                        )}
                        <span>
                          {copiedSecret
                            ? da
                              ? 'Kopieret'
                              : 'Copied'
                            : da
                            ? 'Kopiér'
                            : 'Copy'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="totp-verify-code"
                    className="block text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                  >
                    {da
                      ? '2. Indtast den 6-cifrede kode fra din authenticator-app'
                      : '2. Enter the 6-digit code from your authenticator app'}
                  </label>
                  <input
                    id="totp-verify-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) =>
                      setTotpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))
                    }
                    autoFocus
                    autoComplete="one-time-code"
                    placeholder="000000"
                    className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] font-mono text-[18px] tabular tracking-[0.25em] text-center text-[#0F172A] dark:text-[#F1F5F9]"
                    required
                  />
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1.5">
                    {da
                      ? 'I næste trin vises dine 8 engangs-gendannelseskoder, som skal gemmes sikkert.'
                      : 'In the next step, your 8 one-time recovery codes will be shown to save safely.'}
                  </p>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-md bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] text-[12px] text-[#B42840] dark:text-[#FB7185]"
                >
                  {error}
                </div>
              )}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleSafeClose}
                  className="h-8 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                >
                  {da ? 'Annullér' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting || totpCode.length !== 6}
                  className="h-8 px-3.5 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] text-[12px] font-medium hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting
                    ? da
                      ? 'Bekræfter...'
                      : 'Verifying...'
                    : da
                    ? 'Bekræft & vis gendannelseskoder'
                    : 'Verify & show recovery codes'}
                </button>
              </div>
            </form>
          ) : (
            /* Passcode Enable / Change / Disable + View Recovery + Regenerate Recovery + Disable TOTP */
            <form onSubmit={handlePasscodeFormSubmit} className="space-y-4">
              <p className="text-[12.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                {activeAction === 'enable-passcode'
                  ? da
                    ? 'Når app-adgangskoden er aktiv, beder maybee budget om koden ved opstart før dine budgetter vises. Adgangskoden udledes med Web Crypto PBKDF2 + salt og gemmes aldrig i klartekst.'
                    : 'When enabled, maybee budget prompts for your passcode at startup before displaying any budgets. The passcode is derived using Web Crypto PBKDF2 + salt and is never stored in plain text.'
                  : activeAction === 'change-passcode'
                  ? da
                    ? 'Indtast din nuværende adgangskode og vælg en ny. Eventuel aktiv 2FA-nøgle og krypterede gendannelseskoder genkrypteres automatisk.'
                    : 'Enter your current passcode and choose a new one. Any active 2FA key and encrypted recovery codes are automatically re-encrypted.'
                  : activeAction === 'disable-passcode'
                  ? da
                    ? 'Bekræft din nuværende adgangskode for at fjerne opstartslåsen. Hvis to-faktor-godkendelse (TOTP) er aktiv, deaktiveres den samtidig.'
                    : 'Confirm your current passcode to remove the startup lock. If two-factor authentication (TOTP) is active, it will also be disabled.'
                  : activeAction === 'disable-totp'
                  ? da
                    ? 'Bekræft din app-adgangskode for at slå to-faktor-godkendelse (TOTP) fra. Din app-adgangskode forbliver aktiv.'
                    : 'Confirm your app passcode to disable two-factor authentication (TOTP). Your app passcode will remain active.'
                  : activeAction === 'view-recovery'
                  ? da
                    ? 'Bekræft din app-adgangskode og en aktuel 6-cifret kode fra din authenticator-app for at få vist dine ubrugte engangs-gendannelseskoder.'
                    : 'Verify your app passcode and a current 6-digit code from your authenticator app to view your unused one-time recovery codes.'
                  : da
                  ? 'Bekræft din app-adgangskode og en aktuel 6-cifret kode fra din authenticator-app for at danne 8 nye engangs-gendannelseskoder. Tidligere ubrugte koder gøres ugyldige.'
                  : 'Verify your app passcode and a current 6-digit code from your authenticator app to generate 8 new one-time recovery codes. Previously unused codes will be invalidated.'}
              </p>

              <div className="space-y-3">
                {activeAction !== 'enable-passcode' && (
                  <div>
                    <label
                      htmlFor="sec-current-pw"
                      className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                    >
                      {da ? 'App-adgangskode' : 'App passcode'}
                    </label>
                    <input
                      id="sec-current-pw"
                      type="password"
                      value={currentPasscode}
                      onChange={(e) => setCurrentPasscode(e.target.value)}
                      autoFocus
                      autoComplete="current-password"
                      placeholder={
                        da
                          ? 'Indtast din app-adgangskode'
                          : 'Enter your app passcode'
                      }
                      className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] text-[#0F172A] dark:text-[#F1F5F9]"
                      required
                    />
                  </div>
                )}

                {requiresTotpStepUp && (
                  <div>
                    <label
                      htmlFor="sec-stepup-totp"
                      className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                    >
                      {da
                        ? '6-cifret kode fra din authenticator-app'
                        : '6-digit code from your authenticator app'}
                    </label>
                    <input
                      id="sec-stepup-totp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) =>
                        setTotpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))
                      }
                      autoComplete="one-time-code"
                      placeholder="000000"
                      className="w-full h-10 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] font-mono text-[17px] tabular tracking-[0.24em] text-center text-[#0F172A] dark:text-[#F1F5F9]"
                      required
                    />
                  </div>
                )}

                {(activeAction === 'enable-passcode' ||
                  activeAction === 'change-passcode') && (
                  <>
                    <div>
                      <label
                        htmlFor="sec-new-pw"
                        className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                      >
                        {da
                          ? 'Ny app-adgangskode (min. 4 tegn)'
                          : 'New app passcode (min. 4 characters)'}
                      </label>
                      <input
                        id="sec-new-pw"
                        type="password"
                        value={newPasscode}
                        onChange={(e) => setNewPasscode(e.target.value)}
                        autoFocus={activeAction === 'enable-passcode'}
                        autoComplete="new-password"
                        placeholder={da ? 'Indtast adgangskode' : 'Enter passcode'}
                        className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] text-[#0F172A] dark:text-[#F1F5F9]"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="sec-confirm-pw"
                        className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                      >
                        {da ? 'Bekræft adgangskode' : 'Confirm passcode'}
                      </label>
                      <input
                        id="sec-confirm-pw"
                        type="password"
                        value={confirmPasscode}
                        onChange={(e) => setConfirmPasscode(e.target.value)}
                        autoComplete="new-password"
                        placeholder={da ? 'Gentag adgangskode' : 'Re-enter passcode'}
                        className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] text-[#0F172A] dark:text-[#F1F5F9]"
                        required
                      />
                    </div>
                  </>
                )}
              </div>

              {(activeAction === 'enable-passcode' ||
                activeAction === 'change-passcode' ||
                requiresTotpStepUp) && (
                <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] text-[11px] text-[#475569] dark:text-[#94A3B8] flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0 mt-0.5" />
                  <span>
                    {requiresTotpStepUp
                      ? da
                        ? 'Alle data gemmes udelukkende lokalt i din browser. Gendannelseskoder opbevares krypteret og dekrypteres kun lokalt i denne dialog.'
                        : 'All data is stored strictly locally in your browser. Recovery codes stay encrypted and are only decrypted locally in this dialog.'
                      : da
                      ? 'Husk din adgangskode — alt gemmes lokalt i browseren og kan ikke nulstilles via e-mail.'
                      : 'Remember your passcode — everything is stored locally in your browser and cannot be reset by email.'}
                  </span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-md bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] text-[12px] text-[#B42840] dark:text-[#FB7185]"
                >
                  {error}
                </div>
              )}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleSafeClose}
                  className="h-8 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                >
                  {da ? 'Annullér' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting || (requiresTotpStepUp && totpCode.length !== 6)
                  }
                  className={`h-8 px-3.5 rounded-md text-[12px] font-medium text-[#FFFFFF] disabled:opacity-50 whitespace-nowrap transition-colors ${
                    activeAction === 'disable-passcode' ||
                    activeAction === 'disable-totp'
                      ? 'bg-[#B42840] hover:bg-[#991B32]'
                      : 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]'
                  }`}
                >
                  {submitting
                    ? da
                      ? 'Verificerer...'
                      : 'Verifying...'
                    : activeAction === 'enable-passcode'
                    ? da
                      ? 'Aktivér lås'
                      : 'Enable lock'
                    : activeAction === 'change-passcode'
                    ? da
                      ? 'Gem ny kode'
                      : 'Save new passcode'
                    : activeAction === 'disable-passcode'
                    ? da
                      ? 'Deaktivér lås'
                      : 'Disable lock'
                    : activeAction === 'disable-totp'
                    ? da
                      ? 'Deaktivér 2FA'
                      : 'Disable 2FA'
                    : activeAction === 'view-recovery'
                    ? da
                      ? 'Bekræft & vis koder'
                      : 'Verify & view codes'
                    : da
                    ? 'Bekræft & opret nye koder'
                    : 'Verify & generate new codes'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
