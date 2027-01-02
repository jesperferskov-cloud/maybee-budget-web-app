import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  ShieldOff,
  Unlock,
  X,
} from 'lucide-react';
import { LanguageCode, WorkspaceDataset } from '../../types/budget';
import { getModeLabel } from '../../utils/i18n';

export type BudgetPasswordModalMode = 'lock' | 'unlock' | 'remove-lock';

interface BudgetPasswordModalProps {
  isOpen: boolean;
  mode: BudgetPasswordModalMode;
  budget: WorkspaceDataset | null;
  language: LanguageCode;
  purposeHint?: string;
  /** When true (e.g. from Overview or Data Vault), provide a secondary link to switch into the dedicated permanent removal confirmation flow */
  allowPermanentRemove?: boolean;
  onClose: () => void;
  onSubmitLock: (budget: WorkspaceDataset, passphrase: string) => Promise<void>;
  onSubmitUnlock: (
    budget: WorkspaceDataset,
    passphrase: string,
    options?: { permanentRemove?: boolean }
  ) => Promise<void>;
  onSubmitRemoveLock?: (
    budget: WorkspaceDataset,
    passphrase: string
  ) => Promise<void>;
}

export const BudgetPasswordModal: React.FC<BudgetPasswordModalProps> = ({
  isOpen,
  mode,
  budget,
  language,
  purposeHint,
  allowPermanentRemove = false,
  onClose,
  onSubmitLock,
  onSubmitUnlock,
  onSubmitRemoveLock,
}) => {
  const da = language === 'da';
  const [activeMode, setActiveMode] = useState<BudgetPasswordModalMode>(mode);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveMode(mode);
      setPassphrase('');
      setConfirmPassphrase('');
      setShowPassphrase(false);
      setError('');
      setSubmitting(false);
    }
  }, [isOpen, budget, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !budget) return null;

  const isLockMode = activeMode === 'lock';
  const isRemoveMode = activeMode === 'remove-lock';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isLockMode) {
      if (passphrase.length < 4) {
        setError(
          da
            ? 'Adgangskoden skal være mindst 4 tegn.'
            : 'Password must be at least 4 characters.'
        );
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setError(
          da ? 'Adgangskoderne stemmer ikke overens.' : 'Passwords do not match.'
        );
        return;
      }
    } else if (!passphrase) {
      setError(
        da
          ? 'Indtast nuværende adgangskode.'
          : 'Enter the current password.'
      );
      return;
    }

    try {
      setSubmitting(true);
      if (isLockMode) {
        await onSubmitLock(budget, passphrase);
      } else if (isRemoveMode) {
        if (onSubmitRemoveLock) {
          await onSubmitRemoveLock(budget, passphrase);
        } else {
          await onSubmitUnlock(budget, passphrase, { permanentRemove: true });
        }
      } else {
        await onSubmitUnlock(budget, passphrase, { permanentRemove: false });
      }
      setPassphrase('');
      setConfirmPassphrase('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : da
          ? 'Adgangskoden kunne ikke bekræftes. Prøv igen.'
          : 'Password could not be verified. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[70] bg-[#0F172A]/45 dark:bg-black/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-password-modal-title"
    >
      <div className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              aria-hidden="true"
              className={`w-8 h-8 rounded-md border inline-flex items-center justify-center shrink-0 mt-0.5 ${
                isRemoveMode
                  ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 border-[#FECDD3] dark:border-[#6B1D30] text-[#B42840] dark:text-[#FB7185]'
                  : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-[#1E293B] text-[#172A3A] dark:text-[#F1F5F9]'
              }`}
            >
              {isLockMode ? (
                <Lock className="w-4 h-4" />
              ) : isRemoveMode ? (
                <ShieldOff className="w-4 h-4" />
              ) : (
                <Unlock className="w-4 h-4 text-[#3A4C86] dark:text-[#93A8E8]" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="budget-password-modal-title"
                className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug"
              >
                {isLockMode
                  ? da
                    ? 'Beskyt budget med adgangskode'
                    : 'Protect budget with password'
                  : isRemoveMode
                  ? da
                    ? `Fjern lås på ${budget.workspaceName}?`
                    : `Remove lock on ${budget.workspaceName}?`
                  : da
                  ? 'Lås beskyttet budget op (midlertidigt)'
                  : 'Unlock protected budget (temporary)'}
              </h2>
              <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate tabular">
                {budget.workspaceName} · {getModeLabel(budget.mode, language)} ·{' '}
                {budget.lockedYear ?? budget.annualPlan.year}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={da ? 'Luk' : 'Close'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {isRemoveMode ? (
            <div className="p-3 rounded-md bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] text-[12px] text-[#881337] dark:text-[#FB7185] flex items-start gap-2.5 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-[#B42840] dark:text-[#FB7185] shrink-0 mt-0.5" />
              <p>
                {da
                  ? 'Budgettet vil ikke længere være beskyttet med AES-256-GCM adgangskode, og alle med adgang til denne browser vil kunne åbne det uden kode.'
                  : 'This budget will no longer be protected with an AES-256-GCM password, and anyone with access to this browser will be able to open it without a code.'}
              </p>
            </div>
          ) : (
            <p className="text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              {purposeHint
                ? purposeHint
                : isLockMode
                ? da
                  ? 'Alle beløb, posteringer og budgetlinjer krypteres lokalt i browseren med PBKDF2 + AES-256-GCM. Adgangskoden kræves for at åbne, gendanne eller eksportere dette budget.'
                  : 'All amounts, transactions, and budget lines are encrypted locally using PBKDF2 + AES-256-GCM. The password will be required to open, restore, or export this budget.'
                : da
                ? 'Indtast adgangskoden for at åbne dette beskyttede budget midlertidigt.'
                : 'Enter the password to temporarily open this protected budget.'}
            </p>
          )}

          <div className="space-y-3">
            <div>
              <label
                htmlFor="budget-pw-input"
                className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                {isLockMode
                  ? da
                    ? 'Adgangskode (min. 4 tegn)'
                    : 'Password (min. 4 characters)'
                  : isRemoveMode
                  ? da
                    ? 'Nuværende adgangskode'
                    : 'Current password'
                  : da
                  ? 'Adgangskode'
                  : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="budget-pw-input"
                  type={showPassphrase ? 'text' : 'password'}
                  value={passphrase}
                  onChange={(e) => {
                    setPassphrase(e.target.value);
                    if (error) setError('');
                  }}
                  autoFocus
                  autoComplete={isLockMode ? 'new-password' : 'current-password'}
                  placeholder={
                    isRemoveMode
                      ? da
                        ? 'Indtast budgettets nuværende adgangskode'
                        : 'Enter current budget password'
                      : da
                      ? 'Indtast adgangskode'
                      : 'Enter password'
                  }
                  className="w-full h-9 pl-3 pr-9 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#172A3A] dark:focus:border-[#93A8E8]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassphrase((v) => !v)}
                  aria-label={
                    showPassphrase
                      ? da
                        ? 'Skjul adgangskode'
                        : 'Hide password'
                      : da
                      ? 'Vis adgangskode'
                      : 'Show password'
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                >
                  {showPassphrase ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {isRemoveMode && (
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1.5 leading-relaxed">
                  {da
                    ? 'Bekræft med den nuværende adgangskode for at dekryptere budgettet og deaktivere beskyttelsen sikkert.'
                    : 'Confirm with the current password to decrypt the budget and safely disable protection.'}
                </p>
              )}
            </div>

            {isLockMode && (
              <div>
                <label
                  htmlFor="budget-pw-confirm"
                  className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                >
                  {da ? 'Bekræft adgangskode' : 'Confirm password'}
                </label>
                <input
                  id="budget-pw-confirm"
                  type={showPassphrase ? 'text' : 'password'}
                  value={confirmPassphrase}
                  onChange={(e) => {
                    setConfirmPassphrase(e.target.value);
                    if (error) setError('');
                  }}
                  autoComplete="new-password"
                  placeholder={da ? 'Gentag adgangskode' : 'Re-enter password'}
                  className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#172A3A] dark:focus:border-[#93A8E8]"
                  required
                />
              </div>
            )}
          </div>

          {isLockMode ? (
            <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] text-[11px] text-[#475569] dark:text-[#94A3B8] flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0 mt-0.5" />
              <span>
                {da
                  ? 'Husk din adgangskode — krypteringen kører 100% lokalt og budgettet låses automatisk igen, når du forlader det.'
                  : 'Remember your password — encryption runs 100% locally and the budget automatically re-locks whenever you leave it.'}
              </span>
            </div>
          ) : !isRemoveMode ? (
            <div className="space-y-2.5">
              <div className="p-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] text-[11px] text-[#475569] dark:text-[#94A3B8] flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0 mt-0.5" />
                <span>
                  {da
                    ? 'Låst ved afslutning aktiv: Budgettet forbliver krypteret lokalt og låses automatisk igen, når du forlader det, skifter fane eller er inaktiv.'
                    : 'Auto-lock on exit active: This budget remains encrypted locally and automatically re-locks when you leave it, switch tabs, or become inactive.'}
                </span>
              </div>

              {allowPermanentRemove && (
                <div className="pt-0.5 flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {da
                      ? 'Vil du helt deaktivere låsen?'
                      : 'Want to permanently disable the lock?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPassphrase('');
                      setError('');
                      setActiveMode('remove-lock');
                    }}
                    className="font-medium text-[#B42840] dark:text-[#FB7185] hover:underline whitespace-nowrap"
                  >
                    {da ? 'Fjern lås permanent' : 'Remove lock permanently'}
                  </button>
                </div>
              )}
            </div>
          ) : null}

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
              onClick={onClose}
              className="h-8 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70"
            >
              {da ? 'Annullér' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting || !passphrase}
              className={`h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md text-[12px] font-medium text-[#FFFFFF] disabled:opacity-50 whitespace-nowrap transition-colors ${
                isRemoveMode
                  ? 'bg-[#B42840] hover:bg-[#991B32]'
                  : 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]'
              }`}
            >
              {isLockMode ? (
                <Lock className="w-3.5 h-3.5" />
              ) : isRemoveMode ? (
                <ShieldOff className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
              <span>
                {submitting
                  ? isLockMode
                    ? da
                      ? 'Krypterer...'
                      : 'Encrypting...'
                    : isRemoveMode
                    ? da
                      ? 'Fjerner lås...'
                      : 'Removing lock...'
                    : da
                    ? 'Åbner...'
                    : 'Unlocking...'
                  : isLockMode
                  ? da
                    ? 'Lås budget'
                    : 'Lock budget'
                  : isRemoveMode
                  ? da
                    ? 'Fjern lås permanent'
                    : 'Remove lock permanently'
                  : da
                  ? 'Lås op'
                  : 'Unlock'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
