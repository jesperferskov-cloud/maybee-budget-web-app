import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Compass,
  FlaskConical,
  Lock,
  LogOut,
  Menu,
  Plus,
  Settings,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ActiveSection,
  BudgetMode,
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../types/budget';
import { resolveWorkspaceYear } from '../data/seedData';
import { DOMAIN_THEME } from '../utils/domainTheme';
import { getDomainLabel, getModeLabel, t } from '../utils/i18n';
import { isBudgetLocked } from '../utils/vault';
import { LocaleGlobeDropdown } from './LocaleGlobeDropdown';

interface TopNavProps {
  activeView: ActiveSection;
  language: LanguageCode;
  currency: CurrencyCode;
  budgets: WorkspaceDataset[];
  activeBudget?: WorkspaceDataset;
  testModeActive?: boolean;
  appPasscodeEnabled?: boolean;
  totpEnabled?: boolean;
  protectedSessionIds?: ReadonlySet<string>;
  onGoToOverview: () => void;
  onSelectBudget: (budgetId: string) => void;
  onCreateBudget: () => void;
  onOpenDataVault?: () => void;
  onOpenSettings?: () => void;
  onOpenSecuritySettings?: () => void;
  onLockAppNow?: () => void;
  onLogout?: () => void;
  assistantOpen?: boolean;
  assistantModeBadge?: string;
  assistantIsLlmActive?: boolean;
  onToggleAssistant?: () => void;
  compactScrolled?: boolean;
  compactBalanceSummary?: {
    label: string;
    formattedAmount: string;
    tone: 'positive' | 'negative' | 'warning' | 'neutral';
  };
  onExpandBackToTop?: () => void;
  onChangeLocaleCurrency: (lang: LanguageCode, currency: CurrencyCode) => void;
}

const MODE_ORDER: BudgetMode[] = ['personal', 'smb'];

