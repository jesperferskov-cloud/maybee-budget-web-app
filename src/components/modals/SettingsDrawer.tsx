import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Compass,
  Eye,
  FileDown,
  HardDrive,
  HelpCircle,
  KeyRound,
  Lock,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Unlock,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  ExperienceLevel,
  LanguageCode,
  WorkspaceDataset,
} from '../../types/budget';
import {
  AppSecurityConfig,
  InactivityTimeoutMinutes,
} from '../../utils/appSecurity';
import { BUILD_LABEL, BUILD_TIMESTAMP } from '../../utils/buildInfo';
import { DOMAIN_THEME } from '../../utils/domainTheme';
import { getModeLabel } from '../../utils/i18n';
import { isBudgetLocked } from '../../utils/vault';
import { SecurityModalAction } from './SecuritySetupModal';
import { HelpSettingsSectionTarget } from './HelpCenterDrawer';

const INACTIVITY_OPTIONS: InactivityTimeoutMinutes[] = [2, 5, 10, 15, 30, 0];

interface SettingsDrawerProps {
  isOpen: boolean;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  experienceLevel: ExperienceLevel;
  businessModeEnabled: boolean;
  budgets: WorkspaceDataset[];
  personalBudgetCount: number;
  businessBudgetCount: number;
  hasActiveBudget: boolean;
  securityConfig: AppSecurityConfig;
  protectedSessionIds: ReadonlySet<string>;
  focusSecurityToken?: number;
  focusSectionRequest?: {
    section: HelpSettingsSectionTarget;
    token: number;
  } | null;
  onClose: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onChangeExperienceLevel: (level: ExperienceLevel) => void;
  onToggleBusinessMode: (enabled: boolean) => void;
  onOpenSecurityAction: (action: SecurityModalAction) => void;
  onUpdateAutoLockPrefs: (patch: {
    autoLockOnTabHide?: boolean;
    inactivityTimeoutMinutes?: InactivityTimeoutMinutes;
  }) => void;
  onLockAppNow: () => void;
  onLockProtectedBudgetNow: (budgetId: string) => void;
  onOpenDataVault: () => void;
  onOpenLocalAiSetup: () => void;
  onOpenHelp?: () => void;
  onOpenBudget: (budgetId: string) => void;
  onArchiveBudget: (budgetId: string) => void;
  onRestoreArchivedBudget: (budgetId: string) => void;
  onRequestLockBudget: (budget: WorkspaceDataset) => void;
  onRequestRemoveBudgetLock: (budget: WorkspaceDataset) => void;
  onOpenExportForBudget: (budgetId: string) => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  language,
  currency,
  eurRate,
  experienceLevel,
  businessModeEnabled,
  budgets,
  personalBudgetCount,
  businessBudgetCount,
  hasActiveBudget,
  securityConfig,
  protectedSessionIds,
  focusSecurityToken = 0,
  focusSectionRequest = null,
  onClose,
  onChangeLanguage,
  onChangeCurrency,
  onChangeExperienceLevel,
  onToggleBusinessMode,
  onOpenSecurityAction,
  onUpdateAutoLockPrefs,
  onLockAppNow,
  onLockProtectedBudgetNow,
  onOpenDataVault,
  onOpenLocalAiSetup,
  onOpenHelp,
  onOpenBudget,
  onArchiveBudget,
  onRestoreArchivedBudget,
  onRequestLockBudget,
  onRequestRemoveBudgetLock,
  onOpenExportForBudget,
}) => {
  const da = language === 'da';
  const totalBudgets = personalBudgetCount + businessBudgetCount;
  const [archiveView, setArchiveView] = useState<'active' | 'archived'>('active');
  const [securityHighlightActive, setSecurityHighlightActive] = useState(false);
  const [highlightedSection, setHighlightedSection] =
    useState<HelpSettingsSectionTarget | null>(null);
  const securitySectionRef = useRef<HTMLElement | null>(null);
  const languageSectionRef = useRef<HTMLElement | null>(null);
  const businessSectionRef = useRef<HTMLElement | null>(null);
  const archiveSectionRef = useRef<HTMLElement | null>(null);
  const lastHandledFocusTokenRef = useRef<number>(focusSecurityToken);
  const lastHandledSectionTokenRef = useRef<number>(
    focusSectionRequest?.token ?? 0
  );

  const activeBudgets = budgets.filter((b) => !b.archived);
  const archivedBudgets = budgets.filter((b) => Boolean(b.archived));
  const lockedCount = budgets.filter(
    (b) => isBudgetLocked(b) || protectedSessionIds.has(b.id)
  ).length;
  const displayedBudgets = archiveView === 'active' ? activeBudgets : archivedBudgets;
  const remainingRecoveryCodes = securityConfig.recoveryCodeHashes?.length ?? 0;

  useEffect(() => {
    if (!isOpen) {
      setSecurityHighlightActive(false);
      setHighlightedSection(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    if (focusSecurityToken <= lastHandledFocusTokenRef.current) return;
    lastHandledFocusTokenRef.current = focusSecurityToken;
    setSecurityHighlightActive(true);
    setHighlightedSection('security');

    const timer = window.setTimeout(() => {
      const el = securitySectionRef.current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [isOpen, focusSecurityToken]);

  useEffect(() => {
    if (!isOpen || !focusSectionRequest) return;
    if (focusSectionRequest.token <= lastHandledSectionTokenRef.current) return;
    lastHandledSectionTokenRef.current = focusSectionRequest.token;
    setHighlightedSection(focusSectionRequest.section);
    if (focusSectionRequest.section === 'security') {
      setSecurityHighlightActive(true);
    }

    const timer = window.setTimeout(() => {
      const refMap: Record<
        HelpSettingsSectionTarget,
        React.RefObject<HTMLElement | null>
      > = {
        security: securitySectionRef,
        language: languageSectionRef,
        business: businessSectionRef,
        archive: archiveSectionRef,
      };
      const el = refMap[focusSectionRequest.section].current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [isOpen, focusSectionRequest]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0F172A]/30"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[440px] bg-[#FFFFFF] border-l border-[#E2E8F0] h-full flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <Settings className="w-4 h-4 text-[#172A3A] shrink-0" />
                  <h2
                    id="settings-drawer-title"
                    className="text-[15px] font-semibold text-[#0F172A] tracking-[-0.01em]"
                  >
                    {da ? 'Indstillinger' : 'Settings'}
                  </h2>
                </div>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  {da
                    ? 'Lokale præferencer for sikkerhed, sprog, valuta og data — uden ekstern konto.'
                    : 'Local preferences for security, language, currency, and data — no external account.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={da ? 'Luk indstillinger' : 'Close settings'}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 bg-[#F8FAFC]">
              {/* 1. Security: Optional Local App Passcode, User-Owned Authenticator 2FA (TOTP) & Auto-Lock */}
              <section
                ref={securitySectionRef}
                tabIndex={-1}
                aria-labelledby="settings-security-heading"
                className={`p-4 rounded-lg bg-[#FFFFFF] border space-y-4 focus:outline-none transition-colors ${
                  securityHighlightActive
                    ? 'border-[#94A3B8]'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      {securityConfig.passcodeEnabled || securityConfig.totpEnabled ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#157A5B] shrink-0" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 text-[#0F172A] shrink-0" />
                      )}
                      <h3
                        id="settings-security-heading"
                        className="text-[13px] font-semibold text-[#0F172A]"
                      >
                        {da ? 'Sikkerhed' : 'Security'}
                      </h3>
                    </div>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                      {da
                        ? 'Valgfri lokal lås ved opstart, to-faktor-godkendelse med din egen authenticator-app og automatisk genlåsning.'
                        : 'Optional local startup lock, two-factor authentication with your own authenticator app, and automatic re-locking.'}
                    </p>
                  </div>
                </div>

                {/* Contextual callout when opened from topbar security icon and local protection is not yet fully enabled */}
                {securityHighlightActive &&
                  (!securityConfig.passcodeEnabled || !securityConfig.totpEnabled) && (
                    <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[12px] font-semibold text-[#0F172A]">
                          {!securityConfig.passcodeEnabled
                            ? da
                              ? 'Aktivér lokal beskyttelse på denne enhed'
                              : 'Enable local protection on this device'
                            : da
                            ? 'App-adgangskode er aktiv — tilføj valgfri 2FA'
                            : 'App passcode is active — add optional 2FA'}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSecurityHighlightActive(false)}
                          aria-label={da ? 'Skjul vejledning' : 'Dismiss guide'}
                          className="w-5 h-5 inline-flex items-center justify-center rounded text-[#64748B] hover:text-[#0F172A]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11.5px] text-[#475569] leading-relaxed">
                        {!securityConfig.passcodeEnabled
                          ? da
                            ? 'Start med App-adgangskode (lokal lås) nedenfor, tilføj derefter valgfri To-faktor-godkendelse (Authenticator-app), og tilpas Automatisk genlåsning ved faneskift eller inaktivitet.'
                            : 'Start with App passcode (local lock) below, then add optional Two-factor authentication (Authenticator app), and adjust Automatic re-locking on tab hide or inactivity.'
                          : da
                          ? 'Styrk din lokale opstartslås yderligere ved at opsætte To-faktor-godkendelse (Authenticator-app) og gennemgå Automatisk genlåsning nedenfor.'
                          : 'Strengthen your local startup lock further by setting up Two-factor authentication (Authenticator app) and reviewing Automatic re-locking below.'}
                      </p>
                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSecurityAction(
                              !securityConfig.passcodeEnabled
                                ? 'enable-passcode'
                                : 'setup-totp'
                            )
                          }
                          className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] text-[11.5px] font-medium text-[#FFFFFF] hover:bg-[#223B50] transition-colors whitespace-nowrap"
                        >
                          {!securityConfig.passcodeEnabled ? (
                            <>
                              <Lock className="w-3 h-3" />
                              <span>
                                {da
                                  ? 'Aktivér app-adgangskode'
                                  : 'Enable app passcode'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Smartphone className="w-3 h-3" />
                              <span>
                                {da
                                  ? 'Opsæt Authenticator-app (TOTP)'
                                  : 'Set up Authenticator app (TOTP)'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                {/* 1A. App-adgangskode (lokal lås) */}
                <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[#0F172A]">
                        {da ? 'App-adgangskode (lokal lås)' : 'App passcode (local lock)'}
                      </div>
                      <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                        {da
                          ? 'Beder om adgangskode ved opstart før budgetter vises. Nøgler udledes med Web Crypto PBKDF2 + salt — gemmes aldrig i klartekst.'
                          : 'Prompts for a passcode at startup before showing budgets. Derived with Web Crypto PBKDF2 + salt — never stored in plain text.'}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                        securityConfig.passcodeEnabled
                          ? 'text-[#157A5B]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {securityConfig.passcodeEnabled
                        ? da
                          ? 'Aktiv'
                          : 'Active'
                        : da
                        ? 'Valgfri'
                        : 'Optional'}
                    </span>
                  </div>

                  {!securityConfig.passcodeEnabled ? (
                    <div className="space-y-2">
                      <p className="text-[11px] text-[#64748B]">
                        {da
                          ? 'Anbefalet til følsomme privat- og virksomhedsbudgetter.'
                          : 'Recommended for sensitive personal and business budgets.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenSecurityAction('enable-passcode')}
                        className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] transition-colors whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {da ? 'Aktivér app-adgangskode' : 'Enable app passcode'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLockAppNow();
                        }}
                        className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] text-[11.5px] font-medium text-[#FFFFFF] hover:bg-[#223B50] transition-colors whitespace-nowrap"
                      >
                        <Lock className="w-3 h-3" />
                        <span>{da ? 'Lås app nu' : 'Lock app now'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSecurityAction('change-passcode')}
                        className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[11.5px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
                      >
                        <span>{da ? 'Skift kode' : 'Change passcode'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSecurityAction('disable-passcode')}
                        className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[11.5px] font-medium text-[#B42840] hover:bg-[#FFF1F2] transition-colors whitespace-nowrap"
                      >
                        <span>{da ? 'Deaktivér' : 'Disable'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 1B. To-faktor-godkendelse (Authenticator-app / TOTP) */}
                <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A]">
                        <Smartphone className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                        <span>
                          {da
                            ? 'To-faktor-godkendelse (Authenticator-app)'
                            : 'Two-factor authentication (Authenticator app)'}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                        {da
                          ? 'Brug din egen TOTP-app (Google Authenticator, 1Password, Apple Passwords m.fl.) samt engangs-gendannelseskoder.'
                          : 'Use your own TOTP app (Google Authenticator, 1Password, Apple Passwords, etc.) with one-time recovery codes.'}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                        securityConfig.totpEnabled
                          ? 'text-[#157A5B]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {securityConfig.totpEnabled
                        ? da
                          ? 'Aktiv'
                          : 'Active'
                        : da
                        ? 'Fra'
                        : 'Off'}
                    </span>
                  </div>

                  {!securityConfig.passcodeEnabled ? (
                    <div className="px-3 py-2 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[11.5px] text-[#475569] space-y-2">
                      <p className="leading-relaxed">
                        {da
                          ? 'Aktivér først en app-adgangskode ovenfor for at tilføje to-faktor-godkendelse (TOTP). Så krypteres din 2FA-nøgle lokalt.'
                          : 'Enable an app passcode above first to add two-factor authentication (TOTP) so your 2FA secret stays encrypted locally.'}
                      </p>
                    </div>
                  ) : !securityConfig.totpEnabled ? (
                    <button
                      type="button"
                      onClick={() => onOpenSecurityAction('setup-totp')}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#475569]" />
                      <span>
                        {da
                          ? 'Opsæt Authenticator-app (TOTP)'
                          : 'Set up Authenticator app (TOTP)'}
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="text-[11.5px] text-[#475569] tabular flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-medium text-[#0F172A]">
                          {securityConfig.totpAccountLabel ||
                            (da ? 'Lokal enhed' : 'Local device')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {da ? 'TOTP-app tilknyttet' : 'TOTP app connected'}
                        </span>
                      </div>

                      {/* Dedicated One-Time Recovery Codes Sub-Card */}
                      <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0F172A]">
                            <KeyRound className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                            <span>
                              {da
                                ? 'Engangs-gendannelseskoder'
                                : 'One-time recovery codes'}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-medium tabular whitespace-nowrap ${
                              remainingRecoveryCodes <= 2
                                ? 'text-[#A65F14]'
                                : 'text-[#475569]'
                            }`}
                          >
                            {remainingRecoveryCodes}{' '}
                            {da ? 'ubrugte' : 'unused'}
                          </span>
                        </div>

                        <p className="text-[11px] text-[#64748B] leading-relaxed">
                          {da
                            ? 'Alle data gemmes udelukkende lokalt i denne browser — koder kan ikke nulstilles via e-mail. Kræver app-adgangskode og 2FA-kode for at vise eller forny.'
                            : 'All data is stored strictly locally in this browser — codes cannot be reset by email. Requires your app passcode and 2FA code to view or regenerate.'}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onOpenSecurityAction('view-recovery')}
                            className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[11.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
                          >
                            <Eye className="w-3 h-3 text-[#475569]" />
                            <span>
                              {da
                                ? 'Vis gendannelseskoder'
                                : 'View recovery codes'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenSecurityAction('regenerate-recovery')
                            }
                            className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[11.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
                          >
                            <RefreshCw className="w-3 h-3 text-[#64748B]" />
                            <span>
                              {da ? 'Opret nye koder' : 'Regenerate codes'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenSecurityAction('disable-totp')}
                          className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[11.5px] font-medium text-[#B42840] hover:bg-[#FFF1F2] transition-colors whitespace-nowrap"
                        >
                          <span>{da ? 'Deaktivér 2FA' : 'Disable 2FA'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 1C. Automatisk lås for beskyttede budgetter & inaktivitet */}
                <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0F172A]">
                    <Clock className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                    <span>
                      {da
                        ? 'Automatisk genlåsning'
                        : 'Automatic re-locking'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    {da
                      ? 'Adgangskodebeskyttede budgetter låses altid automatisk igen, når du forlader budgettet eller skifter til et andet budget.'
                      : 'Password-protected budgets always re-lock immediately when you leave the budget or switch to another budget.'}
                  </p>

                  <label className="flex items-start gap-2 text-[11.5px] text-[#334155] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={securityConfig.autoLockOnTabHide}
                      onChange={(e) =>
                        onUpdateAutoLockPrefs({
                          autoLockOnTabHide: e.target.checked,
                        })
                      }
                      className="mt-0.5 rounded border-[#CBD5E1] accent-[#172A3A]"
                    />
                    <span>
                      {da
                        ? 'Lås automatisk når fanen eller vinduet skjules'
                        : 'Automatically lock when the tab or window is hidden'}
                    </span>
                  </label>

                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-medium text-[#334155]">
                      {da ? 'Lås efter inaktivitet' : 'Lock after inactivity'}
                    </div>
                    <div
                      role="group"
                      aria-label={da ? 'Inaktivitetstimeout' : 'Inactivity timeout'}
                      className="grid grid-cols-6 gap-1 p-0.5 bg-[#EDF1F5] border border-[#DFE5EC] rounded-md text-[11px]"
                    >
                      {INACTIVITY_OPTIONS.map((minutes) => {
                        const active =
                          securityConfig.inactivityTimeoutMinutes === minutes;
                        const label =
                          minutes === 0
                            ? da
                              ? 'Fra'
                              : 'Off'
                            : `${minutes} m`;
                        return (
                          <button
                            key={minutes}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onUpdateAutoLockPrefs({
                                inactivityTimeoutMinutes: minutes,
                              })
                            }
                            className={`py-1 rounded font-medium tabular transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                                : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Language & Currency */}
              <section
                ref={languageSectionRef}
                tabIndex={-1}
                className={`p-4 rounded-lg bg-[#FFFFFF] border space-y-4 focus:outline-none transition-colors ${
                  highlightedSection === 'language'
                    ? 'border-[#94A3B8]'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div>
                  <h3 className="text-[13px] font-semibold text-[#0F172A]">
                    {da ? 'Sprog & standardvaluta' : 'Language & default currency'}
                  </h3>
                  <p className="text-[11.5px] text-[#64748B] mt-0.5">
                    {da
                      ? 'Gælder for alle budgetter, rapporter og beregninger på denne enhed.'
                      : 'Applies to all budgets, reports, and calculations on this device.'}
                  </p>
                </div>

                {/* Language */}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12px] font-medium text-[#334155]">
                    {da ? 'Sprog' : 'Language'}
                  </span>
                  <div
                    role="group"
                    aria-label={da ? 'Sprog' : 'Language'}
                    className="inline-flex items-center p-0.5 bg-[#EDF1F5] border border-[#DFE5EC] rounded-md text-[11.5px]"
                  >
                    {(
                      [
                        { code: 'da' as const, label: 'Dansk (DA)' },
                        { code: 'en' as const, label: 'English (EN)' },
                      ] as const
                    ).map((opt) => {
                      const active = language === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeLanguage(opt.code)}
                          className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                              : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Currency */}
                <div className="pt-3 border-t border-[#F1F5F9] space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] font-medium text-[#334155]">
                      {da ? 'Standardvaluta' : 'Default currency'}
                    </span>
                    <div
                      role="group"
                      aria-label={da ? 'Valuta' : 'Currency'}
                      className="inline-flex items-center p-0.5 bg-[#EDF1F5] border border-[#DFE5EC] rounded-md text-[11.5px]"
                    >
                      {(
                        [
                          { code: 'DKK' as const, label: 'kr. (DKK)' },
                          { code: 'EUR' as const, label: 'EUR (€)' },
                        ] as const
                      ).map((opt) => {
                        const active = currency === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChangeCurrency(opt.code)}
                            className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                                : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="text-[11px] text-[#64748B] text-right tabular">
                    {da ? 'Omregningskurs:' : 'Conversion rate:'} 1 EUR ={' '}
                    {eurRate.toFixed(2).replace('.', da ? ',' : '.')} DKK
                  </div>
                </div>
              </section>

              {/* 2B. Optional Business Track ("Virksomhedsspor") */}
              <section
                ref={businessSectionRef}
                tabIndex={-1}
                className={`p-4 rounded-lg bg-[#FFFFFF] border space-y-3 focus:outline-none transition-colors ${
                  highlightedSection === 'business'
                    ? 'border-[#94A3B8]'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-[2px] bg-[#4A5D9E] shrink-0"
                      />
                      <h3 className="text-[13px] font-semibold text-[#0F172A]">
                        {da ? 'Virksomhedsspor (valgfrit)' : 'Business track (optional)'}
                      </h3>
                    </div>
                    <p className="text-[11.5px] text-[#64748B] mt-1 leading-relaxed">
                      {da
                        ? 'Viser den adskilte Virksomhed-sektion på Overblik (enkeltmandsvirksomhed, ApS & A/S med Etableringsbudget, Driftsbudget, 25% moms og skattereserve). Privat forbliver altid helt adskilt.'
                        : 'Shows the separated Business section on Overview (sole proprietorships, ApS & A/S with Startup Budget, Operating Budget, 25% Danish VAT, and tax reserves). Personal always stays strictly separated.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={businessModeEnabled || businessBudgetCount > 0}
                    onClick={() => onToggleBusinessMode(!businessModeEnabled)}
                    className={`h-7 px-3 rounded-md border text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      businessModeEnabled || businessBudgetCount > 0
                        ? 'border-[#BAC7E2] bg-[#F2F4FA] text-[#3A4C86] hover:bg-[#E7ECF7]'
                        : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {businessModeEnabled
                      ? da
                        ? 'Aktivt'
                        : 'Enabled'
                      : da
                      ? 'Aktivér'
                      : 'Enable'}
                  </button>
                </div>

                {businessBudgetCount > 0 && !businessModeEnabled && (
                  <p className="text-[11px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-2.5 py-2 tabular">
                    {da
                      ? `Du har ${businessBudgetCount} eksisterende virksomhedsbudget${businessBudgetCount === 1 ? '' : 'ter'}, så sektionen vises automatisk på Overblik.`
                      : `You have ${businessBudgetCount} existing business budget${businessBudgetCount === 1 ? '' : 's'}, so the section remains visible on Overview automatically.`}
                  </p>
                )}
              </section>

              {/* 2. Experience / Complexity Preference */}
              <section className="p-4 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] space-y-3">
                <div>
                  <h3 className="text-[13px] font-semibold text-[#0F172A]">
                    {da ? 'Erfaring & moduler' : 'Experience & modules'}
                  </h3>
                  <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                    {da
                      ? 'Styr om Virksomheds- & Momsmoduler (Avanceret) skal være låst i Privat-budgetter. I Virksomhedsbudgetter er de altid tilgængelige.'
                      : 'Choose whether Business & VAT Modules (Advanced) stay locked inside Personal budgets. Business budgets always have full access.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onChangeExperienceLevel('beginner')}
                    aria-pressed={experienceLevel === 'beginner'}
                    className={`w-full p-3 rounded-md border text-left transition-colors ${
                      experienceLevel === 'beginner'
                        ? 'border-[#172A3A] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[#0F172A]">
                        {da ? 'Begynder (Enkel i Privat)' : 'Beginner (Streamlined Personal)'}
                      </span>
                      {experienceLevel === 'beginner' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#157A5B] whitespace-nowrap">
                          <Check className="w-3.5 h-3.5" />
                          {da ? 'Aktiv' : 'Active'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] text-[#64748B] mt-1 leading-relaxed">
                      {da
                        ? 'Holder Privat-budgetter fokuserede på indtægter, udgifter, overførsel og opsparing. Virksomheds- og momsmoduler forbliver låst i Privat.'
                        : 'Keeps Personal budgets focused on income, expenses, transfers, and savings. Business & VAT modules stay locked in Personal mode.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeExperienceLevel('experienced')}
                    aria-pressed={experienceLevel === 'experienced'}
                    className={`w-full p-3 rounded-md border text-left transition-colors ${
                      experienceLevel === 'experienced'
                        ? 'border-[#172A3A] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[#0F172A]">
                        {da ? 'Øvet (Lås virksomhedsmoduler op)' : 'Experienced (Unlock business modules)'}
                      </span>
                      {experienceLevel === 'experienced' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#157A5B] whitespace-nowrap">
                          <Check className="w-3.5 h-3.5" />
                          {da ? 'Aktiv' : 'Active'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] text-[#64748B] mt-1 leading-relaxed">
                      {da
                        ? 'Giver straks adgang til Virksomheds- & Momsmoduler (runway, moms, P&L og løn) samt oprettelse af Virksomhedsbudgetter.'
                        : 'Immediately unlocks Business & VAT modules (runway, VAT, P&L, and payroll) and Business budget creation.'}
                    </p>
                  </button>
                </div>
              </section>

              {/* 3. Budget Archive & Password Protection */}
              <section
                ref={archiveSectionRef}
                tabIndex={-1}
                className={`p-4 rounded-lg bg-[#FFFFFF] border space-y-3 focus:outline-none transition-colors ${
                  highlightedSection === 'archive'
                    ? 'border-[#94A3B8]'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Archive className="w-3.5 h-3.5 text-[#172A3A]" />
                      <h3 className="text-[13px] font-semibold text-[#0F172A]">
                        {da
                          ? 'Budgetarkiv & adgangskodebeskyttelse'
                          : 'Budget archive & password protection'}
                      </h3>
                    </div>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                      {da
                        ? 'Arkivér ældre budgetter og beskyt udvalgte budgetter lokalt med AES-256-GCM adgangskode.'
                        : 'Archive older budgets and password-protect sensitive budgets locally with AES-256-GCM.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div
                    role="group"
                    aria-label={da ? 'Vælg budgetliste' : 'Select budget list'}
                    className="inline-flex items-center p-0.5 bg-[#EDF1F5] border border-[#DFE5EC] rounded-md text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => setArchiveView('active')}
                      className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap tabular ${
                        archiveView === 'active'
                          ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                          : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                      }`}
                    >
                      {da ? 'Aktive' : 'Active'} ({activeBudgets.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchiveView('archived')}
                      className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap tabular ${
                        archiveView === 'archived'
                          ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                          : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                      }`}
                    >
                      {da ? 'Arkiverede' : 'Archived'} ({archivedBudgets.length})
                    </button>
                  </div>
                  {lockedCount > 0 && (
                    <span className="text-[11px] font-medium text-[#3A4C86] tabular">
                      {lockedCount} {da ? 'beskyttet' : 'locked'}
                    </span>
                  )}
                </div>

                {displayedBudgets.length === 0 ? (
                  <div className="px-3 py-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[11.5px] text-[#64748B]">
                    {archiveView === 'archived'
                      ? da
                        ? 'Ingen arkiverede budgetter endnu.'
                        : 'No archived budgets yet.'
                      : da
                      ? 'Ingen aktive budgetter endnu.'
                      : 'No active budgets yet.'}
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0] bg-[#FFFFFF] overflow-hidden max-h-[220px] overflow-y-auto">
                    {displayedBudgets.map((b) => {
                      const locked = isBudgetLocked(b);
                      const isProtectedOpen = protectedSessionIds.has(b.id);
                      const yr = b.lockedYear ?? b.annualPlan.year;
                      const theme = DOMAIN_THEME[b.mode];
                      return (
                        <div key={b.id} className="px-3 py-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#0F172A] truncate">
                                <span
                                  aria-hidden="true"
                                  className={`w-1.5 h-1.5 rounded-[1.5px] shrink-0 ${theme.swatch}`}
                                />
                                <span className="truncate">{b.workspaceName}</span>
                                {(locked || isProtectedOpen) && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10.5px] font-medium shrink-0 ${
                                      isProtectedOpen
                                        ? 'text-[#157A5B]'
                                        : 'text-[#3A4C86]'
                                    }`}
                                  >
                                    <Lock className="w-3 h-3 shrink-0" />
                                    <span>
                                      {isProtectedOpen
                                        ? da
                                          ? 'Åben'
                                          : 'Open'
                                        : da
                                        ? 'Låst'
                                        : 'Locked'}
                                    </span>
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] text-[#64748B] tabular">
                                {getModeLabel(b.mode, language)} · {yr}
                                {isProtectedOpen
                                  ? ` · ${da ? 'Låst ved afslutning aktiv' : 'Auto-lock on exit active'}`
                                  : ''}
                              </div>
                            </div>
                            {!b.archived && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenBudget(b.id);
                                }}
                                title={
                                  locked
                                    ? da
                                      ? 'Åbn midlertidigt — låses automatisk ved afslutning'
                                      : 'Open temporarily — auto-locks on exit'
                                    : undefined
                                }
                                className="text-[11px] font-medium text-[#3A4C86] hover:underline shrink-0"
                              >
                                {da ? 'Åbn' : 'Open'}
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {b.archived ? (
                              <button
                                type="button"
                                onClick={() => onRestoreArchivedBudget(b.id)}
                                className="h-6 px-2 inline-flex items-center gap-1 rounded bg-[#172A3A] text-[10.5px] font-medium text-[#FFFFFF] hover:bg-[#223B50] whitespace-nowrap"
                              >
                                <ArchiveRestore className="w-3 h-3" />
                                <span>{da ? 'Gendan fra arkiv' : 'Restore'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onArchiveBudget(b.id)}
                                className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[10.5px] font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
                              >
                                <Archive className="w-3 h-3" />
                                <span>{da ? 'Arkivér' : 'Archive'}</span>
                              </button>
                            )}

                            {isProtectedOpen ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onLockProtectedBudgetNow(b.id)}
                                  className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#172A3A] bg-[#172A3A] text-[10.5px] font-medium text-[#FFFFFF] hover:bg-[#223B50] whitespace-nowrap"
                                >
                                  <Lock className="w-3 h-3" />
                                  <span>{da ? 'Lås nu' : 'Lock now'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRequestRemoveBudgetLock(b)}
                                  title={
                                    da
                                      ? 'Deaktivér adgangskodebeskyttelse permanent'
                                      : 'Permanently disable password protection'
                                  }
                                  className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#FECDD3] bg-[#FFFFFF] text-[10.5px] font-medium text-[#B42840] hover:bg-[#FFF1F2] whitespace-nowrap"
                                >
                                  <ShieldOff className="w-3 h-3" />
                                  <span>{da ? 'Fjern lås' : 'Remove lock'}</span>
                                </button>
                              </>
                            ) : locked ? (
                              <>
                                {!b.archived && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenBudget(b.id);
                                    }}
                                    title={
                                      da
                                        ? 'Lås midlertidigt op for visning — låses automatisk ved afslutning'
                                        : 'Temporarily unlock to view — auto-locks on exit'
                                    }
                                    className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[10.5px] font-medium text-[#3A4C86] hover:bg-[#F8FAFC] whitespace-nowrap"
                                  >
                                    <Unlock className="w-3 h-3" />
                                    <span>
                                      {da ? 'Lås op (midlertidigt)' : 'Unlock (temporary)'}
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onRequestRemoveBudgetLock(b)}
                                  title={
                                    da
                                      ? 'Deaktivér AES-256-GCM adgangskodebeskyttelse permanent'
                                      : 'Permanently disable AES-256-GCM password protection'
                                  }
                                  className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#FECDD3] bg-[#FFFFFF] text-[10.5px] font-medium text-[#B42840] hover:bg-[#FFF1F2] whitespace-nowrap"
                                >
                                  <ShieldOff className="w-3 h-3" />
                                  <span>{da ? 'Fjern lås' : 'Remove lock'}</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onRequestLockBudget(b)}
                                className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[10.5px] font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
                              >
                                <Lock className="w-3 h-3 text-[#64748B]" />
                                <span>{da ? 'Beskyt' : 'Protect'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenExportForBudget(b.id);
                              }}
                              className="h-6 px-2 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[10.5px] font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
                            >
                              <FileDown className="w-3 h-3 text-[#64748B]" />
                              <span>{da ? 'Eksportér' : 'Export'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 4. Local Data Backup & Reset */}
              <section className="p-4 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-[13px] font-semibold text-[#0F172A]">
                      {da ? 'Lokal data, backup & nulstilling' : 'Local data, backup & reset'}
                    </h3>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                      {da
                        ? 'Alle dine tal gemmes kun lokalt i denne browser — ingen konto, ingen sky.'
                        : 'All your figures stay stored locally in this browser — no account, no cloud.'}
                    </p>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-[#157A5B] shrink-0 mt-0.5" />
                </div>

                <div className="px-3 py-2 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between text-[11.5px] text-[#475569] tabular">
                  <span>{da ? 'Gemte lokale budgetter' : 'Stored local budgets'}</span>
                  <span className="font-semibold text-[#0F172A]">
                    {totalBudgets} ({personalBudgetCount}{' '}
                    {da ? 'Privat' : 'Personal'} · {businessBudgetCount}{' '}
                    {da ? 'Virksomhed' : 'Business'})
                  </span>
                </div>

                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  {da
                    ? 'Lokal browserlagring er bundet til dette domæne og overføres ikke automatisk mellem domæner eller enheder. Brug eksport/gendannelse (.json) i Data & Backup for at flytte budgetter.'
                    : 'Local browser storage is isolated to this domain and does not automatically transfer across domains or devices. Export and restore a .json backup in Data & Backup to move budgets.'}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDataVault();
                  }}
                  className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] flex items-center justify-between transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <HardDrive className="w-3.5 h-3.5 text-[#475569]" />
                    <span>{da ? 'Åbn Data & Backup (arkiv, backup & nulstil)' : 'Open Data & Backup (archive, backup & reset)'}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                </button>
              </section>

              {/* 4. Optional Local AI Setup */}
              <section className="p-4 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] space-y-3">
                <div>
                  <h3 className="text-[13px] font-semibold text-[#0F172A]">
                    {da ? 'Lokal AI-opsætning (Valgfri)' : 'Local AI setup (Optional)'}
                  </h3>
                  <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                    {da
                      ? 'Budgetassistenten bruger som standard hurtig lokal beregning uden download. Her kan du valgfrit aktivere en lokal sprogmodel (WebGPU eller lokal Ollama) på din egen enhed.'
                      : 'By default, the Budget Assistant uses fast local math with zero download. Optionally configure an on-device language model (WebGPU or local Ollama) here.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!hasActiveBudget}
                  onClick={() => {
                    onClose();
                    onOpenLocalAiSetup();
                  }}
                  className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] hover:bg-[#F8FAFC] disabled:opacity-50 disabled:cursor-not-allowed text-[12px] font-medium text-[#0F172A] flex items-center justify-between transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Compass className="w-3.5 h-3.5 text-[#3A4C86]" />
                    <span>
                      {hasActiveBudget
                        ? da
                          ? 'Åbn lokal AI-opsætning i Budgetassistent'
                          : 'Open local AI setup in Budget Assistant'
                        : da
                        ? 'Opret eller åbn et budget for AI-opsætning'
                        : 'Create or open a budget for AI setup'}
                    </span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                </button>
              </section>

              {/* 5. Mini Help Center */}
              {onOpenHelp && (
                <section className="p-4 rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] space-y-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <HelpCircle
                        aria-hidden="true"
                        className="w-3.5 h-3.5 text-[#0F172A] shrink-0"
                      />
                      <h3 className="text-[13px] font-semibold text-[#0F172A]">
                        {da ? 'Hjælp' : 'Help'}
                      </h3>
                    </div>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                      {da
                        ? 'Korte svar om .json-backup, 2FA, lokal AI/Ollama, domænelagring og adskilte virksomhedsbudgetter.'
                        : 'Short answers on .json backups, 2FA, local AI/Ollama, domain storage, and separated business budgets.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHelp();
                    }}
                    className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] flex items-center justify-between transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <HelpCircle className="w-3.5 h-3.5 text-[#475569]" />
                      <span>{da ? 'Åbn Hjælp' : 'Open Help'}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                  </button>
                </section>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#FFFFFF] flex items-center justify-between gap-3 text-[12px]">
              <div className="min-w-0 flex flex-col">
                <span className="text-[11px] text-[#64748B] truncate">
                  {da ? 'Gemmes automatisk lokalt' : 'Saved automatically locally'}
                </span>
                <span
                  title={BUILD_TIMESTAMP ? `Build: ${BUILD_TIMESTAMP}` : BUILD_LABEL}
                  data-build-version={BUILD_LABEL}
                  className="text-[10.5px] text-[#94A3B8] tabular truncate select-all"
                >
                  {BUILD_LABEL}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#64748B]" />
                <span>{da ? 'Tilbage' : 'Back'}</span>
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