export const TopNav: React.FC<TopNavProps> = ({
  activeView,
  language,
  currency,
  budgets,
  activeBudget,
  testModeActive = false,
  appPasscodeEnabled = false,
  totpEnabled = false,
  protectedSessionIds,
  onGoToOverview,
  onSelectBudget,
  onCreateBudget,
  onOpenDataVault,
  onOpenSettings,
  onOpenSecuritySettings,
  onLockAppNow,
  onLogout,
  assistantOpen = false,
  assistantModeBadge,
  assistantIsLlmActive = false,
  onToggleAssistant,
  compactScrolled = false,
  compactBalanceSummary,
  onExpandBackToTop,
  onChangeLocaleCurrency,
}) => {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const da = language === 'da';

  useEffect(() => {
    if (!switcherOpen && !mobileMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        switcherOpen &&
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
      if (
        mobileMenuOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(e.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSwitcherOpen(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [switcherOpen, mobileMenuOpen]);

  useEffect(() => {
    if (activeView !== 'workspace') {
      setSwitcherOpen(false);
    }
    setMobileMenuOpen(false);
  }, [activeView]);

  const activeBudgets = useMemo(
    () => budgets.filter((b) => !b.archived),
    [budgets]
  );

  const archivedBudgets = useMemo(
    () => budgets.filter((b) => Boolean(b.archived)),
    [budgets]
  );

  const groupedBudgets = useMemo(
    () =>
      MODE_ORDER.map((mode) => ({
        mode,
        items: activeBudgets.filter((b) => b.mode === mode),
      })).filter((group) => group.items.length > 0),
    [activeBudgets]
  );

  const activeTheme = activeBudget
    ? DOMAIN_THEME[activeBudget.mode]
    : DOMAIN_THEME.personal;

  const showCompactWorkspaceBar = Boolean(
    compactScrolled &&
      activeView === 'workspace' &&
      activeBudget &&
      !isBudgetLocked(activeBudget)
  );

  useEffect(() => {
    if (showCompactWorkspaceBar) {
      setSwitcherOpen(false);
      setMobileMenuOpen(false);
    }
  }, [showCompactWorkspaceBar]);

  const compactToneClass =
    compactBalanceSummary?.tone === 'negative'
      ? 'text-[#B42840]'
      : compactBalanceSummary?.tone === 'warning'
      ? 'text-[#A65F14]'
      : compactBalanceSummary?.tone === 'positive'
      ? 'text-[#157A5B]'
      : 'text-[#0F172A]';

  const securityActive = Boolean(appPasscodeEnabled || totpEnabled);
  const securityLabel = securityActive
    ? da
      ? 'Sikkerhed aktiv — Åbn sikkerhedsindstillinger'
      : 'Security active — Open security settings'
    : da
    ? 'Sikkerhed (Fra) — Klik for at aktivere sikkerhedsindstillinger'
    : 'Security (Off) — Click to enable security settings';

  const canShowAssistant = Boolean(
    activeView === 'workspace' &&
      activeBudget &&
      !isBudgetLocked(activeBudget) &&
      onToggleAssistant
  );

  return (
    <header
      className={`no-print sticky top-0 z-30 h-[52px] border-b border-[#E2E8F0] overflow-x-clip transition-colors duration-200 motion-reduce:transition-none ${
        showCompactWorkspaceBar
          ? 'bg-[#FFFFFF]/95 backdrop-blur-md'
          : 'bg-[#FFFFFF]'
      }`}
    >
      {showCompactWorkspaceBar && activeBudget ? (
        <div
          key="compact-workspace-bar"
          className="sticky-bar-enter max-w-[1440px] mx-auto px-3 sm:px-6 h-[52px] flex items-center justify-between gap-2 sm:gap-4 min-w-0"
        >
          {/* Left: Read-only domain badge + active budget title + compact key balance status */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap shrink-0 ${activeTheme.surfaceTint} ${activeTheme.border} ${activeTheme.text}`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-[1.5px] shrink-0 ${activeTheme.swatch}`}
              />
              <span>{getDomainLabel(activeBudget.domain, language)}</span>
            </span>
            <span className="text-[13px] sm:text-[13.5px] font-semibold tracking-[-0.015em] text-[#0F172A] truncate min-w-0">
              {activeBudget.workspaceName}
            </span>
            {activeBudget.isDemo && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-[#CBD5E1] bg-[#F1F5F9] text-[10px] font-medium text-[#475569] leading-none shrink-0">
                Demo
              </span>
            )}
            {compactBalanceSummary && (
              <>
                <span
                  aria-hidden="true"
                  className="hidden sm:inline text-[#CBD5E1] text-[12px] shrink-0"
                >
                  ·
                </span>
                <div className="hidden sm:flex items-baseline gap-1.5 whitespace-nowrap shrink-0 text-[12px]">
                  <span className="hidden md:inline text-[#64748B]">
                    {compactBalanceSummary.label}
                  </span>
                  <span className={`font-semibold tabular ${compactToneClass}`}>
                    {compactBalanceSummary.formattedAmount}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Right: Compact Budgetassistent trigger + Udvid */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onToggleAssistant && (
              <button
                type="button"
                onClick={onToggleAssistant}
                aria-expanded={assistantOpen}
                aria-label={da ? 'Budgetassistent' : 'Budget Assistant'}
                title={da ? 'Åbn Budgetassistent' : 'Open Budget Assistant'}
                className={`h-8 px-2 sm:px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A4C86] focus-visible:outline-offset-1 ${
                  assistantOpen
                    ? 'border-[#0F172A] bg-[#F8FAFC] text-[#0F172A]'
                    : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1]'
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-[#3A4C86] shrink-0" />
                <span className="hidden sm:inline lg:hidden">
                  {da ? 'Assistent' : 'Assistant'}
                </span>
                <span className="hidden lg:inline">
                  {da ? 'Budgetassistent' : 'Budget Assistant'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onExpandBackToTop}
              title={
                da
                  ? 'Udvid værktøjslinje og gå til toppen'
                  : 'Expand toolbar and scroll to top'
              }
              className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[12px] font-medium text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9] hover:border-[#CBD5E1] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A4C86] focus-visible:outline-offset-1"
            >
              <ArrowUp className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              <span className="hidden xs:inline sm:inline">
                {da ? 'Udvid' : 'Expand'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div
          key="expanded-top-bar"
          className="sticky-bar-enter max-w-[1440px] mx-auto px-3 sm:px-6 h-[52px] flex items-center justify-between gap-2 sm:gap-4 min-w-0"
        >
          {/* Zone 1 (Left): Brand mark (always shrink-0, never clipped) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToOverview}
              className="flex items-center gap-2 shrink-0 text-left focus-visible:outline-2 focus-visible:outline-[#3A4C86] rounded whitespace-nowrap"
            >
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
                <line x1="6" y1="7" x2="14" y2="7" stroke="#6B5E4F" strokeWidth="1.5" />
                <line x1="6" y1="10.5" x2="11.5" y2="10.5" stroke="#0F172A" strokeWidth="1.5" />
                <line x1="6" y1="14" x2="14" y2="14" stroke="#3A4C86" strokeWidth="1.5" />
              </svg>
              <span className="text-[15px] tracking-[-0.02em] whitespace-nowrap">
                <span className="font-semibold text-[#0F172A]">maybee</span>{' '}
                <span className="font-medium text-[#475569]">budget</span>
              </span>
            </button>
          </div>

          {/* Zone 2 (Center — Desktop lg+): Active budget breadcrumb/title with truncate */}
          <div className="hidden lg:flex items-center gap-3 min-w-0 flex-1">
            <span aria-hidden="true" className="h-4 w-px bg-[#E2E8F0] shrink-0" />

            {activeView === 'overview' || !activeBudget ? (
              <div
                aria-current="page"
                className="h-[52px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A] border-b-2 border-[#0F172A] whitespace-nowrap shrink-0"
              >
                <span>{t(language, 'navOverview')}</span>
                <span className="text-[11px] font-normal text-[#64748B] tabular">
                  ({activeBudgets.length})
                </span>
              </div>
            ) : (
              <nav
                aria-label={da ? 'Brødkrumme' : 'Breadcrumb'}
                className="flex items-center gap-1.5 min-w-0"
              >
                <button
                  type="button"
                  onClick={onGoToOverview}
                  className="h-8 px-2 -ml-1 inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <span>{t(language, 'navOverview')}</span>
                </button>

                <span
                  aria-hidden="true"
                  className="text-[#CBD5E1] text-[13px] select-none shrink-0"
                >
                  /
                </span>

                {/* Active Budget Dropdown Switcher */}
                <div ref={switcherRef} className="relative min-w-0">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={switcherOpen}
                    onClick={() => setSwitcherOpen((prev) => !prev)}
                    className={`h-8 px-2.5 inline-flex items-center gap-2 rounded-md border text-[13px] font-semibold text-[#0F172A] transition-colors duration-150 max-w-[260px] xl:max-w-[320px] whitespace-nowrap ${
                      switcherOpen
                        ? 'bg-[#F8FAFC] border-[#CBD5E1]'
                        : 'bg-transparent border-transparent hover:bg-[#F8FAFC] hover:border-[#E2E8F0]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-[2px] shrink-0 ${activeTheme.swatch}`}
                    />
                    <span className="truncate">{activeBudget.workspaceName}</span>
                    {activeBudget.isDemo && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-[#CBD5E1] bg-[#F1F5F9] text-[10px] font-medium text-[#475569] leading-none shrink-0">
                        Demo
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform duration-150 ${
                        switcherOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {switcherOpen && (
                    <div
                      role="menu"
                      aria-label={da ? 'Skift budget' : 'Switch budget'}
                      className="absolute left-0 top-full mt-1.5 w-[300px] sm:w-[320px] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg shadow-lg py-1.5 z-50"
                    >
                      <div className="max-h-[340px] overflow-y-auto divide-y divide-[#F1F5F9]">
                        {groupedBudgets.map(({ mode, items }) => {
                          const groupTheme = DOMAIN_THEME[mode];
                          return (
                            <div key={mode} className="py-1.5 first:pt-1 last:pb-1">
                              <div className="px-3 pb-1 flex items-center gap-1.5">
                                <span
                                  aria-hidden="true"
                                  className={`w-1.5 h-1.5 rounded-[1.5px] shrink-0 ${groupTheme.swatch}`}
                                />
                                <span
                                  className={`text-[11px] font-semibold ${groupTheme.text}`}
                                >
                                  {getModeLabel(mode, language)}
                                </span>
                              </div>

                              {items.map((budget) => {
                                const isCurrent = budget.id === activeBudget.id;
                                const locked = isBudgetLocked(budget);
                                const isProtectedSession = Boolean(
                                  protectedSessionIds?.has(budget.id)
                                );
                                return (
                                  <button
                                    key={budget.id}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={isCurrent}
                                    onClick={() => {
                                      onSelectBudget(budget.id);
                                      setSwitcherOpen(false);
                                    }}
                                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2.5 transition-colors duration-150 ${
                                      isCurrent
                                        ? `${groupTheme.surfaceTint}`
                                        : 'hover:bg-[#F8FAFC]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A] truncate">
                                        <span className="truncate">
                                          {budget.workspaceName}
                                        </span>
                                        {(locked || isProtectedSession) && (
                                          <Lock
                                            className={`w-3 h-3 shrink-0 ${
                                              isProtectedSession
                                                ? 'text-[#157A5B]'
                                                : 'text-[#3A4C86]'
                                            }`}
                                          />
                                        )}
                                      </div>
                                      <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                                        {budget.entitySubtitle}
                                      </div>
                                    </div>
                                    {isCurrent && (
                                      <Check
                                        className={`w-3.5 h-3.5 shrink-0 ${groupTheme.text}`}
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}

                        {archivedBudgets.length > 0 && (
                          <div className="py-1.5">
                            <div className="px-3 pb-1 flex items-center gap-1.5 text-[#64748B]">
                              <Archive className="w-3 h-3 shrink-0" />
                              <span className="text-[11px] font-semibold">
                                {da
                                  ? `Arkiverede (${archivedBudgets.length})`
                                  : `Archived (${archivedBudgets.length})`}
                              </span>
                            </div>
                            {archivedBudgets.map((budget) => {
                              const locked = isBudgetLocked(budget);
                              const yr = budget.lockedYear ?? resolveWorkspaceYear(budget);
                              return (
                                <button
                                  key={budget.id}
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setSwitcherOpen(false);
                                    onGoToOverview();
                                  }}
                                  className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-[#F8FAFC] transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#475569] truncate">
                                      <span className="truncate">
                                        {budget.workspaceName}
                                      </span>
                                      {locked && (
                                        <Lock className="w-3 h-3 text-[#3A4C86] shrink-0" />
                                      )}
                                    </div>
                                    <div className="text-[10.5px] text-[#94A3B8] truncate tabular">
                                      {getModeLabel(budget.mode, language)} · {yr}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="mt-1 pt-1.5 border-t border-[#E2E8F0] px-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setSwitcherOpen(false);
                            onCreateBudget();
                          }}
                          className="w-full h-8 px-2.5 rounded-md inline-flex items-center gap-2 text-[12px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#475569]" />
                          <span>{t(language, 'newBudget')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </nav>
            )}
          </div>

          {/* Zone 3 (Right): Compact controls on Mobile/Tablet + full controls on Desktop */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canShowAssistant && (
              <>
                <button
                  type="button"
                  onClick={onToggleAssistant}
                  aria-expanded={assistantOpen}
                  aria-label={da ? 'Budgetassistent' : 'Budget Assistant'}
                  title={
                    da
                      ? 'Åbn eller skjul Budgetassistent'
                      : 'Open or close Budget Assistant'
                  }
                  className={`h-8 px-2 sm:px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A4C86] focus-visible:outline-offset-1 ${
                    assistantOpen
                      ? 'border-[#0F172A] bg-[#F8FAFC] text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1]'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 text-[#3A4C86] shrink-0" />
                  <span className="hidden sm:inline lg:hidden">
                    {da ? 'Assistent' : 'Assistant'}
                  </span>
                  <span className="hidden lg:inline">
                    {da ? 'Budgetassistent' : 'Assistant'}
                  </span>
                  <span
                    className={`hidden xl:inline-flex items-center px-1.5 py-0.5 rounded border text-[10.5px] font-medium leading-none ${
                      assistantIsLlmActive
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                    }`}
                  >
                    {assistantModeBadge || 'Standard'}
                  </span>
                </button>
                <span
                  aria-hidden="true"
                  className="hidden lg:inline-block h-4 w-px bg-[#E2E8F0] shrink-0"
                />
              </>
            )}

            {/* Desktop-only inline preferences & security controls (lg+) */}
            <div className="hidden lg:flex items-center gap-2 shrink-0">
              {testModeActive && (
                <button
                  type="button"
                  onClick={onOpenDataVault}
                  title={
                    da
                      ? 'Åbn Data & Backup for at nulstille testdata'
                      : 'Open Data & Backup to reset test data'
                  }
                  className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E5CFA8] bg-[#FEF9EE] text-[11px] font-medium text-[#854D0E] hover:bg-[#FDF1D6] transition-colors whitespace-nowrap shrink-0"
                >
                  <FlaskConical className="w-3 h-3 shrink-0" />
                  <span>{da ? 'Testtilstand' : 'Test mode'}</span>
                </button>
              )}

              {/* Minimalist Globe Language & Currency Dropdown */}
              <LocaleGlobeDropdown
                language={language}
                currency={currency}
                onSelectLocaleCurrency={onChangeLocaleCurrency}
                size="sm"
                align="right"
              />

              {onOpenSecuritySettings && (
                <button
                  type="button"
                  onClick={onOpenSecuritySettings}
                  title={securityLabel}
                  aria-label={securityLabel}
                  className={`h-7 w-7 inline-flex items-center justify-center rounded-md border transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A4C86] focus-visible:outline-offset-1 ${
                    securityActive
                      ? 'border-[#B8D8CC] bg-[#F4FBF8] text-[#157A5B] hover:bg-[#EAF6F1]'
                      : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#64748B] hover:border-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#475569]'
                  }`}
                >
                  {securityActive ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
              )}

              {appPasscodeEnabled && onLockAppNow && (
                <button
                  type="button"
                  onClick={onLockAppNow}
                  title={da ? 'Lås app nu' : 'Lock app now'}
                  aria-label={da ? 'Lås app nu' : 'Lock app now'}
                  className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[11.5px] font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                  <span>{da ? 'Lås app' : 'Lock app'}</span>
                </button>
              )}

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  title={da ? 'Indstillinger' : 'Settings'}
                  aria-label={da ? 'Indstillinger' : 'Settings'}
                  className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[11.5px] font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A4C86] focus-visible:ring-offset-1"
                >
                  <Settings className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <span>{da ? 'Indstillinger' : 'Settings'}</span>
                </button>
              )}

              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title={da ? 'Afslut og lås session' : 'Log out and lock session'}
                  aria-label={da ? 'Afslut og lås session' : 'Log out and lock session'}
                  className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[11.5px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A4C86] focus-visible:ring-offset-1"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <span>{da ? 'Afslut' : 'Log out'}</span>
                </button>
              )}
            </div>

            {/* Mobile & Tablet (< lg): Minimalist Globe Dropdown + Menu trigger */}
            <div className="lg:hidden shrink-0">
              <LocaleGlobeDropdown
                language={language}
                currency={currency}
                onSelectLocaleCurrency={onChangeLocaleCurrency}
                size="md"
                align="right"
              />
            </div>

            <div ref={mobileMenuRef} className="relative lg:hidden shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={mobileMenuOpen}
                aria-label={da ? 'Menu og indstillinger' : 'Menu and settings'}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#3A4C86] focus-visible:outline-offset-1 ${
                  mobileMenuOpen
                    ? 'border-[#0F172A] bg-[#F8FAFC] text-[#0F172A]'
                    : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1]'
                }`}
              >
                {mobileMenuOpen ? (
                  <X className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                ) : (
                  <Menu className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                )}
                <span>{da ? 'Menu' : 'Menu'}</span>
                {securityActive && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#157A5B] shrink-0"
                  />
                )}
              </button>

              {mobileMenuOpen && (
                <div
                  role="dialog"
                  aria-label={da ? 'Navigation og indstillinger' : 'Navigation and settings'}
                  className="absolute right-0 top-full mt-1.5 w-[285px] sm:w-[310px] max-w-[calc(100vw-24px)] bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg shadow-lg p-3 z-50 space-y-3"
                >
                  {/* Workspace navigation & budget switcher on Mobile/Tablet */}
                  {activeView === 'workspace' && activeBudget && (
                    <div className="pb-2.5 border-b border-[#E2E8F0] space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onGoToOverview();
                        }}
                        className="w-full h-8 px-2.5 inline-flex items-center justify-between gap-2 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <ArrowLeft className="w-3.5 h-3.5 text-[#64748B]" />
                          <span>{t(language, 'navOverview')}</span>
                        </span>
                        <span className="text-[11px] text-[#64748B] tabular">
                          ({activeBudgets.length})
                        </span>
                      </button>

                      <div className="px-1">
                        <div className="text-[10.5px] font-medium text-[#64748B]">
                          {da ? 'Aktivt budget' : 'Active budget'}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A] min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-[2px] shrink-0 ${activeTheme.swatch}`}
                          />
                          <span className="truncate">{activeBudget.workspaceName}</span>
                        </div>
                      </div>

                      {activeBudgets.length > 1 && (
                        <div className="max-h-[150px] overflow-y-auto divide-y divide-[#F1F5F9] rounded-md border border-[#E2E8F0] bg-[#FFFFFF]">
                          {activeBudgets.map((b) => {
                            const isCurrent = b.id === activeBudget.id;
                            const bTheme = DOMAIN_THEME[b.mode];
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => {
                                  onSelectBudget(b.id);
                                  setMobileMenuOpen(false);
                                }}
                                className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-[12px] ${
                                  isCurrent
                                    ? `${bTheme.surfaceTint} font-semibold text-[#0F172A]`
                                    : 'text-[#334155] hover:bg-[#F8FAFC]'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className={`w-1.5 h-1.5 rounded-[1.5px] shrink-0 ${bTheme.swatch}`}
                                  />
                                  <span className="truncate">{b.workspaceName}</span>
                                </span>
                                {isCurrent && (
                                  <Check className={`w-3.5 h-3.5 shrink-0 ${bTheme.text}`} />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Security, Test mode & Settings actions */}
                  <div className="space-y-1.5">
                    {testModeActive && onOpenDataVault && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenDataVault();
                        }}
                        className="w-full h-8 px-2.5 inline-flex items-center justify-between gap-2 rounded-md border border-[#E5CFA8] bg-[#FEF9EE] text-[12px] font-medium text-[#854D0E] hover:bg-[#FDF1D6] whitespace-nowrap"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                          <span>{da ? 'Testtilstand aktiv' : 'Test mode active'}</span>
                        </span>
                      </button>
                    )}

                    {onOpenSecuritySettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenSecuritySettings();
                        }}
                        className="w-full h-8 px-2.5 inline-flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {securityActive ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#157A5B] shrink-0" />
                          ) : (
                            <Shield className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                          )}
                          <span>{da ? 'Sikkerhed & lås' : 'Security & lock'}</span>
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            securityActive ? 'text-[#157A5B]' : 'text-[#64748B]'
                          }`}
                        >
                          {securityActive
                            ? da
                              ? 'Aktiv'
                              : 'Active'
                            : da
                            ? 'Fra'
                            : 'Off'}
                        </span>
                      </button>
                    )}

                    {appPasscodeEnabled && onLockAppNow && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onLockAppNow();
                        }}
                        className="w-full h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[12px] font-medium text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] whitespace-nowrap"
                      >
                        <Lock className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                        <span>{da ? 'Lås app nu' : 'Lock app now'}</span>
                      </button>
                    )}

                    {onOpenSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onOpenSettings();
                        }}
                        className="w-full h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] whitespace-nowrap"
                      >
                        <Settings className="w-3.5 h-3.5 shrink-0" />
                        <span>{da ? 'Åbn indstillinger' : 'Open settings'}</span>
                      </button>
                    )}

                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onLogout();
                        }}
                        title={da ? 'Afslut og lås session' : 'Log out and lock session'}
                        aria-label={da ? 'Afslut og lås session' : 'Log out and lock session'}
                        className="w-full h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A4C86] focus-visible:ring-offset-1"
                      >
                        <LogOut className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                        <span>{da ? 'Afslut' : 'Log out'}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
