import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Archive,
  ArrowRight,
  Blocks,
  Check,
  Copy,
  FileDown,
  HardDrive,
  HelpCircle,
  Layers,
  LayoutGrid,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AmbientAssistantStrip } from './components/AmbientAssistantStrip';
import { AppLockScreen } from './components/AppLockScreen';
import { BankAdvisorPrintReport } from './components/BankAdvisorPrintReport';
import { BudgetBuilderFlow } from './components/BudgetBuilderFlow';
import { BudgetOnboardingChoice } from './components/BudgetOnboardingChoice';
import { LogoutLandingView } from './components/LogoutLandingView';
import {
  BUILT_IN_MODULE_PRESETS,
  BuiltInModuleWorkspacePreset,
  ModuleWorkspaceBar,
} from './components/ModuleWorkspaceBar';
import { OverviewView } from './components/OverviewView';
import { StartupBudgetView } from './components/StartupBudgetView';
import { TopNav } from './components/TopNav';
import { AddModuleDrawer } from './components/modals/AddModuleDrawer';
import {
  AnnualEntryModal,
  EntryEditorKind,
} from './components/modals/AnnualEntryModal';
import { BudgetFormModal } from './components/modals/BudgetFormModal';
import { BudgetPasswordModal } from './components/modals/BudgetPasswordModal';
import { DataVaultModal } from './components/modals/DataVaultModal';
import { ExportBudgetModal } from './components/modals/ExportBudgetModal';
import { ImportCsvModal } from './components/modals/ImportCsvModal';
import { LocalAnalystDrawer } from './components/modals/LocalAnalystDrawer';
import {
  SecurityModalAction,
  SecuritySetupModal,
} from './components/modals/SecuritySetupModal';
import {
  HelpCenterDrawer,
  HelpSettingsSectionTarget,
} from './components/modals/HelpCenterDrawer';
import { SettingsDrawer } from './components/modals/SettingsDrawer';
import { AnnualMatrixWidget } from './components/widgets/AnnualMatrixWidget';
import { ApArSummaryWidget } from './components/widgets/ApArSummaryWidget';
import { BudgetAllocationWidget } from './components/widgets/BudgetAllocationWidget';
import { CashflowChartWidget } from './components/widgets/CashflowChartWidget';
import { CustomBucketWidget } from './components/widgets/CustomBucketWidget';
import { DepartmentCostsWidget } from './components/widgets/DepartmentCostsWidget';
import { KpiStripWidget } from './components/widgets/KpiStripWidget';
import { PayrollWidget } from './components/widgets/PayrollWidget';
import { PnlStatementWidget } from './components/widgets/PnlStatementWidget';
import { QuarterlyProjectionWidget } from './components/widgets/QuarterlyProjectionWidget';
import { RunwaySimulatorWidget } from './components/widgets/RunwaySimulatorWidget';
import { SavingsGoalsWidget } from './components/widgets/SavingsGoalsWidget';
import { SubscriptionAuditWidget } from './components/widgets/SubscriptionAuditWidget';
import { TransactionsWidget } from './components/widgets/TransactionsWidget';
import { TransferAdvisorWidget } from './components/widgets/TransferAdvisorWidget';
import { VatReserveWidget } from './components/widgets/VatReserveWidget';
import { WidgetFrame } from './components/widgets/WidgetFrame';
import {
  getLocalizedModuleGuide,
  getModuleDefinition,
} from './data/moduleRegistry';
import {
  createBudgetTemplate,
  createDefaultStartupBudget,
  createPracticeTestPersonalBudget,
  createZeroedBudgetCopy,
  getDefaultModulesForMode,
  isBudgetCompletelyEmpty,
  parseBudgetYear,
  resolveWorkspacePeriodLabel,
  resolveWorkspaceYear,
} from './data/seedData';
import { createDemoBudgetWorkspace } from './data/demoBudget';
import { BUILD_LABEL, BUILD_TIMESTAMP } from './utils/buildInfo';
import {
  ActiveSection,
  AnnualBudgetLineItem,
  ApArItem,
  BudgetGroup,
  BudgetMode,
  BuilderStep,
  BuilderViewMode,
  BuiltInModuleId,
  BusinessSubType,
  CurrencyCode,
  DepartmentBudget,
  ExperienceLevel,
  GridSpan,
  InitialBusinessFundingInput,
  LanguageCode,
  LedgerState,
  LoanAmortizationType,
  LoanRepaymentCadence,
  MatrixGroupingMode,
  MatrixViewMode,
  ModulePlacement,
  PayrollEntry,
  PnlAdjustments,
  RecurringSubscription,
  SavedModulePreset,
  SavingsGoal,
  StartupBudgetData,
  StartupCostItem,
  Transaction,
  TransactionStatus,
  WorkspaceCanvasView,
  WorkspaceDataset,
} from './types/budget';
import { computeWorkspaceAnnualSummary } from './utils/annualCalculations';
import {
  computeVatBreakdown,
  computeWorkspaceMetrics,
  getLinkedAnnualItemId,
  getStartupLiquidityReserveDkk,
  isVatAndTaxEnabled,
  resolveStartupBankLoanDkk,
  resolveStartupCreditLineDkk,
  resolveStartupGrantsOrInvestorDkk,
  resolveStartupLoanOriginationFeeDkk,
  round2,
} from './utils/calculations';
import { ImportedCsvLineItem } from './utils/csv';
import { DOMAIN_THEME } from './utils/domainTheme';
import { formatMoney, formatTimeHHMM } from './utils/format';
import { getBusinessSubTypeLabel, getDomainLabel, t } from './utils/i18n';
import { computeLearningProgress } from './utils/learningProgress';
import {
  AnalystProposal,
  applyAnalystProposalsToWorkspace,
} from './utils/localAnalystEngine';
import {
  AppSecurityConfig,
  clearAppSecurityConfig,
  InactivityTimeoutMinutes,
  loadAppSecurityConfig,
  saveAppSecurityConfig,
} from './utils/appSecurity';
import {
  getPartitionBudgets,
  loadLedgerState,
  saveLedgerState,
  StoragePartition,
  wipeAllLocalData,
  wipePartitionLocalData,
} from './utils/storage';
import {
  isBudgetLocked,
  lockBudgetWithPassword,
  reEncryptBudgetWithSession,
  RestoredVaultData,
  UnlockedBudgetSession,
  unlockBudgetSessionWithPassword,
  unlockBudgetWithPassword,
} from './utils/vault';
import {
  applyThemeToDocument,
  loadThemePreference,
  persistAndApplyTheme,
  ResolvedTheme,
  subscribeSystemThemeChange,
  ThemePreference,
} from './utils/theme';

const STATUS_CYCLE_PERSONAL: TransactionStatus[] = ['cleared', 'scheduled'];
const STATUS_CYCLE_BUSINESS: TransactionStatus[] = [
  'cleared',
  'invoiced',
  'overdue',
  'scheduled',
];
const APAR_STATUS_CYCLE: ApArItem['status'][] = ['open', 'overdue', 'paid'];

const LANDING_PAGE_URL =
  typeof import.meta.env.VITE_LANDING_URL === 'string' &&
  import.meta.env.VITE_LANDING_URL.trim().length > 0
    ? import.meta.env.VITE_LANDING_URL.trim()
    : undefined;

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function App() {
  const [state, setState] = useState<LedgerState>(() => loadLedgerState());
  const [themePreference, setThemePreference] = useState<ThemePreference>(() =>
    loadThemePreference()
  );
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    applyThemeToDocument(loadThemePreference())
  );
  const [securityConfig, setSecurityConfig] = useState<AppSecurityConfig>(() =>
    loadAppSecurityConfig()
  );
  const [isAppLocked, setIsAppLocked] = useState<boolean>(
    () => loadAppSecurityConfig().passcodeEnabled
  );
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(false);
  const [appLockReason, setAppLockReason] = useState<
    'startup' | 'manual' | 'inactivity' | 'tab_hidden'
  >('startup');
  const [securityModalAction, setSecurityModalAction] =
    useState<SecurityModalAction | null>(null);

  // In-memory only session keys & encrypted shadows for unlocked password-protected budgets.
  // Plaintext protected budgets are NEVER written to localStorage/IndexedDB.
  const unlockedSessionsRef = useRef<Map<string, UnlockedBudgetSession>>(new Map());
  const encryptedShadowsRef = useRef<Map<string, WorkspaceDataset>>(new Map());
  const [protectedSessionIds, setProtectedSessionIds] = useState<Set<string>>(
    () => new Set()
  );

  const [importOpen, setImportOpen] = useState(false);
  const [addModuleOpen, setAddModuleOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [securityFocusToken, setSecurityFocusToken] = useState(0);
  const [settingsFocusRequest, setSettingsFocusRequest] = useState<{
    section: HelpSettingsSectionTarget;
    token: number;
  } | null>(null);
  const [analystOpen, setAnalystOpen] = useState(false);
  const [isWorkspaceHeaderCompact, setIsWorkspaceHeaderCompact] = useState(false);
  const [analystSettingsTrigger, setAnalystSettingsTrigger] = useState(0);
  const [assistantStatus, setAssistantStatus] = useState<{
    modeBadge: string;
    isLlmActive: boolean;
  }>({ modeBadge: 'Standard', isLlmActive: false });
  const [pendingAnalystPrompt, setPendingAnalystPrompt] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const [analystUndoSnapshot, setAnalystUndoSnapshot] =
    useState<WorkspaceDataset | null>(null);
  const [confirmDeleteActive, setConfirmDeleteActive] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [guidedReturnTarget, setGuidedReturnTarget] = useState<'choice' | 'full'>('choice');
  const skipNextSaveRef = useRef(false);
  const didMountRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<LedgerState>(state);
  latestStateRef.current = state;
  const securityConfigRef = useRef<AppSecurityConfig>(securityConfig);
  securityConfigRef.current = securityConfig;
  const isAppLockedRef = useRef<boolean>(isAppLocked);
  isAppLockedRef.current = isAppLocked;
  const isLoggedOutRef = useRef<boolean>(isLoggedOut);
  isLoggedOutRef.current = isLoggedOut;
  const securityModalActionRef = useRef<SecurityModalAction | null>(securityModalAction);
  securityModalActionRef.current = securityModalAction;
  const moduleWorkspaceTopRef = useRef<HTMLDivElement | null>(null);
  const pendingModuleScrollRef = useRef(false);
  const prevWorkspaceCanvasViewRef = useRef<WorkspaceCanvasView>('matrix');

  // Create / Rename Budget Modal state
  const [budgetModal, setBudgetModal] = useState<{
    open: boolean;
    mode: 'create' | 'rename';
    targetBudget?: WorkspaceDataset;
    initialBudgetMode?: BudgetMode;
  }>({ open: false, mode: 'create' });

  // Manual Income / Expense / Savings Annual Entry Modal state
  const [annualEntryModal, setAnnualEntryModal] = useState<{
    open: boolean;
    initialType: EntryEditorKind;
    editingItem: AnnualBudgetLineItem | null;
    sourceTransactionId?: string | null;
  }>({ open: false, initialType: 'expense', editingItem: null, sourceTransactionId: null });

  // Unified Export Budget Modal & Dedicated Print Job state
  const [exportModal, setExportModal] = useState<{
    open: boolean;
    budgetId?: string;
  }>({ open: false });

  const [printJob, setPrintJob] = useState<{
    workspace: WorkspaceDataset;
    includeTransactions: boolean;
  } | null>(null);
  const printJobRef = useRef(printJob);
  printJobRef.current = printJob;

  // Per-budget Password Protection Modal state
  const [passwordModal, setPasswordModal] = useState<{
    open: boolean;
    mode: 'lock' | 'unlock' | 'remove-lock';
    budget: WorkspaceDataset | null;
    afterUnlock?:
      | { action: 'open'; subType?: BusinessSubType }
      | { action: 'restore' };
    purposeHint?: string;
    allowPermanentRemove?: boolean;
  }>({ open: false, mode: 'lock', budget: null });

  // Drag-and-drop canvas state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    instanceId: string;
    position: 'before' | 'after';
  } | null>(null);
  const [overEndZone, setOverEndZone] = useState(false);

  const syncProtectedSessionIds = () => {
    setProtectedSessionIds(new Set(unlockedSessionsRef.current.keys()));
  };

  /**
   * Produces a storage-safe LedgerState where any currently-unlocked password-protected
   * budget is substituted with its latest AES-256-GCM encrypted shadow copy.
   */
  const buildEncryptedStateForStorage = (rawState: LedgerState): LedgerState => {
    if (unlockedSessionsRef.current.size === 0) return rawState;
    const encryptedBudgets = rawState.budgets.map((b) => {
      if (unlockedSessionsRef.current.has(b.id) && !isBudgetLocked(b)) {
        const shadow = encryptedShadowsRef.current.get(b.id);
        if (shadow) return shadow;
      }
      return b;
    });
    const activeIsProtected = unlockedSessionsRef.current.has(rawState.activeBudgetId);
    return {
      ...rawState,
      budgets: encryptedBudgets,
      activeView: activeIsProtected ? 'overview' : rawState.activeView,
    };
  };

  /**
   * Refreshes AES-256-GCM encrypted shadow copies for all currently-unlocked protected
   * budgets and persists ONLY encrypted payloads to localStorage + IndexedDB.
   */
  const persistLedgerStateSafe = async (rawState: LedgerState): Promise<void> => {
    const activeSessions = Array.from(unlockedSessionsRef.current.entries());
    if (activeSessions.length > 0) {
      await Promise.all(
        activeSessions.map(async ([budgetId, session]) => {
          const current = rawState.budgets.find((b) => b.id === budgetId);
          if (current && !isBudgetLocked(current)) {
            try {
              const freshEncrypted = await reEncryptBudgetWithSession(current, session);
              if (unlockedSessionsRef.current.has(budgetId)) {
                encryptedShadowsRef.current.set(budgetId, freshEncrypted);
              }
            } catch {
              // Keep prior encrypted shadow if re-encryption fails unexpectedly
            }
          }
        })
      );
    }
    saveLedgerState(buildEncryptedStateForStorage(rawState));
  };

  /**
   * Immediately re-locks one or all currently-unlocked password-protected budgets,
   * clears their in-memory AES-GCM keys, wipes plaintext fields from React state,
   * and persists the re-encrypted budgets to local storage.
   */
  const relockProtectedBudgets = async (options?: {
    budgetIds?: string[];
    returnToOverview?: boolean;
    toast?: string;
  }): Promise<void> => {
    const candidateIds = options?.budgetIds
      ? options.budgetIds.filter((id) => unlockedSessionsRef.current.has(id))
      : Array.from(unlockedSessionsRef.current.keys());

    if (candidateIds.length === 0) return;

    // Synchronously capture and remove sessions first so no further action can reuse them
    const capturedSessions = new Map<string, UnlockedBudgetSession>();
    for (const id of candidateIds) {
      const s = unlockedSessionsRef.current.get(id);
      if (s) capturedSessions.set(id, s);
      unlockedSessionsRef.current.delete(id);
    }
    syncProtectedSessionIds();

    const currentSnapshot = latestStateRef.current;
    const lockedReplacements = new Map<string, WorkspaceDataset>();

    await Promise.all(
      candidateIds.map(async (id) => {
        const liveBudget = currentSnapshot.budgets.find((b) => b.id === id);
        const session = capturedSessions.get(id);
        const fallbackShadow = encryptedShadowsRef.current.get(id);
        encryptedShadowsRef.current.delete(id);

        if (liveBudget && !isBudgetLocked(liveBudget) && session) {
          try {
            const reEncrypted = await reEncryptBudgetWithSession(liveBudget, session);
            lockedReplacements.set(id, reEncrypted);
            return;
          } catch {
            if (fallbackShadow) {
              lockedReplacements.set(id, fallbackShadow);
              return;
            }
          }
        } else if (fallbackShadow) {
          lockedReplacements.set(id, fallbackShadow);
        }
      })
    );

    if (lockedReplacements.size === 0) return;

    // Close workspace modals that may reference decrypted data from the locked budget
    if (lockedReplacements.has(latestStateRef.current.activeBudgetId)) {
      setAnalystOpen(false);
      setAnalystUndoSnapshot(null);
      setImportOpen(false);
      setAddModuleOpen(false);
      setAnnualEntryModal((prev) => ({
        ...prev,
        open: false,
        editingItem: null,
        sourceTransactionId: null,
      }));
      setConfirmDeleteActive(false);
    }

    const nowIso = new Date().toISOString();
    setState((prev) => {
      const updatedBudgets = prev.budgets.map(
        (b) => lockedReplacements.get(b.id) ?? b
      );
      const lockedActive = lockedReplacements.has(prev.activeBudgetId);
      const nextState: LedgerState = {
        ...prev,
        budgets: updatedBudgets,
        activeView:
          options?.returnToOverview || lockedActive ? 'overview' : prev.activeView,
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
      };
      skipNextSaveRef.current = true;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      saveLedgerState(buildEncryptedStateForStorage(nextState));
      setSaveStatus('saved');
      return nextState;
    });

    if (options?.toast) {
      setToastMessage(options.toast);
    }
  };

  const relockProtectedBudgetsRef = useRef(relockProtectedBudgets);
  relockProtectedBudgetsRef.current = relockProtectedBudgets;

  // Auto-save locally (localStorage + IndexedDB mirror) on every state mutation
  useEffect(() => {
    document.documentElement.lang = state.language;
    document.title =
      state.language === 'da'
        ? 'maybee budget — Lokal-først budget & scenarieplanlægning'
        : 'maybee budget — Local-First Budget & Scenario Workspace';
  }, [state.language]);

  useEffect(() => {
    setResolvedTheme(applyThemeToDocument(themePreference));
    if (themePreference !== 'system') return;
    return subscribeSystemThemeChange(() => {
      setResolvedTheme(applyThemeToDocument('system'));
    });
  }, [themePreference]);

  const handleChangeTheme = (next: ThemePreference) => {
    setThemePreference(next);
    setResolvedTheme(persistAndApplyTheme(next));
  };

  const handleToggleQuickTheme = () => {
    handleChangeTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  // Debounced (300ms) local auto-save to localStorage + IndexedDB mirror (always encrypted at rest)
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setSaveStatus('saved');
      return;
    }

    setSaveStatus('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistLedgerStateSafe(latestStateRef.current).finally(() => {
        setSaveStatus('saved');
      });
    }, 300);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [state]);

  // Clears transient UI drawers, modals, and decrypted in-memory snapshots upon locking
  const clearTransientSessionState = () => {
    setSettingsOpen(false);
    setHelpOpen(false);
    setVaultOpen(false);
    setExportModal({ open: false });
    setAnalystOpen(false);
    setAnalystUndoSnapshot(null);
    setPendingAnalystPrompt(null);
    setImportOpen(false);
    setAddModuleOpen(false);
    setPasswordModal({ open: false, mode: 'lock', budget: null });
    setAnnualEntryModal((prev) => ({
      ...prev,
      open: false,
      editingItem: null,
      sourceTransactionId: null,
    }));
    setBudgetModal({ open: false, mode: 'create' });
    setConfirmDeleteActive(false);
  };

  const clearTransientSessionStateRef = useRef(clearTransientSessionState);
  clearTransientSessionStateRef.current = clearTransientSessionState;

  // Flush any pending 300ms save before tab close, and auto-lock protected budgets + app lock on tab hide
  useEffect(() => {
    const flushEncryptedSync = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      saveLedgerState(buildEncryptedStateForStorage(latestStateRef.current));
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushEncryptedSync();
        if (
          securityConfigRef.current.autoLockOnTabHide &&
          !printJobRef.current
        ) {
          const isDa = latestStateRef.current.language === 'da';
          if (unlockedSessionsRef.current.size > 0) {
            void relockProtectedBudgetsRef.current({
              returnToOverview: true,
              toast: securityConfigRef.current.passcodeEnabled
                ? undefined
                : isDa
                ? 'Adgangskodebeskyttet budget blev automatisk låst ved faneskift.'
                : 'Password-protected budget was automatically locked when the tab was hidden.',
            });
          }
          if (
            securityConfigRef.current.passcodeEnabled &&
            !isAppLockedRef.current &&
            !isLoggedOutRef.current &&
            securityModalActionRef.current === null
          ) {
            clearTransientSessionStateRef.current();
            setToastMessage(null);
            setAppLockReason('tab_hidden');
            setIsAppLocked(true);
          }
        }
      }
    };
    window.addEventListener('beforeunload', flushEncryptedSync);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushEncryptedSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Defensive invariant: if user is not viewing a protected budget in the workspace, re-lock it immediately
  useEffect(() => {
    if (unlockedSessionsRef.current.size === 0) return;
    if (state.activeView !== 'workspace') {
      void relockProtectedBudgetsRef.current({ returnToOverview: true });
      return;
    }
    const staleIds = Array.from(unlockedSessionsRef.current.keys()).filter(
      (id) => id !== state.activeBudgetId
    );
    if (staleIds.length > 0) {
      void relockProtectedBudgetsRef.current({ budgetIds: staleIds });
    }
  }, [state.activeView, state.activeBudgetId]);

  // Configurable inactivity auto-lock for unlocked protected budgets (and optional app passcode lock)
  useEffect(() => {
    const timeoutMinutes = securityConfig.inactivityTimeoutMinutes;
    const hasAnythingToLock =
      !isLoggedOut &&
      (protectedSessionIds.size > 0 ||
        (securityConfig.passcodeEnabled && !isAppLocked));

    if (timeoutMinutes <= 0 || !hasAnythingToLock) return;

    const timeoutMs = timeoutMinutes * 60 * 1000;
    let timerId: number | null = null;

    const triggerInactivityLock = () => {
      if (printJobRef.current || isLoggedOutRef.current) return;
      const isDa = latestStateRef.current.language === 'da';

      if (unlockedSessionsRef.current.size > 0) {
        void relockProtectedBudgetsRef.current({
          returnToOverview: true,
          toast: isDa
            ? `Beskyttet budget blev automatisk låst efter ${timeoutMinutes} min. inaktivitet.`
            : `Protected budget was automatically locked after ${timeoutMinutes} min of inactivity.`,
        });
      }

      if (
        securityConfigRef.current.passcodeEnabled &&
        !isAppLockedRef.current &&
        securityModalActionRef.current === null
      ) {
        clearTransientSessionStateRef.current();
        setToastMessage(null);
        setAppLockReason('inactivity');
        setIsAppLocked(true);
      }
    };

    const resetTimer = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(triggerInactivityLock, timeoutMs);
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'wheel',
      'touchstart',
    ];
    activityEvents.forEach((ev) =>
      window.addEventListener(ev, resetTimer, { passive: true })
    );
    resetTimer();

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      activityEvents.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [
    securityConfig.inactivityTimeoutMinutes,
    securityConfig.passcodeEnabled,
    protectedSessionIds.size,
    isAppLocked,
    isLoggedOut,
  ]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 1800);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintJob(null);
      document.title =
        state.language === 'da'
          ? 'maybee budget — Lokal-først budget & scenarieplanlægning'
          : 'maybee budget — Local-First Budget & Scenario Workspace';
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, [state.language]);

  const activeWorkspace: WorkspaceDataset | undefined = useMemo(
    () =>
      state.budgets.find((b) => b.id === state.activeBudgetId) ??
      state.budgets.find((b) => !b.archived && !isBudgetLocked(b)) ??
      state.budgets.find((b) => !b.archived) ??
      state.budgets[0],
    [state.budgets, state.activeBudgetId]
  );

  const metrics = useMemo(
    () => (activeWorkspace ? computeWorkspaceMetrics(activeWorkspace) : null),
    [activeWorkspace]
  );

  // Strict zero-leakage isolation: reset all transient workspace UI/undo/modal state on budget switch
  useEffect(() => {
    setAnalystUndoSnapshot(null);
    setPendingAnalystPrompt(null);
    setConfirmDeleteActive(false);
    setDraggingId(null);
    setDropTarget(null);
    setOverEndZone(false);
    setAnnualEntryModal({
      open: false,
      initialType: 'expense',
      editingItem: null,
      sourceTransactionId: null,
    });
  }, [activeWorkspace?.id]);

  const learningProgress = useMemo(() => computeLearningProgress(state), [state]);

  const lang = state.language;
  const da = lang === 'da';

  // One-time notification when Virksomhed unlocks automatically through Privat practice
  useEffect(() => {
    if (
      learningProgress.unlockedReason === 'practice' &&
      !state.businessAutoUnlockNotified
    ) {
      setState((prev) =>
        prev.businessAutoUnlockNotified
          ? prev
          : { ...prev, businessAutoUnlockNotified: true }
      );
      setToastMessage(
        da
          ? 'Virksomhed er nu låst op gennem praksis — du kan nu også oprette Etablerings- og Driftsbudgetter.'
          : 'Business is now unlocked through practice — you can now also create Startup and Operating budgets.'
      );
    }
  }, [learningProgress.unlockedReason, state.businessAutoUnlockNotified, da]);

  const markScenarioTested = () => {
    setState((prev) =>
      prev.hasTestedScenario ? prev : { ...prev, hasTestedScenario: true }
    );
  };

  const handleUnlockBusinessByBypass = (openCreateBusinessModal = false) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      experienceLevel: 'experienced',
      businessModeEnabled: true,
      businessUnlockedByBypass: true,
      businessAutoUnlockNotified: true,
      lastSavedAt: nowIso,
    }));
    setToastMessage(
      da
        ? 'Virksomhed er åbnet — Privat og Virksomhed holdes helt adskilt lokalt.'
        : 'Business is now open — Personal and Business stay fully separated locally.'
    );
    if (openCreateBusinessModal) {
      setBudgetModal({ open: true, mode: 'create', initialBudgetMode: 'smb' });
    }
  };

  const handleToggleBusinessMode = (enabled: boolean) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      businessModeEnabled: enabled,
      businessUnlockedByBypass: enabled ? true : prev.businessUnlockedByBypass,
      businessAutoUnlockNotified: enabled ? true : prev.businessAutoUnlockNotified,
      lastSavedAt: nowIso,
    }));
    setToastMessage(
      enabled
        ? da
          ? 'Virksomhedsspor er aktiveret på Overblik — helt adskilt fra Privat.'
          : 'Business track enabled on Overview — strictly separated from Personal.'
        : da
        ? 'Virksomhedsspor er skjult på Overblik (eksisterende virksomhedsbudgetter vises stadig).'
        : 'Business track hidden on Overview (any existing business budgets remain visible).'
    );
  };

  const handleChangeExperienceLevel = (level: ExperienceLevel) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      experienceLevel: level,
      businessUnlockedByBypass: level === 'experienced',
      businessAutoUnlockNotified:
        level === 'experienced' ? true : prev.businessAutoUnlockNotified,
      lastSavedAt: nowIso,
    }));
    setToastMessage(
      level === 'experienced'
        ? da
          ? 'Øvet tilstand aktiv — virksomheds- og momsmoduler er nu låst op i Budgetmoduler.'
          : 'Experienced mode active — business and VAT modules are now unlocked in Budget Modules.'
        : da
        ? 'Begyndertilstand aktiv — virksomhedsmoduler holdes skjult i Privat-budgetter.'
        : 'Beginner mode active — business modules are kept locked in Personal budgets.'
    );
  };

  const updateActiveWorkspace = (
    updater: (ws: WorkspaceDataset) => WorkspaceDataset
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
      budgets: prev.budgets.map((b) =>
        b.id === prev.activeBudgetId ? { ...updater(b), updatedAt: nowIso } : b
      ),
    }));
  };

  const flushPendingSave = (overrideState?: LedgerState) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    void persistLedgerStateSafe(overrideState ?? latestStateRef.current).finally(() => {
      setSaveStatus('saved');
    });
  };

  // Secondary explicit "Gem nu" trigger
  const handleManualSave = () => {
    const nowIso = new Date().toISOString();
    const nextState: LedgerState = {
      ...state,
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
    };
    skipNextSaveRef.current = true;
    flushPendingSave(nextState);
    setState(nextState);
    setJustSaved(true);
    setToastMessage(t(lang, 'toastSaved'));
  };

  // Security Preferences & App Lock Actions
  const handleUpdateAutoLockPrefs = (patch: {
    autoLockOnTabHide?: boolean;
    inactivityTimeoutMinutes?: InactivityTimeoutMinutes;
  }) => {
    setSecurityConfig((prev) => {
      const next: AppSecurityConfig = {
        ...prev,
        ...patch,
      };
      saveAppSecurityConfig(next);
      return next;
    });
  };

  const handleOpenSecuritySettings = () => {
    setSettingsOpen(true);
    setSecurityFocusToken((n) => n + 1);
  };

  const handleOpenSettingsSection = (section: HelpSettingsSectionTarget) => {
    setSettingsOpen(true);
    if (section === 'security') {
      setSecurityFocusToken((n) => n + 1);
    }
    setSettingsFocusRequest((prev) => ({
      section,
      token: (prev?.token ?? 0) + 1,
    }));
  };

  const handleLockAppNow = () => {
    if (!securityConfig.passcodeEnabled) return;
    clearTransientSessionState();
    setToastMessage(null);
    if (unlockedSessionsRef.current.size > 0) {
      void relockProtectedBudgets({ returnToOverview: true });
    }
    setAppLockReason('manual');
    setIsAppLocked(true);
  };

  const handleLogout = () => {
    // 1. Close all open drawers, modals, and transient overlays immediately
    clearTransientSessionState();
    setSecurityModalAction(null);
    setPrintJob(null);
    setToastMessage(null);
    setDraggingId(null);
    setDropTarget(null);
    setOverEndZone(false);
    setIsWorkspaceHeaderCompact(false);

    // 2. Re-lock all unlocked password-protected budgets and close open workspaces
    //    while preserving all saved budgets in local storage
    if (unlockedSessionsRef.current.size > 0) {
      void relockProtectedBudgets({ returnToOverview: true });
    } else {
      const nextState: LedgerState = {
        ...latestStateRef.current,
        activeView: 'overview',
      };
      skipNextSaveRef.current = true;
      flushPendingSave(nextState);
      setState(nextState);
    }

    // 3. Re-lock optional app passcode / 2FA session gate immediately
    if (securityConfig.passcodeEnabled) {
      setAppLockReason('manual');
      setIsAppLocked(true);
    }

    // 4. Transition to the dedicated calm Logout Landing View
    setIsLoggedOut(true);
    window.scrollTo(0, 0);
  };

  const handleReopenAfterLogout = () => {
    if (securityConfig.passcodeEnabled) {
      setAppLockReason('manual');
      setIsAppLocked(true);
    }
    setIsLoggedOut(false);
    window.scrollTo(0, 0);
  };

  const handleLockProtectedBudgetNow = (budgetId: string) => {
    const target = state.budgets.find((b) => b.id === budgetId);
    const label = target?.workspaceName ?? '';
    void relockProtectedBudgets({
      budgetIds: [budgetId],
      returnToOverview: true,
      toast: label
        ? da
          ? `"${label}" er låst igen.`
          : `"${label}" has been locked.`
        : da
        ? 'Budgettet er låst igen.'
        : 'Budget has been locked.',
    });
  };

  const handleEmergencyResetLocalData = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    unlockedSessionsRef.current.clear();
    encryptedShadowsRef.current.clear();
    syncProtectedSessionIds();
    const resetSec = clearAppSecurityConfig();
    setSecurityConfig(resetSec);
    setIsAppLocked(false);
    const cleared = wipeAllLocalData(state.language, state.currency);
    skipNextSaveRef.current = true;
    setState({ ...cleared, language: state.language, currency: state.currency });
    setSaveStatus('saved');
    setToastMessage(
      da
        ? 'Lokal adgangskode og alle lokale budgetter er nulstillet.'
        : 'Local passcode and all local budgets have been reset.'
    );
  };

  // Navigation & Global Preferences
  const handleSelectView = (view: ActiveSection) => {
    setConfirmDeleteActive(false);
    if (view === 'overview' && unlockedSessionsRef.current.size > 0) {
      const activeProtected = state.budgets.find((b) =>
        unlockedSessionsRef.current.has(b.id)
      );
      void relockProtectedBudgets({
        returnToOverview: true,
        toast: activeProtected
          ? da
            ? `"${activeProtected.workspaceName}" blev automatisk låst ved afslutning.`
            : `"${activeProtected.workspaceName}" was automatically locked on exit.`
          : da
          ? 'Beskyttet budget blev automatisk låst ved afslutning.'
          : 'Protected budget was automatically locked on exit.',
      });
      return;
    }
    flushPendingSave();
    setState((prev) => ({
      ...prev,
      activeView: prev.budgets.length === 0 ? 'overview' : view,
    }));
  };

  const handleLocaleCurrencyChange = (
    language: LanguageCode,
    currency: CurrencyCode
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({ ...prev, language, currency, lastSavedAt: nowIso }));
  };

  const handleLanguageChange = (language: LanguageCode) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({ ...prev, language, lastSavedAt: nowIso }));
  };

  const handleCurrencyChange = (currency: CurrencyCode) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({ ...prev, currency, lastSavedAt: nowIso }));
  };

  // Multi-Budget Management (Create, Open, Rename, Duplicate, Delete, Archive, Password Lock)
  const handleOpenBudget = (budgetId: string, subType?: BusinessSubType) => {
    const otherProtectedIds = Array.from(unlockedSessionsRef.current.keys()).filter(
      (id) => id !== budgetId
    );
    const target = state.budgets.find((b) => b.id === budgetId);
    if (target && isBudgetLocked(target)) {
      if (otherProtectedIds.length > 0) {
        void relockProtectedBudgets({
          budgetIds: otherProtectedIds,
          returnToOverview: true,
        });
      }
      setPasswordModal({
        open: true,
        mode: 'unlock',
        budget: target,
        afterUnlock: { action: 'open', subType },
        allowPermanentRemove: false,
        purposeHint: da
          ? 'Dette budget er adgangskodebeskyttet. Indtast adgangskoden for at åbne det — det låses automatisk igen, når du forlader det.'
          : 'This budget is password-protected. Enter the password to open it — it will automatically re-lock when you leave.',
      });
      return;
    }
    if (otherProtectedIds.length > 0) {
      void relockProtectedBudgets({ budgetIds: otherProtectedIds });
    }
    setConfirmDeleteActive(false);
    setDraggingId(null);
    setDropTarget(null);
    setOverEndZone(false);
    setState((prev) => ({
      ...prev,
      activeBudgetId: budgetId,
      activeView: 'workspace',
      budgets: subType
        ? prev.budgets.map((b) =>
            b.id === budgetId && b.mode === 'smb'
              ? {
                  ...b,
                  businessSubType: subType,
                  startupBudget: b.startupBudget ?? createDefaultStartupBudget(),
                }
              : b
          )
        : prev.budgets,
    }));
  };

  const handleSelectActiveBudget = (budgetId: string) => {
    if (budgetId === state.activeBudgetId) return;
    const otherProtectedIds = Array.from(unlockedSessionsRef.current.keys()).filter(
      (id) => id !== budgetId
    );
    const target = state.budgets.find((b) => b.id === budgetId);
    if (target && isBudgetLocked(target)) {
      if (otherProtectedIds.length > 0) {
        void relockProtectedBudgets({
          budgetIds: otherProtectedIds,
          returnToOverview: true,
        });
      }
      setPasswordModal({
        open: true,
        mode: 'unlock',
        budget: target,
        afterUnlock: { action: 'open' },
        allowPermanentRemove: false,
        purposeHint: da
          ? 'Dette budget er adgangskodebeskyttet. Indtast adgangskoden for at åbne det — det låses automatisk igen ved afslutning.'
          : 'This budget is password-protected. Enter the password to open it — it will automatically re-lock on exit.',
      });
      return;
    }
    if (otherProtectedIds.length > 0) {
      void relockProtectedBudgets({
        budgetIds: otherProtectedIds,
        toast: da
          ? 'Forrige beskyttede budget blev automatisk låst ved skift.'
          : 'Previous protected budget was automatically locked on switch.',
      });
    }
    setConfirmDeleteActive(false);
    setDraggingId(null);
    setDropTarget(null);
    setOverEndZone(false);
    setState((prev) => ({
      ...prev,
      activeBudgetId: budgetId,
    }));
  };

  const handleArchiveBudget = (budgetId: string) => {
    const target = state.budgets.find((b) => b.id === budgetId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    setConfirmDeleteActive(false);

    const finalizeArchive = (budgetForArchive?: WorkspaceDataset) => {
      setState((prev) => {
        const updated = prev.budgets.map((b) =>
          b.id === budgetId
            ? {
                ...(budgetForArchive ?? b),
                archived: true,
                archivedAt: nowIso,
                updatedAt: nowIso,
              }
            : b
        );
        const nextActiveCandidate =
          prev.activeBudgetId === budgetId
            ? updated.find((b) => !b.archived && !isBudgetLocked(b)) ??
              updated.find((b) => !b.archived) ??
              updated[0]
            : updated.find((b) => b.id === prev.activeBudgetId);

        const shouldReturnOverview =
          prev.activeBudgetId === budgetId &&
          (!nextActiveCandidate ||
            nextActiveCandidate.archived ||
            isBudgetLocked(nextActiveCandidate));

        return {
          ...prev,
          budgets: updated,
          activeBudgetId: nextActiveCandidate?.id ?? '',
          activeView: shouldReturnOverview ? 'overview' : prev.activeView,
          lastSavedAt: nowIso,
          lastUpdatedAt: nowIso,
        };
      });
      setToastMessage(
        da
          ? `"${target.workspaceName}" er flyttet til budgetarkivet.`
          : `"${target.workspaceName}" moved to the budget archive.`
      );
    };

    const activeSession = unlockedSessionsRef.current.get(budgetId);
    if (activeSession && !isBudgetLocked(target)) {
      unlockedSessionsRef.current.delete(budgetId);
      const fallbackShadow = encryptedShadowsRef.current.get(budgetId);
      encryptedShadowsRef.current.delete(budgetId);
      syncProtectedSessionIds();
      void reEncryptBudgetWithSession(target, activeSession)
        .then((reEncrypted) => finalizeArchive(reEncrypted))
        .catch(() => finalizeArchive(fallbackShadow ?? target));
      return;
    }

    finalizeArchive();
  };

  const handleRestoreArchivedBudget = (budgetId: string) => {
    const target = state.budgets.find((b) => b.id === budgetId);
    if (!target) return;
    if (isBudgetLocked(target)) {
      setPasswordModal({
        open: true,
        mode: 'unlock',
        budget: target,
        afterUnlock: { action: 'restore' },
        allowPermanentRemove: true,
        purposeHint: da
          ? 'Indtast adgangskoden for at bekræfte ejerskab og gendanne dette beskyttede budget fra arkivet.'
          : 'Enter the password to verify ownership and restore this protected budget from the archive.',
      });
      return;
    }
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) =>
        b.id === budgetId
          ? { ...b, archived: false, archivedAt: undefined, updatedAt: nowIso }
          : b
      ),
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
    }));
    setToastMessage(
      da
        ? `"${target.workspaceName}" er gendannet fra arkivet.`
        : `"${target.workspaceName}" restored from archive.`
    );
  };

  const handleRequestLockBudget = (budget: WorkspaceDataset) => {
    setPasswordModal({
      open: true,
      mode: 'lock',
      budget,
      allowPermanentRemove: false,
    });
  };

  const handleRequestUnlockBudget = (budget: WorkspaceDataset) => {
    setPasswordModal({
      open: true,
      mode: 'unlock',
      budget,
      afterUnlock: { action: 'open' },
      allowPermanentRemove: true,
      purposeHint: da
        ? 'Indtast adgangskoden for at åbne dette budget midlertidigt — det låses automatisk igen ved afslutning.'
        : 'Enter the password to temporarily open this budget — it automatically re-locks on exit.',
    });
  };

  const handleRequestRemoveBudgetLock = (budget: WorkspaceDataset) => {
    setPasswordModal({
      open: true,
      mode: 'remove-lock',
      budget,
      allowPermanentRemove: false,
    });
  };

  const handleSubmitRemoveBudgetLock = async (
    budget: WorkspaceDataset,
    passphrase: string
  ) => {
    const nowIso = new Date().toISOString();
    let finalBudget: WorkspaceDataset;

    if (isBudgetLocked(budget)) {
      // Cryptographically verify password and decrypt stored AES-256-GCM payload
      const decrypted = await unlockBudgetWithPassword(budget, passphrase, lang);
      finalBudget = { ...decrypted, updatedAt: nowIso };
    } else {
      // Budget is currently unlocked in-session: verify password against its encrypted shadow copy
      const encryptedShadow = encryptedShadowsRef.current.get(budget.id);
      if (!encryptedShadow) {
        throw new Error(
          da
            ? 'Kunne ikke bekræfte adgangskoden for denne session.'
            : 'Could not verify the password for this session.'
        );
      }
      await unlockBudgetWithPassword(encryptedShadow, passphrase, lang);
      const liveBudget =
        latestStateRef.current.budgets.find((b) => b.id === budget.id) ?? budget;
      const { encryptedPayload: _removed, lockedYear: _yr, ...plainRest } = liveBudget;
      void _removed;
      void _yr;
      finalBudget = { ...plainRest, updatedAt: nowIso };
    }

    unlockedSessionsRef.current.delete(budget.id);
    encryptedShadowsRef.current.delete(budget.id);
    syncProtectedSessionIds();

    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) => (b.id === budget.id ? finalBudget : b)),
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
    }));

    setToastMessage(
      da
        ? `Adgangskodebeskyttelsen er fjernet permanent fra "${budget.workspaceName}".`
        : `Password protection permanently removed from "${budget.workspaceName}".`
    );
  };

  const handleSubmitLockBudget = async (
    budget: WorkspaceDataset,
    passphrase: string
  ) => {
    const lockedCopy = await lockBudgetWithPassword(budget, passphrase, lang);
    unlockedSessionsRef.current.delete(budget.id);
    encryptedShadowsRef.current.delete(budget.id);
    syncProtectedSessionIds();

    const nowIso = new Date().toISOString();
    setState((prev) => {
      const updated = prev.budgets.map((b) =>
        b.id === budget.id ? lockedCopy : b
      );
      const wasActive = prev.activeBudgetId === budget.id;
      const fallbackActive = updated.find(
        (b) => !b.archived && !isBudgetLocked(b)
      );
      return {
        ...prev,
        budgets: updated,
        activeBudgetId: wasActive
          ? fallbackActive?.id ?? prev.activeBudgetId
          : prev.activeBudgetId,
        activeView: wasActive ? 'overview' : prev.activeView,
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
      };
    });
    setToastMessage(
      da
        ? `"${budget.workspaceName}" er nu adgangskodebeskyttet lokalt (AES-256-GCM).`
        : `"${budget.workspaceName}" is now locally password-protected (AES-256-GCM).`
    );
  };

  const handleSubmitUnlockBudget = async (
    budget: WorkspaceDataset,
    passphrase: string,
    options?: { permanentRemove?: boolean }
  ) => {
    const afterAction = passwordModal.afterUnlock;
    const nowIso = new Date().toISOString();
    const permanentRemove = Boolean(options?.permanentRemove);

    if (permanentRemove) {
      const unlockedCopy = await unlockBudgetWithPassword(budget, passphrase, lang);
      unlockedSessionsRef.current.delete(budget.id);
      encryptedShadowsRef.current.delete(budget.id);
      syncProtectedSessionIds();

      const finalBudget: WorkspaceDataset =
        afterAction?.action === 'restore'
          ? {
              ...unlockedCopy,
              archived: false,
              archivedAt: undefined,
              updatedAt: nowIso,
            }
          : { ...unlockedCopy, updatedAt: nowIso };

      setState((prev) => ({
        ...prev,
        budgets: prev.budgets.map((b) => (b.id === budget.id ? finalBudget : b)),
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
      }));
      setToastMessage(
        afterAction?.action === 'restore'
          ? da
            ? `"${budget.workspaceName}" er gendannet fra arkivet og adgangskodebeskyttelsen er fjernet.`
            : `"${budget.workspaceName}" restored from archive and password protection removed.`
          : da
          ? `Adgangskodebeskyttelse er fjernet permanent fra "${budget.workspaceName}".`
          : `Password protection permanently removed from "${budget.workspaceName}".`
      );
      return;
    }

    // Standard protected session unlock: keep AES-GCM key in memory only, re-lock on exit
    const { unlockedBudget, session } = await unlockBudgetSessionWithPassword(
      budget,
      passphrase,
      lang
    );

    if (afterAction?.action === 'restore') {
      // Restore from archive while keeping the budget encrypted at rest
      const restoredLocked: WorkspaceDataset = {
        ...budget,
        archived: false,
        archivedAt: undefined,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        budgets: prev.budgets.map((b) => (b.id === budget.id ? restoredLocked : b)),
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
      }));
      setToastMessage(
        da
          ? `"${budget.workspaceName}" er gendannet fra arkivet (stadig adgangskodebeskyttet).`
          : `"${budget.workspaceName}" restored from archive (still password-protected).`
      );
      return;
    }

    // Re-lock any other open protected budget before opening this one
    const otherProtectedIds = Array.from(unlockedSessionsRef.current.keys()).filter(
      (id) => id !== budget.id
    );
    if (otherProtectedIds.length > 0) {
      await relockProtectedBudgets({ budgetIds: otherProtectedIds });
    }

    const finalBudget: WorkspaceDataset =
      afterAction?.action === 'open' &&
      afterAction.subType &&
      unlockedBudget.mode === 'smb'
        ? {
            ...unlockedBudget,
            businessSubType: afterAction.subType,
            startupBudget:
              unlockedBudget.startupBudget ?? createDefaultStartupBudget(),
            updatedAt: nowIso,
          }
        : { ...unlockedBudget, updatedAt: nowIso };

    // Store non-extractable key + initial encrypted shadow in memory only
    unlockedSessionsRef.current.set(budget.id, session);
    encryptedShadowsRef.current.set(budget.id, budget);
    syncProtectedSessionIds();

    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) => (b.id === budget.id ? finalBudget : b)),
      activeBudgetId: finalBudget.id,
      activeView: 'workspace',
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
    }));

    setToastMessage(
      da
        ? `"${budget.workspaceName}" er låst op for denne session — låses automatisk ved afslutning.`
        : `"${budget.workspaceName}" unlocked for this session — will automatically re-lock on exit.`
    );
  };

  const handleSubmitBudgetModal = (values: {
    workspaceName: string;
    entitySubtitle: string;
    periodLabel: string;
    budgetMode: BudgetMode;
    businessSubType?: BusinessSubType;
    startWithCsvImport?: boolean;
    initialOpeningBalanceDkk?: number;
    initialCreditLimitDkk?: number;
    initialBusinessFunding?: InitialBusinessFundingInput;
  }) => {
    const nowIso = new Date().toISOString();
    if (budgetModal.mode === 'create') {
      if (unlockedSessionsRef.current.size > 0) {
        void relockProtectedBudgets();
      }
      const created = createBudgetTemplate({
        id: uid('budget'),
        workspaceName: values.workspaceName,
        mode: values.budgetMode,
        businessSubType: values.businessSubType,
        entitySubtitle: values.entitySubtitle,
        periodLabel: values.periodLabel,
        language: lang,
        builderViewMode: values.startWithCsvImport ? 'full' : 'choice',
        initialOpeningBalanceDkk: values.initialOpeningBalanceDkk ?? 0,
        initialCreditLimitDkk: values.initialCreditLimitDkk ?? 0,
        initialBusinessFunding: values.initialBusinessFunding,
      });
      setState((prev) => ({
        ...prev,
        activeBudgetId: created.id,
        activeView: 'workspace',
        businessModeEnabled:
          created.domain === 'business' ? true : Boolean(prev.businessModeEnabled),
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
        budgets: [...prev.budgets, created],
      }));
      setToastMessage(`${t(lang, 'toastCreated')} ${values.workspaceName}`);
      if (values.startWithCsvImport) {
        setImportOpen(true);
      }
    } else if (budgetModal.targetBudget) {
      const targetId = budgetModal.targetBudget.id;
      setState((prev) => ({
        ...prev,
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
        budgets: prev.budgets.map((b) => {
          if (b.id !== targetId) return b;
          const nextPeriodLabel = values.periodLabel || b.periodLabel;
          const nextYear = parseBudgetYear(
            nextPeriodLabel,
            values.workspaceName,
            b.annualPlan.year
          );
          return {
            ...b,
            workspaceName: values.workspaceName,
            entitySubtitle: values.entitySubtitle || b.entitySubtitle,
            periodLabel: nextPeriodLabel,
            annualPlan:
              b.annualPlan.year === nextYear
                ? b.annualPlan
                : { ...b.annualPlan, year: nextYear },
            updatedAt: nowIso,
          };
        }),
      }));
      setToastMessage(`${t(lang, 'toastRenamed')} ${values.workspaceName}`);
    }
  };

  const handleDuplicateBudget = (budgetId: string) => {
    const source = state.budgets.find((b) => b.id === budgetId);
    if (!source) return;

    const nowIso = new Date().toISOString();
    const newId = uid('budget');
    const dupPrefix = newId.slice(0, 10);
    const copySuffix = lang === 'da' ? '(Kopi)' : '(Copy)';
    const duplicatedPlain: WorkspaceDataset = {
      ...JSON.parse(JSON.stringify(source)),
      id: newId,
      workspaceName: `${source.workspaceName} ${copySuffix}`,
      updatedAt: nowIso,
      activeModules: source.activeModules.map((m) => ({
        ...m,
        instanceId:
          m.moduleId === 'transfer-advisor' && m.instanceId.endsWith('-mod-advisor')
            ? `${dupPrefix}-mod-advisor`
            : m.moduleId === 'annual-matrix' && m.instanceId.endsWith('-mod-matrix')
            ? `${dupPrefix}-mod-matrix`
            : uid(`mod-${m.moduleId}`),
      })),
    };

    const activeSession = unlockedSessionsRef.current.get(budgetId);
    if (activeSession && !isBudgetLocked(source)) {
      // Preserve password protection on the duplicated copy and immediately re-lock the source
      void (async () => {
        try {
          const encryptedDuplicate = await reEncryptBudgetWithSession(
            duplicatedPlain,
            activeSession
          );
          await relockProtectedBudgets({ returnToOverview: true });
          setState((prev) => ({
            ...prev,
            activeView: 'overview',
            lastSavedAt: nowIso,
            lastUpdatedAt: nowIso,
            budgets: [...prev.budgets, encryptedDuplicate],
          }));
          setToastMessage(
            `${t(lang, 'toastDuplicated')} ${encryptedDuplicate.workspaceName}`
          );
        } catch {
          await relockProtectedBudgets({ returnToOverview: true });
        }
      })();
      return;
    }

    if (unlockedSessionsRef.current.size > 0) {
      void relockProtectedBudgets();
    }

    const duplicateIsLocked = isBudgetLocked(duplicatedPlain);
    setState((prev) => ({
      ...prev,
      activeBudgetId: duplicateIsLocked ? prev.activeBudgetId : newId,
      activeView: duplicateIsLocked ? 'overview' : prev.activeView,
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
      budgets: [...prev.budgets, duplicatedPlain],
    }));
    setToastMessage(`${t(lang, 'toastDuplicated')} ${duplicatedPlain.workspaceName}`);
  };

  const handleLoadDemoBudget = () => {
    const nowIso = new Date().toISOString();
    const demoBudget = createDemoBudgetWorkspace({
      language: lang,
      existingNames: state.budgets.map((b) => b.workspaceName),
    });

    setState((prev) => ({
      ...prev,
      activeBudgetId: demoBudget.id,
      activeView: 'workspace',
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
      budgets: [...prev.budgets, demoBudget],
    }));

    setToastMessage(
      da
        ? `Indlæste ${demoBudget.workspaceName} lokalt — dine egne budgetter er urørte.`
        : `Loaded ${demoBudget.workspaceName} locally — your own budgets are untouched.`
    );
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleDeleteBudget = (budgetId: string) => {
    const nowIso = new Date().toISOString();
    const deletedBudget = state.budgets.find((b) => b.id === budgetId);
    setConfirmDeleteActive(false);
    if (unlockedSessionsRef.current.has(budgetId)) {
      unlockedSessionsRef.current.delete(budgetId);
      encryptedShadowsRef.current.delete(budgetId);
      syncProtectedSessionIds();
    }
    setState((prev) => {
      const remaining = prev.budgets.filter((b) => b.id !== budgetId);
      const nextCandidate =
        remaining.length === 0
          ? undefined
          : prev.activeBudgetId === budgetId
          ? remaining.find((b) => !b.archived && !isBudgetLocked(b)) ??
            remaining.find((b) => !b.archived) ??
            remaining[0]
          : remaining.find((b) => b.id === prev.activeBudgetId) ?? remaining[0];
      const mustReturnOverview =
        remaining.length === 0 ||
        (prev.activeBudgetId === budgetId &&
          (!nextCandidate || isBudgetLocked(nextCandidate)));
      return {
        ...prev,
        activeBudgetId: nextCandidate?.id ?? '',
        activeView: mustReturnOverview ? 'overview' : prev.activeView,
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
        budgets: remaining,
      };
    });
    setToastMessage(
      deletedBudget?.isDemo
        ? da
          ? 'Eksempelbudget (Demo) slettet.'
          : 'Sample budget (Demo) deleted.'
        : t(lang, 'toastDeleted')
    );
  };

  const handleSetBuilderMode = (
    builderViewMode: BuilderViewMode,
    builderStep?: BuilderStep
  ) => {
    if (
      builderViewMode === 'full' &&
      activeWorkspace &&
      !isBudgetCompletelyEmpty(activeWorkspace)
    ) {
      markScenarioTested();
    }
    updateActiveWorkspace((ws) => ({
      ...ws,
      builderViewMode,
      builderStep: builderStep ?? ws.builderStep ?? 1,
    }));
  };

  const handleChangeBuilderStep = (builderStep: BuilderStep) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      builderViewMode: 'guided',
      builderStep,
    }));
  };

  const handleSetMatrixViewMode = (matrixViewMode: MatrixViewMode) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      matrixViewMode,
    }));
  };

  const handleSetMatrixGroupingMode = (matrixGroupingMode: MatrixGroupingMode) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      matrixGroupingMode,
    }));
  };

  const handleFinishGuidedToWorkspace = () => {
    if (activeWorkspace && !isBudgetCompletelyEmpty(activeWorkspace)) {
      markScenarioTested();
    }
    updateActiveWorkspace((ws) => ({
      ...ws,
      builderViewMode: 'full',
      builderStep: 3,
      matrixViewMode:
        ws.mode === 'personal' ? 'simplified' : ws.matrixViewMode ?? 'simplified',
    }));
  };

  const handleOpenFullAndImportCsv = () => {
    handleSetBuilderMode('full');
    setImportOpen(true);
  };

  const handleSwitchBusinessSubType = (nextSubType: BusinessSubType) => {
    updateActiveWorkspace((ws) => {
      if (ws.domain !== 'business') return ws;
      return {
        ...ws,
        businessSubType: nextSubType,
        startupBudget: ws.startupBudget ?? createDefaultStartupBudget(),
      };
    });
  };

  const handleUpdateStartupFunding = (
    patch: Partial<
      Pick<
        StartupBudgetData,
        | 'startingCapitalDkk'
        | 'grantsOrInvestorDkk'
        | 'bankLoanDkk'
        | 'bankLoanTermMonths'
        | 'bankLoanInterestRatePct'
        | 'bankLoanCadence'
        | 'bankLoanType'
        | 'bankLoanGraceMonths'
        | 'bankLoanOriginationFeeDkk'
        | 'creditLineDkk'
      >
    >
  ) => {
    updateActiveWorkspace((ws) => {
      const current = ws.startupBudget ?? createDefaultStartupBudget(undefined, lang);
      const nextEquity =
        patch.startingCapitalDkk !== undefined
          ? Math.max(0, round2(patch.startingCapitalDkk))
          : current.startingCapitalDkk;
      const nextGrants =
        patch.grantsOrInvestorDkk !== undefined
          ? Math.max(0, round2(patch.grantsOrInvestorDkk))
          : resolveStartupGrantsOrInvestorDkk(current);
      const nextLoan =
        patch.bankLoanDkk !== undefined
          ? Math.max(0, round2(patch.bankLoanDkk))
          : resolveStartupBankLoanDkk(current);
      const nextCreditLine =
        patch.creditLineDkk !== undefined
          ? Math.max(0, round2(patch.creditLineDkk))
          : resolveStartupCreditLineDkk(current);
      const nextTerm =
        patch.bankLoanTermMonths !== undefined
          ? Math.min(360, Math.max(1, Math.round(patch.bankLoanTermMonths)))
          : current.bankLoanTermMonths ?? 36;
      const nextRate =
        patch.bankLoanInterestRatePct !== undefined
          ? Math.min(50, Math.max(0, round2(patch.bankLoanInterestRatePct)))
          : current.bankLoanInterestRatePct ?? 0;
      const nextCadence: LoanRepaymentCadence =
        patch.bankLoanCadence === 'quarterly' || patch.bankLoanCadence === 'monthly'
          ? patch.bankLoanCadence
          : current.bankLoanCadence ?? 'monthly';
      const nextLoanType: LoanAmortizationType =
        patch.bankLoanType === 'serial' || patch.bankLoanType === 'annuity'
          ? patch.bankLoanType
          : current.bankLoanType ?? 'annuity';
      const rawGrace =
        patch.bankLoanGraceMonths !== undefined
          ? Math.max(0, Math.round(patch.bankLoanGraceMonths))
          : current.bankLoanGraceMonths ?? 0;
      const nextGrace = Math.min(rawGrace, Math.max(0, nextTerm - 1));
      const nextOriginationFee =
        patch.bankLoanOriginationFeeDkk !== undefined
          ? Math.max(0, round2(patch.bankLoanOriginationFeeDkk))
          : resolveStartupLoanOriginationFeeDkk(current);

      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          creditLimitDkk: nextCreditLine,
        },
        startupBudget: {
          ...current,
          startingCapitalDkk: nextEquity,
          grantsOrInvestorDkk: nextGrants,
          bankLoanDkk: nextLoan,
          bankLoanTermMonths: nextTerm,
          bankLoanInterestRatePct: nextRate,
          bankLoanCadence: nextCadence,
          bankLoanType: nextLoanType,
          bankLoanGraceMonths: nextGrace,
          bankLoanOriginationFeeDkk: nextOriginationFee,
          creditLineDkk: nextCreditLine,
          externalFinancingDkk: round2(nextLoan + nextCreditLine + nextGrants),
        },
      };
    });
  };

  const handleSetStartupLiquidityReserve = (targetReserveDkk: number) => {
    const cleanVal = Math.max(0, round2(targetReserveDkk));
    updateActiveWorkspace((ws) => {
      const current = ws.startupBudget ?? createDefaultStartupBudget(undefined, lang);
      const nonReserveItems = current.items.filter((it) => it.category !== 'reserve');
      const existingReserve = current.items.find((it) => it.category === 'reserve');
      const nextItems: StartupCostItem[] =
        cleanVal > 0
          ? [
              ...nonReserveItems,
              existingReserve
                ? {
                    ...existingReserve,
                    enteredAmountDkk: cleanVal,
                    amountInputMode: 'gross',
                    vatRateCode: '0',
                  }
                : {
                    id: uid('st-res'),
                    title: da
                      ? 'Likviditetsreserve (startbuffer til drift)'
                      : 'Liquidity reserve (operating cash buffer)',
                    category: 'reserve',
                    enteredAmountDkk: cleanVal,
                    amountInputMode: 'gross',
                    vatRateCode: '0',
                    notes: da
                      ? 'Koblet til Driftsbudget som Primo-likviditet (0% moms)'
                      : 'Linked to Operating Budget as Opening liquidity (0% VAT)',
                  },
            ]
          : nonReserveItems;

      return {
        ...ws,
        startupBudget: {
          ...current,
          items: nextItems,
        },
      };
    });
  };

  const handleAddStartupItem = (item: Omit<StartupCostItem, 'id'>) => {
    updateActiveWorkspace((ws) => {
      const current = ws.startupBudget ?? createDefaultStartupBudget(undefined, lang);
      const normalizedItem: StartupCostItem =
        item.category === 'reserve'
          ? {
              ...item,
              id: uid('st'),
              amountInputMode: 'gross',
              vatRateCode: '0',
            }
          : { ...item, id: uid('st') };
      return {
        ...ws,
        startupBudget: {
          ...current,
          items: [...current.items, normalizedItem],
        },
      };
    });
  };

  const handleUpdateStartupItemAmount = (
    itemId: string,
    enteredAmountDkk: number
  ) => {
    updateActiveWorkspace((ws) => {
      const current = ws.startupBudget ?? createDefaultStartupBudget(undefined, lang);
      return {
        ...ws,
        startupBudget: {
          ...current,
          items: current.items.map((it) =>
            it.id === itemId
              ? { ...it, enteredAmountDkk: Math.max(0, enteredAmountDkk) }
              : it
          ),
        },
      };
    });
  };

  const handleDeleteStartupItem = (itemId: string) => {
    updateActiveWorkspace((ws) => {
      const current = ws.startupBudget ?? createDefaultStartupBudget(undefined, lang);
      return {
        ...ws,
        startupBudget: {
          ...current,
          items: current.items.filter((it) => it.id !== itemId),
        },
      };
    });
  };

  const handleAllocateSurplusToReserve = (
    surplusLiquidityDkk: number,
    switchToOperating = false
  ) => {
    const cleanAdd = Math.max(0, round2(surplusLiquidityDkk));
    updateActiveWorkspace((ws) => {
      const current = ws.startupBudget ?? createDefaultStartupBudget(undefined, lang);
      const currentReserve = getStartupLiquidityReserveDkk(current);
      const nextReserve = round2(currentReserve + cleanAdd);
      const nonReserveItems = current.items.filter((it) => it.category !== 'reserve');
      const existingReserve = current.items.find((it) => it.category === 'reserve');
      const nextItems: StartupCostItem[] =
        nextReserve > 0
          ? [
              ...nonReserveItems,
              existingReserve
                ? {
                    ...existingReserve,
                    enteredAmountDkk: nextReserve,
                    amountInputMode: 'gross',
                    vatRateCode: '0',
                  }
                : {
                    id: uid('st-res'),
                    title: da
                      ? 'Likviditetsreserve (startbuffer til drift)'
                      : 'Liquidity reserve (operating cash buffer)',
                    category: 'reserve',
                    enteredAmountDkk: nextReserve,
                    amountInputMode: 'gross',
                    vatRateCode: '0',
                    notes: da
                      ? 'Koblet til Driftsbudget som Primo-likviditet (0% moms)'
                      : 'Linked to Operating Budget as Opening liquidity (0% VAT)',
                  },
            ]
          : nonReserveItems;
      return {
        ...ws,
        startupBudget: {
          ...current,
          items: nextItems,
        },
        businessSubType: switchToOperating ? 'operating' : ws.businessSubType,
      };
    });
    setToastMessage(
      da
        ? 'Overskydende likviditet er afsat i Likviditetsreserven og koblet til Driftsbudgettet uden dobbeltregning.'
        : 'Surplus liquidity allocated to Liquidity Reserve and linked to Operating Budget with zero double-counting.'
    );
  };

  const handleResetActiveBudget = () => {
    if (!activeWorkspace) return;
    updateActiveWorkspace((ws) => createZeroedBudgetCopy(ws));
    setToastMessage(t(lang, 'toastBudgetReset'));
  };

  const handleRestoreVaultData = (restored: RestoredVaultData) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      let nextBudgets: WorkspaceDataset[];
      if (restored.scope === 'legacy_combined') {
        nextBudgets = restored.budgets;
      } else {
        const otherPartition: StoragePartition =
          restored.scope === 'personal' ? 'business' : 'personal';
        const preservedOther = getPartitionBudgets(prev.budgets, otherPartition);
        nextBudgets =
          restored.scope === 'personal'
            ? [...restored.budgets, ...preservedOther]
            : [...preservedOther, ...restored.budgets];
      }
      const nextActiveId =
        restored.budgets[0]?.id ?? nextBudgets[0]?.id ?? '';
      return {
        ...prev,
        language: restored.language ?? prev.language,
        currency: restored.currency ?? prev.currency,
        eurRate: restored.eurRate ?? prev.eurRate,
        budgets: nextBudgets,
        activeBudgetId: nextActiveId,
        activeView: nextBudgets.length === 0 ? 'overview' : prev.activeView,
        lastSavedAt: nowIso,
        lastUpdatedAt: nowIso,
      };
    });

    const scopeText =
      restored.scope === 'personal'
        ? da
          ? 'Privat-området'
          : 'Personal partition'
        : restored.scope === 'business'
        ? da
          ? 'Virksomhed-området'
          : 'Business partition'
        : da
        ? 'backup-filen'
        : 'backup file';

    setToastMessage(
      da
        ? `Gendannede ${restored.budgets.length} budgetter fra ${scopeText}.`
        : `Restored ${restored.budgets.length} budgets from ${scopeText}.`
    );
  };

  const handleWipePartition = (partition: StoragePartition) => {
    for (const b of state.budgets) {
      const inPartition =
        partition === 'personal' ? b.domain === 'private' : b.domain === 'business';
      if (inPartition) {
        unlockedSessionsRef.current.delete(b.id);
        encryptedShadowsRef.current.delete(b.id);
      }
    }
    syncProtectedSessionIds();
    const updated = wipePartitionLocalData(
      buildEncryptedStateForStorage(state),
      partition
    );
    skipNextSaveRef.current = true;
    setState(updated);
    const label =
      partition === 'personal'
        ? da
          ? 'Privat'
          : 'Personal'
        : da
        ? 'Virksomhed'
        : 'Business';
    setToastMessage(
      da
        ? `Alle lokale ${label}-budgetter er slettet.`
        : `All local ${label} budgets cleared.`
    );
  };

  const handleWipeAllLocalData = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    unlockedSessionsRef.current.clear();
    encryptedShadowsRef.current.clear();
    syncProtectedSessionIds();
    const cleared = wipeAllLocalData(state.language, state.currency);
    skipNextSaveRef.current = true;
    setState({ ...cleared, language: state.language, currency: state.currency });
    setSaveStatus('saved');
    setToastMessage(
      da
        ? 'Alle lokale data er slettet fra browseren.'
        : 'All local financial data wiped from browser storage.'
    );
  };

  const handleLoadTestPersonalBudget = () => {
    if (unlockedSessionsRef.current.size > 0) {
      void relockProtectedBudgets();
    }
    const nowIso = new Date().toISOString();
    const sampleBudget = createPracticeTestPersonalBudget(lang);
    const nextBudgets = [
      ...state.budgets.filter((b) => !b.id.startsWith('test-personal-')),
      sampleBudget,
    ];
    const nextState: LedgerState = {
      ...state,
      activeBudgetId: sampleBudget.id,
      activeView: 'workspace',
      testModeActive: true,
      lastSavedAt: nowIso,
      lastUpdatedAt: nowIso,
      budgets: nextBudgets,
    };
    skipNextSaveRef.current = true;
    flushPendingSave(nextState);
    setState(nextState);
    setToastMessage(
      da
        ? 'Testbudget indlæst (Privat øvelse) — åbn Overblik for at se opdaterede nøgletal.'
        : 'Test budget loaded (Personal practice) — open Overview to see updated summary figures.'
    );
  };

  const handleResetTestModeAll = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    unlockedSessionsRef.current.clear();
    encryptedShadowsRef.current.clear();
    syncProtectedSessionIds();
    const cleared = wipeAllLocalData(state.language, state.currency);
    skipNextSaveRef.current = true;
    setState({
      ...cleared,
      language: state.language,
      currency: state.currency,
      testModeActive: false,
    });
    setSaveStatus('saved');
    setToastMessage(
      da
        ? 'Testdata og lokal lagring er nulstillet — klar til en ren førstegangsstart.'
        : 'Test data and local storage reset — ready for a clean first-time start.'
    );
  };

  const handlePrintBudgetPdf = (
    workspace: WorkspaceDataset,
    includeTransactions: boolean
  ) => {
    setExportModal({ open: false });
    setPrintJob({ workspace, includeTransactions });
    document.title = `maybee budget · ${workspace.workspaceName} (${resolveWorkspacePeriodLabel(workspace)})`;
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 90);
    });
  };

  const handleOpenAssistantWithPrompt = (prompt: string) => {
    markScenarioTested();
    setPendingAnalystPrompt({ id: Date.now(), text: prompt });
    setAnalystOpen(true);
  };

  const handleApplyAnalystProposals = (proposals: AnalystProposal[]) => {
    if (!activeWorkspace || proposals.length === 0) return;
    setAnalystUndoSnapshot(JSON.parse(JSON.stringify(activeWorkspace)));
    updateActiveWorkspace((ws) => applyAnalystProposalsToWorkspace(ws, proposals));
    setToastMessage(
      da
        ? `Anvendte ${proposals.length} lokale budgetjusteringer på ${activeWorkspace.workspaceName}.`
        : `Applied ${proposals.length} local adjustments to ${activeWorkspace.workspaceName}.`
    );
  };

  const handleRevertAnalystProposals = () => {
    if (
      !activeWorkspace ||
      !analystUndoSnapshot ||
      analystUndoSnapshot.id !== activeWorkspace.id
    )
      return;
    const restored = analystUndoSnapshot;
    updateActiveWorkspace(() => restored);
    setAnalystUndoSnapshot(null);
    setToastMessage(
      da
        ? `Nulstillede de anvendte forslag i ${activeWorkspace.workspaceName}.`
        : `Reverted applied proposals in ${activeWorkspace.workspaceName}.`
    );
  };

  // Drag-and-Drop Reordering
  const handleDragStartCard = (instanceId: string) => setDraggingId(instanceId);

  const handleDragOverCard = (instanceId: string, position: 'before' | 'after') => {
    if (!draggingId || draggingId === instanceId) return;
    setOverEndZone(false);
    setDropTarget((prev) =>
      prev && prev.instanceId === instanceId && prev.position === position
        ? prev
        : { instanceId, position }
    );
  };

  const handleDropOnCard = (
    targetInstanceId: string,
    position: 'before' | 'after'
  ) => {
    if (!draggingId || draggingId === targetInstanceId) {
      setDraggingId(null);
      setDropTarget(null);
      return;
    }

    updateActiveWorkspace((ws) => {
      const list = [...ws.activeModules];
      const fromIdx = list.findIndex((m) => m.instanceId === draggingId);
      const targetIdx = list.findIndex((m) => m.instanceId === targetInstanceId);
      if (fromIdx === -1 || targetIdx === -1) return ws;

      const [moved] = list.splice(fromIdx, 1);
      const adjustedTargetIdx = list.findIndex(
        (m) => m.instanceId === targetInstanceId
      );
      const insertAt =
        position === 'before' ? adjustedTargetIdx : adjustedTargetIdx + 1;
      list.splice(insertAt, 0, moved);
      return { ...ws, activeModules: list, activeModulePresetId: undefined };
    });

    setDraggingId(null);
    setDropTarget(null);
    setOverEndZone(false);
  };

  const handleDropOnEndZone = (e: React.DragEvent) => {
    e.preventDefault();
    if (!draggingId) return;
    updateActiveWorkspace((ws) => {
      const list = [...ws.activeModules];
      const fromIdx = list.findIndex((m) => m.instanceId === draggingId);
      if (fromIdx === -1) return ws;
      const [moved] = list.splice(fromIdx, 1);
      list.push(moved);
      return { ...ws, activeModules: list, activeModulePresetId: undefined };
    });
    setDraggingId(null);
    setDropTarget(null);
    setOverEndZone(false);
  };

  const handleDragEndCard = () => {
    setDraggingId(null);
    setDropTarget(null);
    setOverEndZone(false);
  };

  // Module Canvas Operations
  const handleToggleBuiltInModule = (moduleId: BuiltInModuleId) => {
    const def = getModuleDefinition(moduleId);
    if (!def) return;

    const alreadyActive = Boolean(
      activeWorkspace?.activeModules.some((m) => m.moduleId === moduleId)
    );
    if (
      !alreadyActive &&
      activeWorkspace?.mode === 'personal' &&
      !learningProgress.isExperiencedMode &&
      def.tier === 'smb'
    ) {
      setToastMessage(
        da
          ? 'Disse moduler hører til Virksomhed. Skift til Virksomhed eller lås op som øvet bruger i Budgetmoduler.'
          : 'These modules belong to Business. Switch to Business or unlock as an experienced user in Budget Modules.'
      );
      return;
    }

    updateActiveWorkspace((ws) => {
      const prefix = ws.id.slice(0, 10);
      const inModulesCanvas = ws.workspaceCanvasView === 'modules';

      if (moduleId === 'transfer-advisor' && inModulesCanvas) {
        const existingAdvisor = ws.activeModules.find(
          (m) => m.moduleId === 'transfer-advisor'
        );
        const visibleInModules = Boolean(
          existingAdvisor && !existingAdvisor.instanceId.endsWith('-mod-advisor')
        );
        if (visibleInModules) {
          // Hide Saldooverførsel & Forslag from Budgetmoduler while keeping it pinned on Matrix
          return {
            ...ws,
            activeModules: ws.activeModules.map((m) =>
              m.moduleId === 'transfer-advisor'
                ? { ...m, instanceId: `${prefix}-mod-advisor`, colSpan: 12 as GridSpan }
                : m
            ),
            activeModulePresetId: undefined,
          };
        }
        if (existingAdvisor) {
          // Promote matrix-pinned advisor so it also appears in Budgetmoduler
          return {
            ...ws,
            activeModules: ws.activeModules.map((m) =>
              m.moduleId === 'transfer-advisor'
                ? { ...m, instanceId: uid('mod-transfer-advisor') }
                : m
            ),
            activeModulePresetId: undefined,
          };
        }
      }

      const exists = ws.activeModules.some((m) => m.moduleId === moduleId);
      if (exists) {
        return {
          ...ws,
          activeModules: ws.activeModules.filter((m) => m.moduleId !== moduleId),
          activeModulePresetId: undefined,
        };
      }
      const nextPlacement: ModulePlacement = {
        instanceId:
          moduleId === 'transfer-advisor' && !inModulesCanvas
            ? `${prefix}-mod-advisor`
            : uid(`mod-${moduleId}`),
        moduleId,
        colSpan: def.defaultSpan,
      };
      const nextList =
        moduleId === 'transfer-advisor' || moduleId === 'kpi-strip'
          ? [nextPlacement, ...ws.activeModules]
          : [...ws.activeModules, nextPlacement];

      if (moduleId === 'vat-reserve' && ws.mode === 'personal') {
        return ws;
      }

      const isMatrixCore =
        moduleId === 'kpi-strip' ||
        moduleId === 'transfer-advisor' ||
        moduleId === 'annual-matrix' ||
        moduleId === 'vat-reserve';

      return {
        ...ws,
        activeModules: nextList,
        activeModulePresetId: undefined,
        workspaceCanvasView:
          !isMatrixCore && (ws.workspaceCanvasView ?? 'matrix') === 'matrix'
            ? 'modules'
            : ws.workspaceCanvasView,
      };
    });
  };

  const handleApplyBlockPreset = (
    moduleIds: BuiltInModuleId[],
    presetId?: string
  ) => {
    let appliedCount = 0;
    updateActiveWorkspace((ws) => {
      const prefix = ws.id.slice(0, 10);
      const existingMatrix = ws.activeModules.find(
        (m) => m.moduleId === 'annual-matrix'
      );
      const matrixPlacement: ModulePlacement = existingMatrix ?? {
        instanceId: `${prefix}-mod-matrix`,
        moduleId: 'annual-matrix',
        colSpan: 12,
      };
      const existingById = new Map<string, ModulePlacement>();
      const customPlacements: ModulePlacement[] = [];
      for (const placement of ws.activeModules) {
        if (placement.moduleId === 'custom-bucket') {
          customPlacements.push(placement);
        } else if (
          placement.moduleId !== 'annual-matrix' &&
          !existingById.has(placement.moduleId)
        ) {
          existingById.set(placement.moduleId, placement);
        }
      }

      const presetIncludesAdvisor = moduleIds.includes('transfer-advisor');
      const matrixPinnedAdvisor: ModulePlacement[] = presetIncludesAdvisor
        ? []
        : [
            {
              instanceId: `${prefix}-mod-advisor`,
              moduleId: 'transfer-advisor',
              colSpan: 12,
            },
          ];

      const nextBuiltIn: ModulePlacement[] = [];
      for (const moduleId of moduleIds) {
        if (moduleId === 'annual-matrix') continue;
        if (moduleId === 'vat-reserve' && ws.mode === 'personal') continue;
        const def = getModuleDefinition(moduleId);
        if (!def) continue;
        if (
          ws.mode === 'personal' &&
          !learningProgress.isExperiencedMode &&
          def.tier === 'smb'
        ) {
          continue;
        }
        const existing = existingById.get(moduleId);
        const keepExistingId =
          existing &&
          !(
            moduleId === 'transfer-advisor' &&
            existing.instanceId.endsWith('-mod-advisor')
          );
        nextBuiltIn.push({
          instanceId: keepExistingId ? existing.instanceId : uid(`mod-${moduleId}`),
          moduleId,
          colSpan: existing ? existing.colSpan : def.defaultSpan,
        });
      }

      appliedCount = nextBuiltIn.length;
      const isKnownBuiltInPreset =
        presetId === 'standard' ||
        presetId === 'fixed-terms' ||
        presetId === 'savings-buffer' ||
        presetId === 'business-vat';
      return {
        ...ws,
        activeModules: [
          ...matrixPinnedAdvisor,
          matrixPlacement,
          ...nextBuiltIn,
          ...customPlacements,
        ],
        activeModulePresetId: isKnownBuiltInPreset ? presetId : undefined,
      };
    });
    setToastMessage(
      da
        ? `Budgetmoduler opdateret (${appliedCount || moduleIds.length} aktive moduler).`
        : `Budget modules updated (${appliedCount || moduleIds.length} active modules).`
    );
  };

  const handleCreateCustomBucket = (
    title: string,
    subtitle: string,
    monthlyTargetDkk: number,
    colSpan: GridSpan
  ) => {
    const bucketId = uid('bucket');
    updateActiveWorkspace((ws) => ({
      ...ws,
      customBuckets: [
        ...ws.customBuckets,
        { id: bucketId, title, subtitle, monthlyTargetDkk, items: [] },
      ],
      activeModules: [
        ...ws.activeModules,
        {
          instanceId: uid('mod-custom'),
          moduleId: 'custom-bucket',
          colSpan,
          customBucketId: bucketId,
        },
      ],
      activeModulePresetId: undefined,
      workspaceCanvasView:
        (ws.workspaceCanvasView ?? 'matrix') === 'matrix'
          ? 'modules'
          : ws.workspaceCanvasView,
    }));
  };

  const handleSelectSpan = (instanceId: string, span: GridSpan) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      activeModules: ws.activeModules.map((mod) =>
        mod.instanceId === instanceId ? { ...mod, colSpan: span } : mod
      ),
      activeModulePresetId: undefined,
    }));
  };

  const handleRemoveModule = (instanceId: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      activeModules: ws.activeModules.filter((m) => m.instanceId !== instanceId),
      activeModulePresetId: undefined,
    }));
  };

  const handleChangeWorkspaceCanvasView = (nextView: WorkspaceCanvasView) => {
    if (nextView === 'modules') {
      pendingModuleScrollRef.current = true;
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
    updateActiveWorkspace((ws) => ({
      ...ws,
      workspaceCanvasView: nextView,
    }));
  };

  const handleApplyModuleWorkspacePreset = (
    preset: BuiltInModuleWorkspacePreset
  ) => {
    updateActiveWorkspace((ws) => {
      const prefix = ws.id.slice(0, 10);
      const existingMatrix = ws.activeModules.find(
        (m) => m.moduleId === 'annual-matrix'
      );
      const matrixPlacement: ModulePlacement = existingMatrix ?? {
        instanceId: `${prefix}-mod-matrix`,
        moduleId: 'annual-matrix',
        colSpan: 12,
      };
      const existingById = new Map<string, ModulePlacement>();
      const customPlacements: ModulePlacement[] = [];
      for (const m of ws.activeModules) {
        if (m.moduleId === 'custom-bucket') {
          customPlacements.push(m);
        } else if (m.moduleId !== 'annual-matrix' && !existingById.has(m.moduleId)) {
          existingById.set(m.moduleId, m);
        }
      }

      const presetIncludesAdvisor = preset.modules.some(
        (entry) => entry.moduleId === 'transfer-advisor'
      );
      const matrixPinnedAdvisor: ModulePlacement[] = presetIncludesAdvisor
        ? []
        : [
            {
              instanceId: `${prefix}-mod-advisor`,
              moduleId: 'transfer-advisor',
              colSpan: 12,
            },
          ];

      const nextPresetPlacements: ModulePlacement[] = [];
      for (const entry of preset.modules) {
        if (entry.moduleId === 'vat-reserve' && ws.mode === 'personal') continue;
        const def = getModuleDefinition(entry.moduleId);
        if (!def) continue;
        if (
          ws.mode === 'personal' &&
          !learningProgress.isExperiencedMode &&
          def.tier === 'smb'
        ) {
          continue;
        }
        const existing = existingById.get(entry.moduleId);
        const keepExistingId =
          existing &&
          !(
            entry.moduleId === 'transfer-advisor' &&
            existing.instanceId.endsWith('-mod-advisor')
          );
        nextPresetPlacements.push({
          instanceId: keepExistingId ? existing.instanceId : uid(`mod-${entry.moduleId}`),
          moduleId: entry.moduleId,
          colSpan: entry.colSpan,
        });
      }

      return {
        ...ws,
        activeModules: [
          ...matrixPinnedAdvisor,
          matrixPlacement,
          ...nextPresetPlacements,
          ...customPlacements,
        ],
        activeModulePresetId: preset.id,
      };
    });
    setToastMessage(
      da
        ? `Visning skiftet til "${preset.labelDa}".`
        : `Switched layout to "${preset.labelEn}".`
    );
  };

  const handleResetModuleWorkspaceToDefault = () => {
    updateActiveWorkspace((ws) => {
      const prefix = ws.id.slice(0, 10);
      const defaultPresetId = ws.mode === 'personal' ? 'standard' : 'business-vat';
      return {
        ...ws,
        activeModules: getDefaultModulesForMode(ws.mode, prefix),
        activeModulePresetId: defaultPresetId,
      };
    });
    setToastMessage(
      da
        ? 'Budgetmoduler nulstillet til standardvisning.'
        : 'Budget modules reset to default view.'
    );
  };

  const handleApplySavedModulePreset = (preset: SavedModulePreset) => {
    updateActiveWorkspace((ws) => {
      const prefix = ws.id.slice(0, 10);
      const existingMatrix = ws.activeModules.find(
        (m) => m.moduleId === 'annual-matrix'
      );
      const matrixPlacement: ModulePlacement = existingMatrix ?? {
        instanceId: `${prefix}-mod-matrix`,
        moduleId: 'annual-matrix',
        colSpan: 12,
      };
      const restored = preset.placements.filter((p) => {
        if (p.moduleId === 'annual-matrix') return false;
        if (p.moduleId === 'vat-reserve' && ws.mode === 'personal') return false;
        if (p.moduleId === 'custom-bucket') {
          return ws.customBuckets.some((b) => b.id === p.customBucketId);
        }
        return true;
      });
      const restoredHasAdvisor = restored.some(
        (p) => p.moduleId === 'transfer-advisor'
      );
      const matrixPinnedAdvisor: ModulePlacement[] = restoredHasAdvisor
        ? []
        : [
            {
              instanceId: `${prefix}-mod-advisor`,
              moduleId: 'transfer-advisor',
              colSpan: 12,
            },
          ];
      return {
        ...ws,
        activeModules: [...matrixPinnedAdvisor, matrixPlacement, ...restored],
        activeModulePresetId: preset.id,
      };
    });
    setToastMessage(
      da
        ? `Gemt visning "${preset.name}" indlæst.`
        : `Loaded saved view "${preset.name}".`
    );
  };

  const handleSaveCurrentModulePreset = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const presetId = uid('preset');
    const nowIso = new Date().toISOString();
    updateActiveWorkspace((ws) => {
      const placements = ws.activeModules
        .filter(
          (m) =>
            m.moduleId !== 'annual-matrix' &&
            !(
              m.moduleId === 'transfer-advisor' &&
              m.instanceId.endsWith('-mod-advisor')
            )
        )
        .map((m) => ({ ...m }));
      const nextPreset: SavedModulePreset = {
        id: presetId,
        name: trimmed,
        placements,
        updatedAt: nowIso,
      };
      return {
        ...ws,
        activeModulePresetId: presetId,
        savedModulePresets: [...(ws.savedModulePresets ?? []), nextPreset],
      };
    });
    setToastMessage(
      da
        ? `Visningen "${trimmed}" er gemt lokalt for dette budget.`
        : `View "${trimmed}" saved locally for this budget.`
    );
  };

  const handleDeleteSavedModulePreset = (presetId: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      activeModulePresetId:
        ws.activeModulePresetId === presetId ? undefined : ws.activeModulePresetId,
      savedModulePresets: (ws.savedModulePresets ?? []).filter(
        (p) => p.id !== presetId
      ),
    }));
  };

  // Financial Entity Mutations
  const handleUpdateBudgetLimit = (budgetId: string, newLimitDkk: number) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      budgets: ws.budgets.map((b) =>
        b.id === budgetId ? { ...b, monthlyLimitDkk: newLimitDkk } : b
      ),
    }));
  };

  const handleAddBudgetCategory = (
    name: string,
    group: BudgetGroup,
    limitDkk: number
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      budgets: [...ws.budgets, { id: uid('cat'), name, group, monthlyLimitDkk: limitDkk }],
    }));
  };

  const handleDeleteBudgetCategory = (budgetId: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      budgets: ws.budgets.filter((b) => b.id !== budgetId),
    }));
  };

  const handleUpdateVatReserve = (newReserveDkk: number) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      vatReserveAllocatedDkk: newReserveDkk,
    }));
  };

  const handleUpdateCashBalance = (newBalanceDkk: number) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      cashBalanceDkk: newBalanceDkk,
    }));
  };

  const handleUpdatePayrollGross = (id: string, grossMonthlyDkk: number) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      payroll: ws.payroll.map((p) =>
        p.id === id
          ? { ...p, grossMonthlyDkk, atpFerieDkk: Math.round(grossMonthlyDkk * 0.04) }
          : p
      ),
    }));
  };

  const handleAddPayroll = (entry: Omit<PayrollEntry, 'id'>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      payroll: [...ws.payroll, { ...entry, id: uid('pay') }],
    }));
  };

  const handleDeletePayroll = (id: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      payroll: ws.payroll.filter((p) => p.id !== id),
    }));
  };

  const handleUpdateGoalField = (
    goalId: string,
    field: 'currentDkk' | 'targetDkk' | 'monthlyContributionDkk',
    valueDkk: number
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      savingsGoals: ws.savingsGoals.map((g) =>
        g.id === goalId ? { ...g, [field]: valueDkk } : g
      ),
    }));
  };

  const handleAddGoal = (goal: Omit<SavingsGoal, 'id'>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      savingsGoals: [...ws.savingsGoals, { ...goal, id: uid('goal') }],
    }));
  };

  const handleDeleteGoal = (goalId: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      savingsGoals: ws.savingsGoals.filter((g) => g.id !== goalId),
    }));
  };

  const handleAddTransaction = (tx: Omit<Transaction, 'id'>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      transactions: [{ ...tx, id: uid('tx') }, ...ws.transactions],
    }));
  };

  const handleUpdateTransaction = (txId: string, updated: Omit<Transaction, 'id'>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      transactions: ws.transactions.map((tItem) =>
        tItem.id === txId
          ? {
              ...updated,
              id: txId,
              annualItemId: updated.annualItemId ?? getLinkedAnnualItemId(tItem),
            }
          : tItem
      ),
    }));
  };

  const handleUpdateTransactionAmount = (txId: string, newNetDkk: number) => {
    updateActiveWorkspace((ws) => {
      const targetTx = ws.transactions.find((tx) => tx.id === txId);
      let nextAnnualItems = ws.annualPlan.items;

      const nextTransactions = ws.transactions.map((tx) => {
        if (tx.id !== txId) return tx;
        const nextEntered =
          tx.vatRateCode === '25' && tx.amountInputMode === 'gross'
            ? Math.round(newNetDkk * 1.25 * 100) / 100
            : newNetDkk;
        const breakdown = computeVatBreakdown(
          nextEntered,
          tx.amountInputMode,
          tx.vatRateCode
        );

        const linkedAnnualId = getLinkedAnnualItemId(tx);
        if (linkedAnnualId) {
          const monthMatch = /^\d{4}-(\d{2})-\d{2}/.exec(tx.date);
          const mIdx = monthMatch ? parseInt(monthMatch[1], 10) - 1 : -1;
          if (mIdx >= 0 && mIdx <= 11) {
            nextAnnualItems = ws.annualPlan.items.map((item) => {
              if (item.id !== linkedAnnualId) return item;
              const nextMonthly = [...item.monthlyAmountsDkk];
              nextMonthly[mIdx] = Math.max(0, nextEntered);
              return { ...item, monthlyAmountsDkk: nextMonthly };
            });
          }
        }

        return {
          ...tx,
          annualItemId: linkedAnnualId,
          amountDkk: breakdown.netDkk,
          enteredAmountDkk: nextEntered,
        };
      });

      if (!targetTx) return ws;
      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          items: nextAnnualItems,
        },
        transactions: nextTransactions,
      };
    });
  };

  const handleDeleteTransaction = (txId: string) => {
    updateActiveWorkspace((ws) => {
      const targetTx = ws.transactions.find((tItem) => tItem.id === txId);
      let nextAnnualItems = ws.annualPlan.items;

      const linkedAnnualId = targetTx ? getLinkedAnnualItemId(targetTx) : undefined;
      if (targetTx && linkedAnnualId) {
        const monthMatch = /^\d{4}-(\d{2})-\d{2}/.exec(targetTx.date);
        const mIdx = monthMatch ? parseInt(monthMatch[1], 10) - 1 : -1;
        if (mIdx >= 0 && mIdx <= 11) {
          nextAnnualItems = ws.annualPlan.items
            .map((item) => {
              if (item.id !== linkedAnnualId) return item;
              const nextMonthly = [...item.monthlyAmountsDkk];
              nextMonthly[mIdx] = 0;
              return { ...item, monthlyAmountsDkk: nextMonthly };
            })
            .filter((item) => item.monthlyAmountsDkk.some((v) => v > 0.005));
        }
      }

      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          items: nextAnnualItems,
        },
        transactions: ws.transactions.filter((tItem) => tItem.id !== txId),
      };
    });
  };

  const handleCycleTransactionStatus = (txId: string) => {
    if (!activeWorkspace) return;
    const cycle =
      activeWorkspace.mode === 'personal'
        ? STATUS_CYCLE_PERSONAL
        : STATUS_CYCLE_BUSINESS;
    updateActiveWorkspace((ws) => ({
      ...ws,
      transactions: ws.transactions.map((tItem) => {
        if (tItem.id !== txId) return tItem;
        const idx = cycle.indexOf(tItem.status);
        return { ...tItem, status: cycle[(idx + 1) % cycle.length] };
      }),
    }));
  };

  const handleImportCsvRows = (
    items: ImportedCsvLineItem[],
    options: { syncToAnnualMatrix: boolean }
  ) => {
    updateActiveWorkspace((ws) => {
      const existingBudgetByName = new Map(ws.budgets.map((b) => [b.name, b]));
      const newBudgets = [...ws.budgets];
      const addedExpenseMonthlyTotals: Record<string, number> = {};

      for (const item of items) {
        if (item.type === 'expense') {
          const annualSum = item.monthlyAmountsDkk.reduce((s, v) => s + (v > 0 ? v : 0), 0);
          const monthlyEquivalent =
            annualSum > 0 ? Math.round((annualSum / 12) * 100) / 100 : item.ledgerAmountDkk;
          addedExpenseMonthlyTotals[item.category] =
            (addedExpenseMonthlyTotals[item.category] ?? 0) + monthlyEquivalent;
        }
      }

      for (const [catName, monthlyAmt] of Object.entries(addedExpenseMonthlyTotals)) {
        const existing = existingBudgetByName.get(catName);
        if (!existing) {
          newBudgets.push({
            id: uid('cat-csv'),
            name: catName,
            group: ws.mode === 'personal' ? 'variable' : 'opex',
            monthlyLimitDkk: Math.max(500, Math.ceil(monthlyAmt / 100) * 100),
          });
        } else if (existing.monthlyLimitDkk === 0) {
          const idx = newBudgets.findIndex((b) => b.id === existing.id);
          if (idx >= 0) {
            newBudgets[idx] = {
              ...newBudgets[idx],
              monthlyLimitDkk: Math.max(500, Math.ceil(monthlyAmt / 100) * 100),
            };
          }
        }
      }

      let nextAnnualItems = [...ws.annualPlan.items];
      const importedAnnualIdByIndex: Array<string | undefined> = [];
      if (options.syncToAnnualMatrix) {
        const importedAnnualItems: AnnualBudgetLineItem[] = items.map((item, idx) => {
          const annId = uid('ann-csv');
          importedAnnualIdByIndex[idx] = annId;
          return {
            id: annId,
            title: item.description,
            category: item.category,
            type: item.type,
            amountInputMode: item.amountInputMode,
            vatRateCode: item.vatRateCode,
            taxTag: item.taxTag,
            frequency: item.frequency,
            paymentTiming: item.paymentTiming,
            notes:
              item.frequencyNote ??
              (item.frequency === 'one_time'
                ? `CSV (${item.ledgerDate})`
                : 'CSV (12 mdr.)'),
            monthlyAmountsDkk: [...item.monthlyAmountsDkk],
          };
        });
        nextAnnualItems = [...nextAnnualItems, ...importedAnnualItems];
      }

      const buildDateForMonth = (
        year: number,
        monthIdx: number,
        timing: Transaction['paymentTiming']
      ): string => {
        const mm = String(monthIdx + 1).padStart(2, '0');
        if (timing === 'last_banking_day') {
          const lastDay = new Date(year, monthIdx + 1, 0).getDate();
          const day = Math.min(30, lastDay);
          return `${year}-${mm}-${String(day).padStart(2, '0')}`;
        }
        const dd = timing === 'mid_month' ? '15' : '01';
        return `${year}-${mm}-${dd}`;
      };

      const importedTransactions: Transaction[] = [];
      items.forEach((item, itemIdx) => {
        const linkedAnnualId = importedAnnualIdByIndex[itemIdx];
        const activeMonths = item.monthlyAmountsDkk
          .map((amt, mIdx) => ({ amt, mIdx }))
          .filter((entry) => entry.amt > 0);

        if (activeMonths.length > 1) {
          for (const { amt, mIdx } of activeMonths) {
            const breakdown = computeVatBreakdown(
              amt,
              item.amountInputMode,
              item.vatRateCode
            );
            importedTransactions.push({
              id: uid('csv'),
              annualItemId: linkedAnnualId,
              date: buildDateForMonth(ws.annualPlan.year, mIdx, item.paymentTiming),
              description: item.description,
              category: item.category,
              type: item.type,
              amountDkk: breakdown.netDkk,
              enteredAmountDkk: amt,
              amountInputMode: item.amountInputMode,
              vatRateCode: item.vatRateCode,
              taxTag: item.taxTag,
              vatApplicable: item.vatRateCode === '25',
              paymentTiming: item.paymentTiming,
              status: 'cleared',
            });
          }
        } else if (activeMonths.length === 1) {
          const { amt, mIdx } = activeMonths[0];
          const breakdown = computeVatBreakdown(
            amt,
            item.amountInputMode,
            item.vatRateCode
          );
          const ledgerMonth = parseInt(item.ledgerDate.split('-')[1] ?? '0', 10) - 1;
          const resolvedDate =
            ledgerMonth === mIdx
              ? item.ledgerDate
              : buildDateForMonth(ws.annualPlan.year, mIdx, item.paymentTiming);

          importedTransactions.push({
            id: uid('csv'),
            annualItemId: linkedAnnualId,
            date: resolvedDate,
            description: item.description,
            category: item.category,
            type: item.type,
            amountDkk: breakdown.netDkk,
            enteredAmountDkk: amt,
            amountInputMode: item.amountInputMode,
            vatRateCode: item.vatRateCode,
            taxTag: item.taxTag,
            vatApplicable: item.vatRateCode === '25',
            paymentTiming: item.paymentTiming,
            status: 'cleared',
          });
        } else {
          const breakdown = computeVatBreakdown(
            item.ledgerAmountDkk,
            item.amountInputMode,
            item.vatRateCode
          );
          importedTransactions.push({
            id: uid('csv'),
            annualItemId: linkedAnnualId,
            date: item.ledgerDate,
            description: item.description,
            category: item.category,
            type: item.type,
            amountDkk: breakdown.netDkk,
            enteredAmountDkk: item.ledgerAmountDkk,
            amountInputMode: item.amountInputMode,
            vatRateCode: item.vatRateCode,
            taxTag: item.taxTag,
            vatApplicable: item.vatRateCode === '25',
            paymentTiming: item.paymentTiming,
            status: 'cleared',
          });
        }
      });

      // Keep newest dates first so the ledger reads naturally
      importedTransactions.sort((a, b) => b.date.localeCompare(a.date));

      // Default to grouped-by-category 12-month overview after CSV import when multiple expenses exist
      const expenseCatCounts = new Map<string, number>();
      for (const annItem of nextAnnualItems) {
        if (annItem.type !== 'expense') continue;
        const catKey = (annItem.category || 'Drift').trim().toLowerCase();
        expenseCatCounts.set(catKey, (expenseCatCounts.get(catKey) ?? 0) + 1);
      }
      const hasSharedExpenseCategory = Array.from(expenseCatCounts.values()).some(
        (count) => count >= 2
      );
      const importedExpenseCount = items.filter((it) => it.type === 'expense').length;
      const shouldGroupExpenses =
        hasSharedExpenseCategory || importedExpenseCount >= 2;

      return {
        ...ws,
        builderViewMode: 'full',
        matrixViewMode: shouldGroupExpenses ? 'full' : ws.matrixViewMode,
        matrixGroupingMode: shouldGroupExpenses ? 'grouped' : ws.matrixGroupingMode,
        budgets: newBudgets,
        annualPlan: {
          ...ws.annualPlan,
          items: nextAnnualItems,
        },
        transactions: [...importedTransactions, ...ws.transactions],
      };
    });

    const totalLedgerEntries = items.reduce((sum, item) => {
      const activeCount = item.monthlyAmountsDkk.filter((v) => v > 0).length;
      return sum + Math.max(1, activeCount);
    }, 0);

    setToastMessage(
      da
        ? `Importerede ${items.length} budgetlinjer (${totalLedgerEntries} forfaldsposteringer) lokalt til ${activeWorkspace?.workspaceName ?? ''}.`
        : `Imported ${items.length} budget lines (${totalLedgerEntries} scheduled entries) locally into ${activeWorkspace?.workspaceName ?? ''}.`
    );
  };

  const handleUpdateQuarter = (
    quarterId: string,
    field: 'projectedRevenueDkk' | 'projectedExpensesDkk',
    valueDkk: number
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      quarterlyProjection: ws.quarterlyProjection.map((q) =>
        q.id === quarterId ? { ...q, [field]: valueDkk } : q
      ),
    }));
  };

  const handleUpdateSubscriptionCost = (id: string, monthlyCostDkk: number) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      subscriptions: ws.subscriptions.map((s) =>
        s.id === id ? { ...s, monthlyCostDkk } : s
      ),
    }));
  };

  const handleToggleSubscriptionActive = (id: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      subscriptions: ws.subscriptions.map((s) =>
        s.id === id ? { ...s, active: !s.active } : s
      ),
    }));
  };

  const handleAddSubscription = (sub: Omit<RecurringSubscription, 'id'>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      subscriptions: [...ws.subscriptions, { ...sub, id: uid('sub') }],
    }));
  };

  const handleDeleteSubscription = (id: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      subscriptions: ws.subscriptions.filter((s) => s.id !== id),
    }));
  };

  const handleUpdateDepartment = (
    id: string,
    field: 'monthlyBudgetDkk' | 'nonPayrollSpendDkk',
    valueDkk: number
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      departmentBudgets: ws.departmentBudgets.map((d) =>
        d.id === id ? { ...d, [field]: valueDkk } : d
      ),
    }));
  };

  const handleAddDepartment = (dept: Omit<DepartmentBudget, 'id'>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      departmentBudgets: [...ws.departmentBudgets, { ...dept, id: uid('dept') }],
    }));
  };

  const handleDeleteDepartment = (id: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      departmentBudgets: ws.departmentBudgets.filter((d) => d.id !== id),
    }));
  };

  const handleUpdateApArAmount = (id: string, amountDkk: number) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      apArItems: ws.apArItems.map((i) =>
        i.id === id ? { ...i, amountDkk } : i
      ),
    }));
  };

  const handleCycleApArStatus = (id: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      apArItems: ws.apArItems.map((i) => {
        if (i.id !== id) return i;
        const idx = APAR_STATUS_CYCLE.indexOf(i.status);
        return {
          ...i,
          status: APAR_STATUS_CYCLE[(idx + 1) % APAR_STATUS_CYCLE.length],
        };
      }),
    }));
  };

  const handleAddApArItem = (item: Omit<ApArItem, 'id'>) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      apArItems: [{ ...item, id: uid('apar') }, ...ws.apArItems],
    }));
  };

  const handleDeleteApArItem = (id: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      apArItems: ws.apArItems.filter((i) => i.id !== id),
    }));
  };

  const handleUpdatePnlAdjustment = (
    field: keyof PnlAdjustments,
    valueDkk: number
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      pnlAdjustments: {
        ...ws.pnlAdjustments,
        [field]: valueDkk,
      },
    }));
  };

  const handleAddCustomBucketItem = (
    bucketId: string,
    label: string,
    amountDkk: number
  ) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      customBuckets: ws.customBuckets.map((b) =>
        b.id === bucketId
          ? { ...b, items: [...b.items, { id: uid('item'), label, amountDkk }] }
          : b
      ),
    }));
  };

  const handleDeleteCustomBucketItem = (bucketId: string, itemId: string) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      customBuckets: ws.customBuckets.map((b) =>
        b.id === bucketId
          ? { ...b, items: b.items.filter((i) => i.id !== itemId) }
          : b
      ),
    }));
  };

  // Helper: sync an AnnualBudgetLineItem's 1–12 month values into Posteringer & Budgetlinjer
  const syncAnnualItemToTransactions = (
    ws: WorkspaceDataset,
    item: AnnualBudgetLineItem,
    prevItem?: AnnualBudgetLineItem | null,
    removeStandaloneTxId?: string | null
  ): Transaction[] => {
    const year = ws.annualPlan.year || new Date().getFullYear();
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIdx = now.getMonth();

    const buildDateForMonth = (
      monthIdx: number,
      timing: AnnualBudgetLineItem['paymentTiming']
    ): string => {
      const mm = String(monthIdx + 1).padStart(2, '0');
      if (timing === 'last_banking_day') {
        const lastDay = new Date(year, monthIdx + 1, 0).getDate();
        const day = Math.min(30, lastDay);
        return `${year}-${mm}-${String(day).padStart(2, '0')}`;
      }
      const dd = timing === 'mid_month' ? '15' : '01';
      return `${year}-${mm}-${dd}`;
    };

    const isSavingsItem = (it: AnnualBudgetLineItem): boolean => {
      if (it.type === 'income') return false;
      if (typeof it.isSavings === 'boolean') return it.isSavings;
      const savingsCats = new Set(
        ws.budgets
          .filter((b) => b.group === 'savings')
          .map((b) => b.name.trim().toLowerCase())
      );
      const normCat = it.category.trim().toLowerCase();
      if (normCat && savingsCats.has(normCat)) return true;
      const combined = `${normCat} ${it.title.trim().toLowerCase()}`;
      return [
        'opsparing',
        'månedsopsparing',
        'savings',
        'aktiesparekonto',
        'aldersopsparing',
        'pension',
        'buffer',
        'nødfond',
        'emergency fund',
        'investering',
      ].some((kw) => combined.includes(kw));
    };

    // Preserve existing cleared/scheduled status per month if already synced
    const existingStatusByMonth = new Map<number, Transaction['status']>();
    for (const tx of ws.transactions) {
      if (getLinkedAnnualItemId(tx) === item.id) {
        const mMatch = /^\d{4}-(\d{2})-\d{2}/.exec(tx.date);
        if (mMatch) {
          const mIdx = parseInt(mMatch[1], 10) - 1;
          if (mIdx >= 0 && mIdx <= 11) {
            existingStatusByMonth.set(mIdx, tx.status);
          }
        }
      }
    }

    const isCsvAnnualItem = item.id.startsWith('ann-csv');
    const prevTitleLower = prevItem?.title.trim().toLowerCase() ?? '';
    const prevCatLower = prevItem?.category.trim().toLowerCase() ?? '';

    const remainingTransactions = ws.transactions.filter((tx) => {
      if (getLinkedAnnualItemId(tx) === item.id) return false;
      if (removeStandaloneTxId && tx.id === removeStandaloneTxId) return false;
      // If editing a CSV-imported annual item, replace its legacy csv- rows too so Posteringer stays clean
      if (
        isCsvAnnualItem &&
        prevItem &&
        tx.id.startsWith('csv-') &&
        tx.description.trim().toLowerCase() === prevTitleLower &&
        tx.category.trim().toLowerCase() === prevCatLower &&
        tx.type === prevItem.type
      ) {
        return false;
      }
      return true;
    });

    const txType: Transaction['type'] =
      item.type === 'income'
        ? 'income'
        : isSavingsItem(item)
          ? 'savings'
          : 'expense';

    const generatedTransactions: Transaction[] = [];
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const amt = item.monthlyAmountsDkk[mIdx] ?? 0;
      if (amt <= 0.005) continue;
      const breakdown = computeVatBreakdown(
        amt,
        item.amountInputMode,
        item.vatRateCode
      );
      const defaultStatus: Transaction['status'] =
        year < currentYear || (year === currentYear && mIdx <= currentMonthIdx)
          ? 'cleared'
          : 'scheduled';

      generatedTransactions.push({
        id: `ann-tx-${item.id}-m${mIdx + 1}`,
        annualItemId: item.id,
        date: buildDateForMonth(mIdx, item.paymentTiming),
        description: item.title,
        category: item.category,
        type: txType,
        amountDkk: breakdown.netDkk,
        enteredAmountDkk: amt,
        amountInputMode: item.amountInputMode,
        vatRateCode: item.vatRateCode,
        taxTag: item.taxTag,
        vatApplicable: item.vatRateCode === '25',
        paymentTiming: item.paymentTiming,
        status: existingStatusByMonth.get(mIdx) ?? defaultStatus,
      });
    }

    return [...generatedTransactions, ...remainingTransactions];
  };

  // 12-Month Annual Budget & Saldooverførsel Mutations
  const handleSaveAnnualItem = (
    itemData: Omit<AnnualBudgetLineItem, 'id'>,
    editingId?: string
  ) => {
    const promoteTxId = annualEntryModal.sourceTransactionId ?? null;
    updateActiveWorkspace((ws) => {
      const existing = ws.annualPlan.items;
      const isExistingAnnual =
        Boolean(editingId) && existing.some((it) => it.id === editingId);
      const prevItem = isExistingAnnual
        ? existing.find((it) => it.id === editingId) ?? null
        : null;
      const savedId = isExistingAnnual && editingId ? editingId : uid('ann');
      const savedItem: AnnualBudgetLineItem = { ...itemData, id: savedId };

      const nextItems = isExistingAnnual
        ? existing.map((it) => (it.id === savedId ? savedItem : it))
        : [...existing, savedItem];

      const nextTransactions = syncAnnualItemToTransactions(
        ws,
        savedItem,
        prevItem,
        promoteTxId
      );

      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          items: nextItems,
        },
        transactions: nextTransactions,
      };
    });
  };

  const handleOpenAnnualEditorFromTransaction = (tx: Transaction) => {
    if (!activeWorkspace) return;
    // 1. If already linked to an annualPlan item, edit that item directly
    const linkedAnnualId = getLinkedAnnualItemId(tx);
    if (linkedAnnualId) {
      const linked = activeWorkspace.annualPlan.items.find(
        (it) => it.id === linkedAnnualId
      );
      if (linked) {
        setAnnualEntryModal({
          open: true,
          initialType:
            linked.type === 'income'
              ? 'income'
              : linked.isSavings
                ? 'savings'
                : 'expense',
          editingItem: linked,
          sourceTransactionId: null,
        });
        return;
      }
    }

    // 2. If CSV-imported transaction matches an ann-csv item, edit that item
    if (tx.id.startsWith('csv-')) {
      const txDesc = tx.description.trim().toLowerCase();
      const txCat = tx.category.trim().toLowerCase();
      const matchedCsvItem = activeWorkspace.annualPlan.items.find(
        (it) =>
          it.id.startsWith('ann-csv') &&
          it.title.trim().toLowerCase() === txDesc &&
          it.category.trim().toLowerCase() === txCat
      );
      if (matchedCsvItem) {
        setAnnualEntryModal({
          open: true,
          initialType: matchedCsvItem.type === 'income' ? 'income' : 'expense',
          editingItem: matchedCsvItem,
          sourceTransactionId: null,
        });
        return;
      }
    }

    // 3. Standalone dated transaction -> open in 1-12 month editor and promote cleanly on save
    let monthIdx = new Date().getMonth();
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(tx.date ?? '');
    if (dateMatch) {
      const m = parseInt(dateMatch[2], 10);
      if (!Number.isNaN(m) && m >= 1 && m <= 12) monthIdx = m - 1;
    }
    const monthlyAmountsDkk = new Array<number>(12).fill(0);
    monthlyAmountsDkk[monthIdx] = Math.max(
      0,
      typeof tx.enteredAmountDkk === 'number' && !Number.isNaN(tx.enteredAmountDkk)
        ? tx.enteredAmountDkk
        : tx.amountDkk
    );

    const virtualItem: AnnualBudgetLineItem = {
      id: `__tx_edit__${tx.id}`,
      title: tx.description,
      category: tx.category,
      type: tx.type === 'income' ? 'income' : 'expense',
      isSavings: tx.type === 'savings',
      amountInputMode: tx.amountInputMode,
      vatRateCode: tx.vatRateCode,
      taxTag: tx.taxTag,
      frequency: 'one_time',
      paymentTiming:
        tx.paymentTiming ??
        (tx.type === 'income' ? 'last_banking_day' : 'first_banking_day'),
      notes: '',
      monthlyAmountsDkk,
    };

    setAnnualEntryModal({
      open: true,
      initialType: tx.type,
      editingItem: virtualItem,
      sourceTransactionId: tx.id,
    });
  };

  const handleDeleteAnnualItem = (itemId: string) => {
    updateActiveWorkspace((ws) => {
      const target = ws.annualPlan.items.find((it) => it.id === itemId);
      const isCsv = itemId.startsWith('ann-csv');
      const targetTitle = target?.title.trim().toLowerCase() ?? '';
      const targetCat = target?.category.trim().toLowerCase() ?? '';

      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          items: ws.annualPlan.items.filter((it) => it.id !== itemId),
        },
        transactions: ws.transactions.filter((tx) => {
          if (getLinkedAnnualItemId(tx) === itemId) return false;
          if (
            isCsv &&
            target &&
            tx.id.startsWith('csv-') &&
            tx.description.trim().toLowerCase() === targetTitle &&
            tx.category.trim().toLowerCase() === targetCat &&
            tx.type === target.type
          ) {
            return false;
          }
          return true;
        }),
      };
    });
  };

  const handleUpdateAnnualItemMonthCell = (
    itemId: string,
    monthIndex: number,
    newEnteredDkk: number
  ) => {
    if (monthIndex < 0 || monthIndex > 11) return;
    updateActiveWorkspace((ws) => {
      const prevItem = ws.annualPlan.items.find((it) => it.id === itemId);
      if (!prevItem) return ws;
      const nextMonthly = [...prevItem.monthlyAmountsDkk];
      nextMonthly[monthIndex] = Math.max(0, newEnteredDkk);
      const updatedItem: AnnualBudgetLineItem = {
        ...prevItem,
        monthlyAmountsDkk: nextMonthly,
      };
      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          items: ws.annualPlan.items.map((it) =>
            it.id === itemId ? updatedItem : it
          ),
        },
        transactions: syncAnnualItemToTransactions(ws, updatedItem, prevItem),
      };
    });
  };

  const handleUpdateAnnualTransferMonth = (
    monthIndex: number,
    newTransferDkk: number
  ) => {
    if (monthIndex < 0 || monthIndex > 11) return;
    updateActiveWorkspace((ws) => {
      const nextTransfers = [...ws.annualPlan.monthlyTransfersDkk];
      nextTransfers[monthIndex] = Math.max(0, newTransferDkk);
      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          monthlyTransfersDkk: nextTransfers,
        },
      };
    });
  };

  const handleApplySuggestedTransfer = (
    monthlyTransferDkk: number,
    resetOpeningBalance = false
  ) => {
    const cleanVal = Math.max(0, Math.round(monthlyTransferDkk));
    markScenarioTested();
    updateActiveWorkspace((ws) => ({
      ...ws,
      annualPlan: {
        ...ws.annualPlan,
        openingBalanceDkk: resetOpeningBalance ? 0 : ws.annualPlan.openingBalanceDkk,
        monthlyTransfersDkk: new Array<number>(12).fill(cleanVal),
      },
    }));
    setToastMessage(t(lang, 'annualToastApplied'));
  };

  const handleApplySuggestedOpeningBalance = (
    newTotalOpeningDkk: number,
    resetTransfers = false
  ) => {
    const cleanTarget = Math.max(0, Math.round(newTotalOpeningDkk));
    markScenarioTested();
    updateActiveWorkspace((ws) => {
      const linkedReserveDkk = isVatAndTaxEnabled(ws)
        ? getStartupLiquidityReserveDkk(ws.startupBudget)
        : 0;
      const manualOpeningDelta = round2(cleanTarget - linkedReserveDkk);
      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          openingBalanceDkk: manualOpeningDelta,
          monthlyTransfersDkk: resetTransfers
            ? new Array<number>(12).fill(0)
            : ws.annualPlan.monthlyTransfersDkk,
        },
      };
    });
    setToastMessage(t(lang, 'annualToastOpeningApplied'));
  };

  const handleResetAnnualTransfers = () => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      annualPlan: {
        ...ws.annualPlan,
        monthlyTransfersDkk: new Array<number>(12).fill(0),
      },
    }));
    setToastMessage(t(lang, 'annualToastResetTransfers'));
  };

  const handleUpdateAnnualOpeningBalance = (newTotalOpeningDkk: number) => {
    if (newTotalOpeningDkk !== 0) {
      markScenarioTested();
    }
    updateActiveWorkspace((ws) => {
      const linkedReserveDkk = isVatAndTaxEnabled(ws)
        ? getStartupLiquidityReserveDkk(ws.startupBudget)
        : 0;
      const manualOpeningDelta = round2(newTotalOpeningDkk - linkedReserveDkk);
      return {
        ...ws,
        annualPlan: {
          ...ws.annualPlan,
          openingBalanceDkk: manualOpeningDelta,
        },
      };
    });
  };

  const handleUpdateAnnualTargetReserve = (newTargetReserveDkk: number) => {
    updateActiveWorkspace((ws) => ({
      ...ws,
      annualPlan: {
        ...ws.annualPlan,
        targetReserveDkk: Math.max(0, newTargetReserveDkk),
      },
    }));
  };

  const handleUpdateAnnualCreditLimit = (newCreditLimitDkk: number) => {
    const normalized = Math.max(0, newCreditLimitDkk);
    if (normalized > 0) {
      markScenarioTested();
    }
    updateActiveWorkspace((ws) => ({
      ...ws,
      annualPlan: {
        ...ws.annualPlan,
        creditLimitDkk: normalized,
      },
    }));
  };

  const renderModule = (
    placement: ModulePlacement,
    options?: {
      forceFullWidth?: boolean;
      hideWidthToggle?: boolean;
      allowJumpToMatrix?: boolean;
    }
  ) => {
    if (!activeWorkspace || !metrics) return null;
    const isDragging = draggingId === placement.instanceId;
    const isDropTarget =
      dropTarget?.instanceId === placement.instanceId &&
      draggingId !== placement.instanceId;
    const dropPosition = isDropTarget ? dropTarget.position : null;

    const sharedDndProps = {
      instanceId: placement.instanceId,
      language: lang,
      colSpan: placement.colSpan,
      forceFullWidth: options?.forceFullWidth,
      hideWidthToggle: options?.hideWidthToggle,
      isDragging,
      isDropTarget,
      dropPosition,
      onDragStartCard: handleDragStartCard,
      onDragOverCard: handleDragOverCard,
      onDropOnCard: handleDropOnCard,
      onDragEndCard: handleDragEndCard,
      onSelectSpan: (span: GridSpan) => handleSelectSpan(placement.instanceId, span),
      onRemove: () => handleRemoveModule(placement.instanceId),
    };

    const syncedLabel = da ? 'Indgår i 12-mdr. matrix' : 'Synced with 12-mo. matrix';
    const jumpToMatrix = options?.allowJumpToMatrix
      ? () => handleChangeWorkspaceCanvasView('matrix')
      : undefined;

    const activeBudgetPeriod = resolveWorkspacePeriodLabel(activeWorkspace);
    const activeBudgetYear = resolveWorkspaceYear(activeWorkspace);

    if (placement.moduleId === 'custom-bucket') {
      const bucket = activeWorkspace.customBuckets.find(
        (b) => b.id === placement.customBucketId
      );
      if (!bucket) return null;
      return (
        <WidgetFrame
          key={placement.instanceId}
          title={`${bucket.title} (${activeBudgetPeriod})`}
          subtitle={
            bucket.subtitle
              ? `${activeBudgetPeriod} · ${bucket.subtitle}`
              : activeBudgetPeriod
          }
          helpText={
            da
              ? 'Et brugerdefineret budgetmodul til dine egne poster og et fast månedligt mål. Tilføj eller fjern poster direkte i modulet.'
              : 'A custom budget module for your own line items and monthly target. Add or remove items directly inside the module.'
          }
          blockKindLabel={da ? 'Udvidelsesmodul' : 'Extension module'}
          accentClass="bg-[#475569]"
          allowedSpans={[6, 12]}
          {...sharedDndProps}
        >
          <CustomBucketWidget
            bucket={bucket}
            language={lang}
            currency={state.currency}
            eurRate={state.eurRate}
            onAddItem={handleAddCustomBucketItem}
            onDeleteItem={handleDeleteCustomBucketItem}
          />
        </WidgetFrame>
      );
    }

    const def = getModuleDefinition(placement.moduleId);
    if (!def) return null;

    const blockKindLabel =
      def.tier === 'core'
        ? da
          ? 'Basismodul'
          : 'Core module'
        : da
        ? 'Udvidelsesmodul'
        : 'Extension module';

    const accentClass =
      def.id === 'annual-matrix'
        ? 'bg-[#157A5B]'
        : def.id === 'transfer-advisor'
        ? 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120]'
        : def.id === 'savings-goals'
        ? 'bg-[#1A6B62]'
        : def.id === 'cashflow-chart' ||
          def.id === 'budget-allocation' ||
          def.id === 'subscription-audit'
        ? 'bg-[#B42840]'
        : def.id === 'vat-reserve' || def.tier === 'smb'
        ? 'bg-[#3A4C86]'
        : 'bg-[#475569]';

    const activeSubsCount = activeWorkspace.subscriptions.filter(
      (s) => s.active && s.monthlyCostDkk > 0
    ).length;
    const activeGoalsCount = activeWorkspace.savingsGoals.filter(
      (g) => g.monthlyContributionDkk > 0
    ).length;

    const matrixSyncMeta: {
      matrixSyncLabel?: string;
      matrixSyncDetail?: string;
      onOpenMatrixView?: () => void;
    } = (() => {
      switch (placement.moduleId) {
        case 'annual-matrix':
          return {};
        case 'subscription-audit':
          return {
            matrixSyncLabel: syncedLabel,
            matrixSyncDetail: da
              ? `${activeSubsCount} aktive aftaler`
              : `${activeSubsCount} active subscriptions`,
            onOpenMatrixView: jumpToMatrix,
          };
        case 'transactions':
          return {
            matrixSyncLabel: syncedLabel,
            matrixSyncDetail: da
              ? `${activeWorkspace.transactions.length} posteringer`
              : `${activeWorkspace.transactions.length} entries`,
            onOpenMatrixView: jumpToMatrix,
          };
        case 'savings-goals':
          return {
            matrixSyncLabel: syncedLabel,
            matrixSyncDetail: da
              ? `${activeGoalsCount} mål med månedligt indskud`
              : `${activeGoalsCount} goals with monthly plan`,
            onOpenMatrixView: jumpToMatrix,
          };
        case 'cashflow-chart':
        case 'transfer-advisor':
        case 'kpi-strip':
        case 'budget-allocation':
        case 'vat-reserve':
        case 'pnl-statement':
        case 'payroll':
        case 'runway-simulator':
          return {
            matrixSyncLabel: syncedLabel,
            matrixSyncDetail: da
              ? 'Opdateres live fra samme budgetdata'
              : 'Live synced with the same budget data',
            onOpenMatrixView: jumpToMatrix,
          };
        default:
          return {
            matrixSyncLabel: syncedLabel,
            onOpenMatrixView: jumpToMatrix,
          };
      }
    })();

    const frameProps = {
      ...sharedDndProps,
      ...matrixSyncMeta,
      allowedSpans: def.allowedSpans,
      blockKindLabel,
      accentClass,
      helpText: getLocalizedModuleGuide(def, lang),
    };

    switch (placement.moduleId) {
      case 'transfer-advisor':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Saldooverførsel & Forslag (${activeBudgetPeriod})`
                : `Balance & Transfer Advisor (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Løbende balance-tjek, spidsbelastninger og forslag til månedlig overførsel`
                : `${activeBudgetPeriod} · Year-round balance check, seasonal spikes, and suggested monthly transfer`
            }
            noPadding
            {...frameProps}
          >
            <TransferAdvisorWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              onApplySuggestedTransfer={handleApplySuggestedTransfer}
              onApplySuggestedOpeningBalance={handleApplySuggestedOpeningBalance}
              onResetTransfers={handleResetAnnualTransfers}
              onUpdateOpeningBalance={handleUpdateAnnualOpeningBalance}
              onUpdateCreditLimit={handleUpdateAnnualCreditLimit}
              onUpdateTargetReserve={handleUpdateAnnualTargetReserve}
              onOpenAssistant={() => setAnalystOpen(true)}
            />
          </WidgetFrame>
        );

      case 'annual-matrix': {
        const matrixViewMode: MatrixViewMode =
          activeWorkspace.matrixViewMode ??
          (activeWorkspace.mode === 'personal' ? 'simplified' : 'full');

        const defaultGroupingForWorkspace: MatrixGroupingMode = (() => {
          const hasCsvExpenses = activeWorkspace.annualPlan.items.some(
            (it) => it.type === 'expense' && it.id.startsWith('ann-csv')
          );
          if (!hasCsvExpenses) return 'flat';
          const counts = new Map<string, number>();
          for (const it of activeWorkspace.annualPlan.items) {
            if (it.type !== 'expense') continue;
            const k = (it.category || 'Drift').trim().toLowerCase();
            counts.set(k, (counts.get(k) ?? 0) + 1);
          }
          return Array.from(counts.values()).some((c) => c >= 2) ? 'grouped' : 'flat';
        })();

        const matrixGroupingMode: MatrixGroupingMode =
          activeWorkspace.matrixGroupingMode ?? defaultGroupingForWorkspace;

        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `12-Måneders Budgetmatrix (${activeBudgetPeriod})`
                : `Monthly 12-Month Budget Matrix (${activeBudgetPeriod})`
            }
            subtitle={
              matrixViewMode === 'simplified'
                ? da
                  ? `Jan–Dec ${activeBudgetYear} + Hele året · 4 nøglerækker (forenklet overblik)`
                  : `Jan–Dec ${activeBudgetYear} + Full Year · 4 summary rows (simplified overview)`
                : matrixGroupingMode === 'grouped'
                ? da
                  ? `Jan–Dec ${activeBudgetYear} + Hele året · Udgifter grupperet pr. kategori · Klik på en kategori for detaljer`
                  : `Jan–Dec ${activeBudgetYear} + Full Year · Expenses grouped by category · Click any category to expand`
                : da
                ? `Jan–Dec ${activeBudgetYear} + Hele året · Klik på beløb for at redigere direkte`
                : `Jan–Dec ${activeBudgetYear} + Full Year · Click any monthly cell to edit inline`
            }
            headerAction={
              <div
                role="group"
                aria-label={da ? 'Visning af budgetmatrix' : 'Budget matrix view'}
                className="no-print inline-flex items-center p-0.5 bg-[#EDF1F5] dark:bg-[#0F172A] border border-[#DFE5EC] dark:border-[#1E293B] rounded text-[11px]"
              >
                {(
                  [
                    { id: 'simplified', label: t(lang, 'matrixViewSimplified') },
                    { id: 'full', label: t(lang, 'matrixViewFull') },
                  ] as const
                ).map((opt) => {
                  const active = matrixViewMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSetMatrixViewMode(opt.id)}
                      className={`px-2.5 py-0.5 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#111C28] dark:text-[#F1F5F9] border border-[#C8D1DC] dark:border-[#334155]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            }
            noPadding
            {...frameProps}
          >
            <AnnualMatrixWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              viewMode={matrixViewMode}
              groupingMode={matrixGroupingMode}
              onChangeViewMode={handleSetMatrixViewMode}
              onChangeGroupingMode={handleSetMatrixGroupingMode}
              onOpenAddModal={(type) =>
                setAnnualEntryModal({
                  open: true,
                  initialType: type,
                  editingItem: null,
                  sourceTransactionId: null,
                })
              }
              onOpenEditModal={(item) =>
                setAnnualEntryModal({
                  open: true,
                  initialType:
                    item.type === 'income'
                      ? 'income'
                      : item.isSavings
                        ? 'savings'
                        : 'expense',
                  editingItem: item,
                  sourceTransactionId: null,
                })
              }
              onOpenEditTransaction={handleOpenAnnualEditorFromTransaction}
              onDeleteItem={handleDeleteAnnualItem}
              onUpdateItemMonthCell={handleUpdateAnnualItemMonthCell}
              onUpdateTransferMonth={handleUpdateAnnualTransferMonth}
              onApplyFixedTransfer={handleApplySuggestedTransfer}
              onUpdateOpeningBalance={handleUpdateAnnualOpeningBalance}
              onToggleSubscriptionActive={handleToggleSubscriptionActive}
              onOpenStartupBudget={
                activeWorkspace.domain === 'business'
                  ? () => handleSwitchBusinessSubType('startup')
                  : undefined
              }
            />
          </WidgetFrame>
        );
      }

      case 'kpi-strip':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={da ? `Nøgletal & Cashflow (${activeBudgetPeriod})` : `Net Cashflow KPI (${activeBudgetPeriod})`}
            subtitle={`${activeBudgetPeriod} · ${state.currency}`}
            noPadding
            {...frameProps}
          >
            <KpiStripWidget
              workspace={activeWorkspace}
              language={lang}
              metrics={metrics}
              currency={state.currency}
              eurRate={state.eurRate}
            />
          </WidgetFrame>
        );

      case 'cashflow-chart':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Indtægt vs. Udgift Diagram (${activeBudgetPeriod})`
                : `Income vs. Expense Breakdown Chart (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `12 måneder (${activeBudgetPeriod}) · Indgang, udgift og saldo i alt`
                : `12 months (${activeBudgetPeriod}) · Inflow, expense, and cumulative balance`
            }
            {...frameProps}
          >
            <CashflowChartWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
            />
          </WidgetFrame>
        );

      case 'budget-allocation':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Faste vs. variable udgifter (${activeBudgetPeriod})`
                : `Fixed vs. Variable Expenses (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Klik på månedsloft for at redigere inline`
                : `${activeBudgetPeriod} · Click any monthly cap to edit inline`
            }
            {...frameProps}
          >
            <BudgetAllocationWidget
              workspace={activeWorkspace}
              language={lang}
              metrics={metrics}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateLimit={handleUpdateBudgetLimit}
              onAddCategory={handleAddBudgetCategory}
              onDeleteCategory={handleDeleteBudgetCategory}
            />
          </WidgetFrame>
        );

      case 'savings-goals':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Opsparingsmål (${activeBudgetPeriod})`
                : `Savings Goal Tracker (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Klik på saldo, mål eller månedligt indskud for at redigere`
                : `${activeBudgetPeriod} · Click any balance, target, or monthly plan to edit`
            }
            {...frameProps}
          >
            <SavingsGoalsWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateGoalField={handleUpdateGoalField}
              onAddGoal={handleAddGoal}
              onDeleteGoal={handleDeleteGoal}
            />
          </WidgetFrame>
        );

      case 'vat-reserve':
        if (!isVatAndTaxEnabled(activeWorkspace)) return null;
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={`${t(lang, 'vatWidgetTitle')} (${activeBudgetPeriod})`}
            subtitle={`${activeBudgetPeriod} · ${t(lang, 'vatWidgetSubtitle')}`}
            {...frameProps}
          >
            <VatReserveWidget
              workspace={activeWorkspace}
              language={lang}
              metrics={metrics}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateVatReserve={handleUpdateVatReserve}
            />
          </WidgetFrame>
        );

      case 'quarterly-projection':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={da ? `Kvartalsprognose (${activeBudgetPeriod})` : `Quarterly Projection (${activeBudgetPeriod})`}
            subtitle={
              da
                ? `${activeBudgetPeriod} · Klik på kvartalsmål for at redigere inline`
                : `${activeBudgetPeriod} · Click any quarterly target to edit inline`
            }
            noPadding
            {...frameProps}
          >
            <QuarterlyProjectionWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateQuarter={handleUpdateQuarter}
            />
          </WidgetFrame>
        );

      case 'subscription-audit':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Abonnementer & faste aftaler (${activeBudgetPeriod})`
                : `Subscriptions & Recurring Agreements (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Aktive poster indgår automatisk i 12-mdr. matricen · Slå til/fra for test`
                : `${activeBudgetPeriod} · Active items auto-sync into the 12-mo matrix · Toggle to test savings`
            }
            noPadding
            {...frameProps}
          >
            <SubscriptionAuditWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateSubscriptionCost={handleUpdateSubscriptionCost}
              onToggleSubscriptionActive={handleToggleSubscriptionActive}
              onAddSubscription={handleAddSubscription}
              onDeleteSubscription={handleDeleteSubscription}
            />
          </WidgetFrame>
        );

      case 'runway-simulator':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Likviditet & Runway (${activeBudgetPeriod})`
                : `Cash Runway & Burn Rate (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Likvid beholdning og lokal scenariesimulering`
                : `${activeBudgetPeriod} · Liquid treasury and local scenario stress-test`
            }
            {...frameProps}
          >
            <RunwaySimulatorWidget
              workspace={activeWorkspace}
              language={lang}
              metrics={metrics}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateCashBalance={handleUpdateCashBalance}
              onOpenAssistant={() => setAnalystOpen(true)}
            />
          </WidgetFrame>
        );

      case 'department-costs':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Afdelingsbudgetter (${activeBudgetPeriod})`
                : `Department Cost Breakdown (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Løn + afdelingsomkostninger med inline redigering`
                : `${activeBudgetPeriod} · Payroll + click-to-edit departmental OpEx and budgets`
            }
            {...frameProps}
          >
            <DepartmentCostsWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateDepartment={handleUpdateDepartment}
              onAddDepartment={handleAddDepartment}
              onDeleteDepartment={handleDeleteDepartment}
            />
          </WidgetFrame>
        );

      case 'ap-ar-summary':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Debitorer & Kreditorer (AR/AP · ${activeBudgetPeriod})`
                : `Accounts Payable / Receivable (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Åbne kundefakturaer og leverandørregninger`
                : `${activeBudgetPeriod} · Open customer invoices (AR) and vendor bills (AP)`
            }
            noPadding
            {...frameProps}
          >
            <ApArSummaryWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdateAmount={handleUpdateApArAmount}
              onCycleStatus={handleCycleApArStatus}
              onAddItem={handleAddApArItem}
              onDeleteItem={handleDeleteApArItem}
            />
          </WidgetFrame>
        );

      case 'pnl-statement':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={da ? `Resultatopgørelse (P&L · ${activeBudgetPeriod})` : `Profit & Loss (P&L · ${activeBudgetPeriod})`}
            subtitle={
              da
                ? `${activeBudgetPeriod} · Beregnet fra posteringer og løn · Klik for at justere`
                : `${activeBudgetPeriod} · Derived from entries and payroll · Click COGS/D&A to adjust`
            }
            noPadding
            {...frameProps}
          >
            <PnlStatementWidget
              workspace={activeWorkspace}
              language={lang}
              metrics={metrics}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdatePnlAdjustment={handleUpdatePnlAdjustment}
            />
          </WidgetFrame>
        );

      case 'payroll':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={
              da
                ? `Løn & Medarbejderomkostninger (${activeBudgetPeriod})`
                : `Payroll & Team Costs (${activeBudgetPeriod})`
            }
            subtitle={
              da
                ? `${activeBudgetPeriod} · Klik på bruttoløn for at redigere · Inkl. pension & ATP`
                : `${activeBudgetPeriod} · Click gross salary to edit · Includes pension & ATP`
            }
            noPadding
            {...frameProps}
          >
            <PayrollWidget
              workspace={activeWorkspace}
              language={lang}
              metrics={metrics}
              currency={state.currency}
              eurRate={state.eurRate}
              onUpdatePayrollGross={handleUpdatePayrollGross}
              onAddPayroll={handleAddPayroll}
              onDeletePayroll={handleDeletePayroll}
            />
          </WidgetFrame>
        );

      case 'transactions':
        return (
          <WidgetFrame
            key={placement.instanceId}
            title={`${t(lang, 'txTitle')} (${activeBudgetPeriod})`}
            subtitle={`${activeBudgetPeriod} · ${activeWorkspace.transactions.length} ${
              da
                ? 'posteringer · Enkeltposter & CSV-linjer indgår automatisk i 12-mdr. matricen'
                : 'entries · Dated items & CSV bank lines auto-roll into the 12-mo matrix'
            }`}
            noPadding
            {...frameProps}
          >
            <TransactionsWidget
              workspace={activeWorkspace}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onUpdateTransactionAmount={handleUpdateTransactionAmount}
              onDeleteTransaction={handleDeleteTransaction}
              onCycleTransactionStatus={handleCycleTransactionStatus}
              onOpenAnnualItemEditor={handleOpenAnnualEditorFromTransaction}
            />
          </WidgetFrame>
        );

      default:
        return null;
    }
  };

  const activeDomainTheme = activeWorkspace
    ? DOMAIN_THEME[activeWorkspace.mode]
    : DOMAIN_THEME.personal;
  const savedTime = formatTimeHHMM(state.lastSavedAt);

  const isStartupSubView =
    activeWorkspace?.mode === 'smb' && activeWorkspace.businessSubType === 'startup';
  const effectiveBuilderMode: BuilderViewMode = !activeWorkspace
    ? 'full'
    : activeWorkspace.builderViewMode === 'guided'
    ? 'guided'
    : activeWorkspace.builderViewMode === 'choice' ||
      (isBudgetCompletelyEmpty(activeWorkspace) &&
        activeWorkspace.builderViewMode !== 'full')
    ? 'choice'
    : 'full';
  const showGuidedCanvas = !isStartupSubView && effectiveBuilderMode !== 'full';

  const printWorkspace: WorkspaceDataset | undefined =
    printJob?.workspace ??
    (activeWorkspace && !isBudgetLocked(activeWorkspace)
      ? activeWorkspace
      : undefined);

  const isActiveBudgetProtectedSession = Boolean(
    activeWorkspace && protectedSessionIds.has(activeWorkspace.id)
  );

  const canCollapseWorkspaceHeader = Boolean(
    state.activeView === 'workspace' &&
      activeWorkspace &&
      !isBudgetLocked(activeWorkspace) &&
      !showGuidedCanvas
  );

  useEffect(() => {
    if (!canCollapseWorkspaceHeader) {
      setIsWorkspaceHeaderCompact(false);
      return;
    }

    let rafId: number | null = null;
    const syncScrollState = () => {
      rafId = null;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setIsWorkspaceHeaderCompact((prev) => {
        if (!prev && y > 125) return true;
        if (prev && y < 85) return false;
        return prev;
      });
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncScrollState);
    };

    syncScrollState();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [canCollapseWorkspaceHeader, activeWorkspace?.id]);

  const compactBalanceSummary = useMemo(() => {
    if (!activeWorkspace || isBudgetLocked(activeWorkspace)) {
      return undefined;
    }
    const summary = computeWorkspaceAnnualSummary(activeWorkspace);
    const creditFloor = -summary.creditLimitDkk;
    const targetReserve = activeWorkspace.annualPlan.targetReserveDkk ?? 0;

    if (summary.hasActiveBudgetTransfer) {
      const dipsBelowLimit = summary.budgetAccountMinBalanceDkk < creditFloor - 0.005;
      const amount = dipsBelowLimit
        ? summary.budgetAccountMinBalanceDkk
        : summary.budgetAccountYearEndDkk;
      const tone: 'positive' | 'negative' | 'warning' | 'neutral' = dipsBelowLimit
        ? 'negative'
        : targetReserve > 0 && summary.budgetAccountMinBalanceDkk < targetReserve - 0.005
        ? 'warning'
        : amount > 0.005
        ? 'positive'
        : 'neutral';
      return {
        label: dipsBelowLimit
          ? da
            ? 'Laveste saldo'
            : 'Lowest balance'
          : da
          ? 'Budgetkonto (Dec)'
          : 'Budget acct (Dec)',
        formattedAmount: formatMoney(amount, state.currency, {
          eurRate: state.eurRate,
          signed: amount > 0.005,
        }),
        tone,
      };
    }

    const dipsBelowLimit = summary.intraMonthMinBalanceDkk < creditFloor - 0.005;
    const amount = dipsBelowLimit
      ? summary.intraMonthMinBalanceDkk
      : summary.yearEndBalanceDkk;
    const tone: 'positive' | 'negative' | 'warning' | 'neutral' = dipsBelowLimit
      ? 'negative'
      : targetReserve > 0 && summary.intraMonthMinBalanceDkk < targetReserve - 0.005
      ? 'warning'
      : amount > 0.005
      ? 'positive'
      : 'neutral';

    return {
      label: dipsBelowLimit
        ? da
          ? 'Laveste saldo'
          : 'Lowest balance'
        : da
        ? 'Slutsaldo (Dec)'
        : 'Year-end balance',
      formattedAmount: formatMoney(amount, state.currency, {
        eurRate: state.eurRate,
        signed: amount > 0.005,
      }),
      tone,
    };
  }, [activeWorkspace, da, state.currency, state.eurRate]);

  const handleExpandBackToTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  };

  const activeWorkspaceCanvasView: WorkspaceCanvasView =
    activeWorkspace?.workspaceCanvasView === 'modules' ? 'modules' : 'matrix';

  useEffect(() => {
    const prevView = prevWorkspaceCanvasViewRef.current;
    prevWorkspaceCanvasViewRef.current = activeWorkspaceCanvasView;

    const enteredModules =
      activeWorkspaceCanvasView === 'modules' &&
      (prevView !== 'modules' || pendingModuleScrollRef.current);

    if (!enteredModules) {
      return;
    }
    pendingModuleScrollRef.current = false;
    if (typeof window === 'undefined') return;

    const anchorToModuleTop = () => {
      if (moduleWorkspaceTopRef.current) {
        const rect = moduleWorkspaceTopRef.current.getBoundingClientRect();
        if (rect.top < 52 || window.scrollY > 0) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    window.scrollTo({ top: 0, behavior: 'auto' });
    const rafId = window.requestAnimationFrame(anchorToModuleTop);
    const timerId = window.setTimeout(anchorToModuleTop, 200);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [activeWorkspaceCanvasView, activeWorkspace?.id]);

  const matrixCoreModuleIds = new Set<string>([
    'kpi-strip',
    'transfer-advisor',
    'annual-matrix',
    'vat-reserve',
  ]);
  const matrixViewModules: ModulePlacement[] = activeWorkspace
    ? activeWorkspace.activeModules.filter((m) =>
        matrixCoreModuleIds.has(m.moduleId)
      )
    : [];
  const moduleWorkspaceModules: ModulePlacement[] = activeWorkspace
    ? activeWorkspace.activeModules.filter(
        (m) =>
          m.moduleId !== 'annual-matrix' &&
          !(
            m.moduleId === 'transfer-advisor' &&
            m.instanceId.endsWith('-mod-advisor')
          )
      )
    : [];
  const extraModulesOutsideMatrixCount = moduleWorkspaceModules.length;

  if (isLoggedOut) {
    return (
      <MotionConfig reducedMotion="user">
        <LogoutLandingView
          language={lang}
          currency={state.currency}
          eurRate={state.eurRate}
          buildLabel={BUILD_LABEL}
          buildTimestamp={BUILD_TIMESTAMP}
          appPasscodeEnabled={securityConfig.passcodeEnabled}
          landingPageUrl={LANDING_PAGE_URL}
          onReopenApp={handleReopenAfterLogout}
          onChangeLocaleCurrency={handleLocaleCurrencyChange}
        />
      </MotionConfig>
    );
  }

  if (securityConfig.passcodeEnabled && isAppLocked) {
    return (
      <MotionConfig reducedMotion="user">
        <AppLockScreen
          securityConfig={securityConfig}
          language={lang}
          currency={state.currency}
          lockReason={appLockReason}
          onChangeLocaleCurrency={handleLocaleCurrencyChange}
          onUnlockSuccess={(updatedConfig, note) => {
            setSecurityConfig(updatedConfig);
            setIsAppLocked(false);
            if (note) setToastMessage(note);
          }}
          onEmergencyResetLocalData={handleEmergencyResetLocalData}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-screen-shell min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] flex flex-col">
        <TopNav
          activeView={state.activeView}
          language={lang}
          currency={state.currency}
          budgets={state.budgets}
          activeBudget={activeWorkspace}
          testModeActive={Boolean(state.testModeActive)}
          appPasscodeEnabled={securityConfig.passcodeEnabled}
          totpEnabled={securityConfig.totpEnabled}
          protectedSessionIds={protectedSessionIds}
          onGoToOverview={() => handleSelectView('overview')}
          onSelectBudget={handleSelectActiveBudget}
          onCreateBudget={() =>
            setBudgetModal({ open: true, mode: 'create' })
          }
          onOpenDataVault={() => setVaultOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSecuritySettings={handleOpenSecuritySettings}
          onLockAppNow={handleLockAppNow}
          onLogout={handleLogout}
          assistantOpen={analystOpen}
          assistantModeBadge={assistantStatus.modeBadge}
          assistantIsLlmActive={assistantStatus.isLlmActive}
          onToggleAssistant={() => setAnalystOpen((o) => !o)}
          compactScrolled={isWorkspaceHeaderCompact}
          compactBalanceSummary={compactBalanceSummary}
          onExpandBackToTop={handleExpandBackToTop}
          onChangeLocaleCurrency={handleLocaleCurrencyChange}
          resolvedTheme={resolvedTheme}
          onToggleTheme={handleToggleQuickTheme}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
          {/* Inline Notification Feedback */}
          {toastMessage && (
            <div
              role="status"
              className="no-print mb-4 px-4 py-2.5 rounded-md bg-[#FFFFFF] dark:bg-[#111827] border border-[#C8D1DC] dark:border-[#334155] text-[12px] text-[#111C28] dark:text-[#F1F5F9] flex items-center justify-between"
            >
              <span>{toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="text-[#64748B] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] text-[11px] font-medium"
              >
                {t(lang, 'dismiss')}
              </button>
            </div>
          )}

          {state.activeView === 'overview' ||
          !activeWorkspace ||
          isBudgetLocked(activeWorkspace) ? (
            <OverviewView
              budgets={state.budgets}
              activeBudgetId={activeWorkspace?.id ?? ''}
              language={lang}
              currency={state.currency}
              eurRate={state.eurRate}
              learningProgress={learningProgress}
              businessModeEnabled={Boolean(state.businessModeEnabled)}
              onEnableBusinessMode={() => handleToggleBusinessMode(true)}
              onOpenBudget={handleOpenBudget}
              onCreateBudget={(preferredMode) =>
                setBudgetModal({
                  open: true,
                  mode: 'create',
                  initialBudgetMode: preferredMode ?? 'personal',
                })
              }
              onLoadDemoBudget={handleLoadDemoBudget}
              onUnlockBusinessByBypass={handleUnlockBusinessByBypass}
              onOpenDataVault={() => setVaultOpen(true)}
              onRenameBudget={(budget) =>
                setBudgetModal({ open: true, mode: 'rename', targetBudget: budget })
              }
              onDuplicateBudget={handleDuplicateBudget}
              onDeleteBudget={handleDeleteBudget}
              onArchiveBudget={handleArchiveBudget}
              onRestoreArchivedBudget={handleRestoreArchivedBudget}
              onRequestLockBudget={handleRequestLockBudget}
              onRequestUnlockBudget={handleRequestUnlockBudget}
              onExportBudget={(budgetId) =>
                setExportModal({ open: true, budgetId })
              }
            />
          ) : showGuidedCanvas ? (
            <>
              {isActiveBudgetProtectedSession && (
                <div className="no-print mb-4 px-4 py-2.5 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#0F172A] dark:text-[#F1F5F9]">
                    <ShieldCheck
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0"
                    />
                    <span className="font-medium">
                      {da ? 'Låst ved afslutning aktiv' : 'Auto-lock on exit active'}
                    </span>
                    <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155] hidden sm:inline">
                      ·
                    </span>
                    <span className="text-[#64748B] dark:text-[#94A3B8] hidden sm:inline">
                      {da
                        ? 'Budgettet låses automatisk igen, når du forlader det, skifter fane eller er inaktiv.'
                        : 'Automatically re-locks when you leave, hide the tab, or become inactive.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLockProtectedBudgetNow(activeWorkspace.id)}
                    className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Lock className="w-3 h-3 text-[#475569] dark:text-[#94A3B8]" />
                    <span>{da ? 'Lås nu' : 'Lock now'}</span>
                  </button>
                </div>
              )}
              <AnimatePresence mode="wait">
                {effectiveBuilderMode === 'choice' ? (
                  <motion.div
                    key={`onboarding-choice-${activeWorkspace.id}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <BudgetOnboardingChoice
                      workspace={activeWorkspace}
                      language={lang}
                      onBackToOverview={() => handleSelectView('overview')}
                      onStartGuided={() => {
                        setGuidedReturnTarget('choice');
                        handleSetBuilderMode('guided', 1);
                      }}
                      onOpenFullWorkspace={() => handleSetBuilderMode('full')}
                      onOpenFullAndImportCsv={handleOpenFullAndImportCsv}
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key={`builder-flow-${activeWorkspace.id}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <BudgetBuilderFlow
                      workspace={activeWorkspace}
                      step={activeWorkspace.builderStep ?? 1}
                      language={lang}
                      currency={state.currency}
                      eurRate={state.eurRate}
                      onChangeStep={handleChangeBuilderStep}
                      onBackFromStep1={() =>
                        handleSetBuilderMode(
                          guidedReturnTarget === 'full' ? 'full' : 'choice'
                        )
                      }
                      step1BackLabel={
                        guidedReturnTarget === 'full'
                          ? t(lang, 'builderBackToWorkspace')
                          : t(lang, 'builderBackToChoices')
                      }
                      onSaveAnnualItem={handleSaveAnnualItem}
                      onDeleteAnnualItem={handleDeleteAnnualItem}
                      onUpdateOpeningBalance={handleUpdateAnnualOpeningBalance}
                      onUpdateCreditLimit={handleUpdateAnnualCreditLimit}
                      onUpdateTargetReserve={handleUpdateAnnualTargetReserve}
                      onApplySuggestedTransfer={handleApplySuggestedTransfer}
                      onApplySuggestedOpeningBalance={handleApplySuggestedOpeningBalance}
                      onResetTransfers={handleResetAnnualTransfers}
                      onUpdateGoalField={handleUpdateGoalField}
                      onAddGoal={handleAddGoal}
                      onDeleteGoal={handleDeleteGoal}
                      onFinishToFullWorkspace={handleFinishGuidedToWorkspace}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          ) : (
            <>
              {/* Streamlined Budget Canvas Header */}
              <div
                className={`no-print bg-[#FFFFFF] dark:bg-[#111827] border ${activeDomainTheme.border} rounded-lg overflow-hidden mb-5`}
              >
                {/* Row 1: Budget Identity + Complexity Mode */}
                <div
                  className={`px-4 sm:px-5 py-3.5 ${activeDomainTheme.surfaceTint} border-b ${activeDomainTheme.border} flex flex-wrap items-center justify-between gap-3`}
                >
                  {/* Left: Budget Title, Subtitle & Quiet Management Actions */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`w-2.5 h-2.5 rounded-[2px] shrink-0 ${activeDomainTheme.swatch}`}
                      />
                      <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[#111C28] dark:text-[#F1F5F9] leading-tight truncate">
                        {activeWorkspace.workspaceName}
                      </h1>
                      {activeWorkspace.isDemo && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[10.5px] font-medium text-[#475569] dark:text-[#94A3B8] leading-none shrink-0">
                          Demo
                        </span>
                      )}

                      <div className="inline-flex items-center gap-1 ml-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setBudgetModal({
                              open: true,
                              mode: 'rename',
                              targetBudget: activeWorkspace,
                            })
                          }
                          title={t(lang, 'actionRename')}
                          aria-label={t(lang, 'actionRename')}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] hover:bg-[#FFFFFF]/80 dark:hover:bg-[#1E293B]/80 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDuplicateBudget(activeWorkspace.id)}
                          title={t(lang, 'actionDuplicate')}
                          aria-label={t(lang, 'actionDuplicate')}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] hover:bg-[#FFFFFF]/80 dark:hover:bg-[#1E293B]/80 transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleArchiveBudget(activeWorkspace.id)}
                          title={da ? 'Arkivér budget' : 'Archive budget'}
                          aria-label={da ? 'Arkivér budget' : 'Archive budget'}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] hover:bg-[#FFFFFF]/80 dark:hover:bg-[#1E293B]/80 transition-colors"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>

                        {activeWorkspace.isDemo ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteBudget(activeWorkspace.id)}
                            title={da ? 'Slet demobudget med ét klik' : 'Delete demo budget in one click'}
                            aria-label={da ? 'Slet demo' : 'Delete demo'}
                            className="h-7 px-2 inline-flex items-center gap-1 rounded-md border border-[#F4C4CE] dark:border-[#6B1D30] bg-[#FDF2F4] dark:bg-[#3B111C]/55 text-[11px] font-medium text-[#B42840] dark:text-[#FB7185] hover:bg-[#FCE7EB] dark:hover:bg-[#4C1423]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B42840]/30 dark:focus-visible:ring-[#FB7185]/40 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>{da ? 'Slet demo' : 'Delete demo'}</span>
                          </button>
                        ) : confirmDeleteActive ? (
                          <div className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md border border-[#F4C4CE] dark:border-[#6B1D30] bg-[#FDF2F4] dark:bg-[#3B111C]/55 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleDeleteBudget(activeWorkspace.id)}
                              className="font-medium text-[#B42840] dark:text-[#FB7185] hover:underline"
                            >
                              {t(lang, 'confirm')}
                            </button>
                            <span className="text-[#E5A3B0]">/</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteActive(false)}
                              className="text-[#475569] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9]"
                            >
                              {t(lang, 'cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteActive(true)}
                            title={t(lang, 'actionDelete')}
                            aria-label={t(lang, 'actionDelete')}
                            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#B42840] dark:hover:text-[#FDA4AF] hover:bg-[#FDF2F4] dark:hover:bg-[#4C1423]/70 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#5F6F80] dark:text-[#94A3B8]">
                      <span>{activeWorkspace.entitySubtitle}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular">
                        {activeWorkspace.activeModules.length} {t(lang, 'blocksLabel')}
                      </span>
                    </div>
                  </div>

                  {/* Right: Read-Only Locked Domain Badge + Business Sub-Type Switcher */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[11.5px] font-semibold whitespace-nowrap ${activeDomainTheme.surfaceTint} ${activeDomainTheme.activeBorder} ${activeDomainTheme.text}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-[1.5px] shrink-0 ${activeDomainTheme.swatch}`}
                      />
                      <span>{getDomainLabel(activeWorkspace.domain, lang)}</span>
                    </span>

                    {activeWorkspace.domain === 'business' && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap hidden sm:inline">
                          {da ? 'Aktiv visning:' : 'Active view:'}{' '}
                          <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {getBusinessSubTypeLabel(
                              activeWorkspace.businessSubType ?? 'operating',
                              lang
                            )}
                          </strong>
                        </span>
                        <div
                          role="group"
                          aria-label={da ? 'Virksomhedsbudget-type' : 'Business budget view'}
                          className="inline-flex items-center gap-1 p-1 bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[12px]"
                        >
                          {(['operating', 'startup'] as const).map((sub) => {
                            const active =
                              (activeWorkspace.businessSubType ?? 'operating') === sub;
                            return (
                              <button
                                key={sub}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handleSwitchBusinessSubType(sub)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                                  active
                                    ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] shadow-sm ring-1 ring-[#0F172A]/20 dark:ring-[#F1F5F9]/25'
                                    : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#334155]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                                }`}
                              >
                                {active && (
                                  <span
                                    aria-hidden="true"
                                    className="w-1.5 h-1.5 rounded-[1.5px] bg-[#FFFFFF] dark:bg-[#111827] shrink-0"
                                  />
                                )}
                                <span>{getBusinessSubTypeLabel(sub, lang)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Row 2: Live Auto-Save Status, Quiet Guide Link & Decluttered Workspace Actions */}
                <div className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    {saveStatus === 'saving' ? (
                      <span className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                        {da ? 'Gemmer automatisk...' : 'Auto-saving...'}
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] tabular whitespace-nowrap"
                        title={state.lastSavedAt}
                      >
                        <Check
                          aria-hidden="true"
                          className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0"
                        />
                        <span>
                          {justSaved
                            ? da
                              ? `Gemt kl. ${savedTime}`
                              : `Saved at ${savedTime}`
                            : da
                            ? `Gemt automatisk kl. ${savedTime}`
                            : `Auto-saved at ${savedTime}`}
                        </span>
                      </span>
                    )}

                    <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155] text-[11px]">
                      ·
                    </span>

                    <button
                      type="button"
                      onClick={handleManualSave}
                      className="text-[11.5px] font-medium text-[#526273] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline transition-colors whitespace-nowrap"
                    >
                      {da ? 'Gem nu' : 'Save now'}
                    </button>

                    {!isStartupSubView && (
                      <>
                        <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155] text-[11px]">
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setGuidedReturnTarget('full');
                            handleSetBuilderMode('guided', 1);
                          }}
                          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#526273] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline transition-colors whitespace-nowrap"
                        >
                          <Layers className="w-3 h-3 text-[#157A5B] dark:text-[#34D399] shrink-0" />
                          <span>{t(lang, 'guidedModeBtn')}</span>
                        </button>
                      </>
                    )}

                    <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155] text-[11px]">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => setHelpOpen(true)}
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#526273] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline transition-colors whitespace-nowrap"
                    >
                      <HelpCircle
                        aria-hidden="true"
                        className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8] shrink-0"
                      />
                      <span>{da ? 'Hjælp' : 'Help'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setExportModal({ open: true, budgetId: activeWorkspace.id })
                      }
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1] shrink-0" />
                      <span>{t(lang, 'printPdf')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        flushPendingSave();
                        setVaultOpen(true);
                      }}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap"
                    >
                      <HardDrive className="w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1] shrink-0" />
                      <span>{t(lang, 'dataBackup')}</span>
                    </button>

                    <span
                      aria-hidden="true"
                      className="hidden sm:block h-4 w-px bg-[#CBD5E1] dark:bg-[#334155] mx-0.5"
                    />

                    <button
                      type="button"
                      onClick={() => setAddModuleOpen(true)}
                      title={t(lang, 'dragHint')}
                      className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#0F172A] dark:border-[#94A3B8] bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/35 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap shrink-0"
                    >
                      <Blocks className="w-3.5 h-3.5 shrink-0" />
                      <span>{t(lang, 'addModule')}</span>
                      <span className="tabular text-[#CBD5E1] dark:text-[#334155] font-normal">
                        · {activeWorkspace.activeModules.length}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Protected Budget Session Status Bar (only shown for password-protected budgets) */}
                {isActiveBudgetProtectedSession && (
                  <div className="px-4 sm:px-5 py-2 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#0F172A] dark:text-[#F1F5F9] min-w-0">
                      <ShieldCheck
                        aria-hidden="true"
                        className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0"
                      />
                      <span className="font-medium whitespace-nowrap">
                        {da ? 'Låst ved afslutning aktiv' : 'Auto-lock on exit active'}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-[#CBD5E1] dark:text-[#334155] hidden md:inline"
                      >
                        ·
                      </span>
                      <span className="text-[#64748B] dark:text-[#94A3B8] hidden md:inline">
                        {da
                          ? 'Låses automatisk igen når du forlader budgettet, skifter fane eller er inaktiv.'
                          : 'Automatically re-locks when you leave the budget, hide the tab, or become inactive.'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleLockProtectedBudgetNow(activeWorkspace.id)
                      }
                      className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Lock className="w-3 h-3 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                      <span>{da ? 'Lås nu' : 'Lock now'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Ambient "maybee" Budgetassistent Prompt Strip (hidden inside Budgetmoduler; opened on demand via sticky navbar) */}
              {(activeWorkspaceCanvasView !== 'modules' || isStartupSubView) && (
                <AmbientAssistantStrip
                  key={`ambient-${activeWorkspace.id}`}
                  workspace={activeWorkspace}
                  language={lang}
                  currency={state.currency}
                  eurRate={state.eurRate}
                  activeModeBadge={assistantStatus.modeBadge}
                  isLlmActive={assistantStatus.isLlmActive}
                  onSubmitPrompt={handleOpenAssistantWithPrompt}
                  onOpenDrawer={() => setAnalystOpen(true)}
                />
              )}

              {/* Business Startup Budget ("Etableringsbudget") OR Modular Operating Canvas ("Driftsbudget") */}
              {activeWorkspace.domain === 'business' &&
              activeWorkspace.businessSubType === 'startup' ? (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`startup-${activeWorkspace.id}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <StartupBudgetView
                      workspace={activeWorkspace}
                      language={lang}
                      currency={state.currency}
                      eurRate={state.eurRate}
                      onUpdateFunding={handleUpdateStartupFunding}
                      onSetLiquidityReserve={handleSetStartupLiquidityReserve}
                      onAddStartupItem={handleAddStartupItem}
                      onUpdateStartupItemAmount={handleUpdateStartupItemAmount}
                      onDeleteStartupItem={handleDeleteStartupItem}
                      onAllocateSurplusToReserve={handleAllocateSurplusToReserve}
                      onSwitchToOperating={() => handleSwitchBusinessSubType('operating')}
                    />
                  </motion.div>
                </AnimatePresence>
              ) : (
                <AnimatePresence mode="wait">
                  {activeWorkspaceCanvasView === 'modules' ? (
                    <motion.div
                      ref={moduleWorkspaceTopRef}
                      key={`modules-workspace-${activeWorkspace.id}-${activeWorkspace.mode}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="scroll-mt-[68px]"
                    >
                      <ModuleWorkspaceBar
                        language={lang}
                        activeModuleCount={moduleWorkspaceModules.length}
                        vatEnabled={isVatAndTaxEnabled(activeWorkspace)}
                        activePresetId={activeWorkspace.activeModulePresetId}
                        savedPresets={activeWorkspace.savedModulePresets ?? []}
                        onApplyBuiltInPreset={handleApplyModuleWorkspacePreset}
                        onApplySavedPreset={handleApplySavedModulePreset}
                        onSaveCurrentPreset={handleSaveCurrentModulePreset}
                        onDeleteSavedPreset={handleDeleteSavedModulePreset}
                        onResetToDefaultView={handleResetModuleWorkspaceToDefault}
                        onOpenAddModule={() => setAddModuleOpen(true)}
                        onBackToMatrix={() => handleChangeWorkspaceCanvasView('matrix')}
                      />

                      <div className="print-canvas grid grid-cols-12 grid-flow-dense gap-5 items-start">
                        {moduleWorkspaceModules.length === 0 ? (
                          <div className="col-span-12 bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-6 py-12 text-center">
                            <h2 className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                              {da
                                ? 'Ingen aktive moduler i Modul-workspace'
                                : 'No active modules in Module Workspace'}
                            </h2>
                            <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-md mx-auto">
                              {da
                                ? 'Vælg en forudindstilling for at aktivere synkroniserede budgetmoduler, eller tilføj dem enkeltvis.'
                                : 'Pick a preset to activate synced budget modules, or add them one by one.'}
                            </p>
                            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                              {BUILT_IN_MODULE_PRESETS.filter(
                                (p) => !p.businessOnly || isVatAndTaxEnabled(activeWorkspace)
                              ).map((preset) => (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => handleApplyModuleWorkspacePreset(preset)}
                                  className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 hover:border-[#CBD5E1] dark:hover:border-[#475569] transition-colors"
                                >
                                  <span>{da ? preset.labelDa : preset.labelEn}</span>
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setAddModuleOpen(true)}
                                className="h-9 px-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors"
                              >
                                <Blocks className="w-3.5 h-3.5" />
                                <span>{t(lang, 'addModule')}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {moduleWorkspaceModules.map((placement) =>
                              renderModule(placement, { allowJumpToMatrix: true })
                            )}

                            {draggingId ? (
                              <div
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setDropTarget(null);
                                  setOverEndZone(true);
                                }}
                                onDragLeave={() => setOverEndZone(false)}
                                onDrop={handleDropOnEndZone}
                                className={`no-print col-span-12 h-16 rounded-lg border-2 border-dashed flex items-center justify-center text-[12px] font-medium transition-colors ${
                                  overEndZone
                                    ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#F1F5F9] dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9]'
                                    : 'border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8]'
                                }`}
                              >
                                {da
                                  ? 'Slip budgetmodulet her for at placere det nederst'
                                  : 'Drop budget module here to place at bottom'}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setAddModuleOpen(true)}
                                className="no-print col-span-12 py-3.5 px-4 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] hover:bg-[#FFFFFF] dark:hover:bg-[#1E293B] hover:border-[#94A3B8] dark:hover:border-[#475569] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] flex items-center justify-center gap-2 transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5 text-[#0F172A] dark:text-[#F1F5F9]" />
                                <span>
                                  {da
                                    ? 'Tilføj eller tilpas budgetmoduler'
                                    : 'Add or customize budget modules'}
                                </span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`canvas-${activeWorkspace.id}-${activeWorkspace.mode}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="print-canvas grid grid-cols-12 grid-flow-dense gap-5 items-start"
                    >
                      {matrixViewModules.length === 0 ? (
                        <div className="col-span-12 bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-6 py-14 text-center">
                          <h2 className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {da
                              ? '12-måneders matricen er skjult i dette budget'
                              : 'The 12-month matrix is hidden in this budget'}
                          </h2>
                          <p className="text-[13px] text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-md mx-auto">
                            {da
                              ? `Åbn Budgetmoduler for at aktivere 12-Måneders Budgetmatrix eller Saldooverførsel i ${activeWorkspace.workspaceName}.`
                              : `Open Budget Modules to enable the 12-Month Budget Matrix or Balance Advisor in ${activeWorkspace.workspaceName}.`}
                          </p>
                          <button
                            type="button"
                            onClick={() => setAddModuleOpen(true)}
                            className="mt-4 h-9 px-4 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]"
                          >
                            <Blocks className="w-3.5 h-3.5" />
                            <span>{t(lang, 'addModule')}</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          {matrixViewModules.map((placement) =>
                            renderModule(placement)
                          )}

                          {draggingId ? (
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                setDropTarget(null);
                                setOverEndZone(true);
                              }}
                              onDragLeave={() => setOverEndZone(false)}
                              onDrop={handleDropOnEndZone}
                              className={`no-print col-span-12 h-16 rounded-lg border-2 border-dashed flex items-center justify-center text-[12px] font-medium transition-colors ${
                                overEndZone
                                  ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#F1F5F9] dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9]'
                                  : 'border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8]'
                              }`}
                            >
                              {da
                                ? 'Slip budgetmodulet her for at placere det nederst'
                                : 'Drop budget module here to place at bottom'}
                            </div>
                          ) : (
                            <div className="no-print col-span-12 px-4 sm:px-5 py-3 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-2 text-[12px] text-[#475569] dark:text-[#94A3B8] min-w-0">
                                <LayoutGrid
                                  aria-hidden="true"
                                  className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0"
                                />
                                <span className="truncate">
                                  {extraModulesOutsideMatrixCount > 0
                                    ? da
                                      ? `${extraModulesOutsideMatrixCount} synkroniserede budgetmoduler (diagrammer, abonnementer & opsparingsmål) er klar i Modul-workspace.`
                                      : `${extraModulesOutsideMatrixCount} synced budget modules (charts, subscriptions & savings goals) are ready in Module Workspace.`
                                    : da
                                    ? 'Tilføj abonnementer, opsparingsmål og diagrammer i Modul-workspace — synkroniseret direkte med matricen.'
                                    : 'Add subscriptions, savings goals, and charts in Module Workspace — synced live with the matrix.'}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleChangeWorkspaceCanvasView('modules')}
                                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap shrink-0"
                              >
                                <span>
                                  {da ? 'Åbn Budgetmoduler' : 'Open Budget Modules'}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1] shrink-0" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </>
          )}

        </main>

        {/* Quiet Local Footer */}
        <footer className="no-print mt-auto border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-x-6 gap-y-1.5 text-[11px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
            <p className="m-0">{t(lang, 'footerDisclaimer')}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular shrink-0 lg:justify-end">
              <span>
                {t(lang, 'footerRate')}: 1 EUR = {state.eurRate.toFixed(2)} DKK ·{' '}
                {t(lang, 'footerAutoSaved')}
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                ·
              </span>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="inline-flex items-center gap-1 font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline transition-colors whitespace-nowrap"
              >
                <HelpCircle
                  aria-hidden="true"
                  className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8] shrink-0"
                />
                <span>{da ? 'Hjælp' : 'Help'}</span>
              </button>
              <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                ·
              </span>
              <span
                title={BUILD_TIMESTAMP ? `Build: ${BUILD_TIMESTAMP}` : BUILD_LABEL}
                data-build-version={BUILD_LABEL}
                className="text-[#94A3B8] dark:text-[#64748B] select-all"
              >
                {BUILD_LABEL}
              </span>
            </div>
          </div>
        </footer>

        {/* Modals & Drawers */}
        {activeWorkspace && (
          <AnnualEntryModal
            isOpen={annualEntryModal.open}
            workspace={activeWorkspace}
            language={lang}
            currency={state.currency}
            eurRate={state.eurRate}
            initialType={annualEntryModal.initialType}
            editingItem={annualEntryModal.editingItem}
            onClose={() =>
              setAnnualEntryModal((prev) => ({
                ...prev,
                open: false,
                editingItem: null,
                sourceTransactionId: null,
              }))
            }
            onSave={handleSaveAnnualItem}
          />
        )}

        <BudgetFormModal
          isOpen={budgetModal.open}
          mode={budgetModal.mode}
          isFirstBudget={state.budgets.length === 0}
          language={lang}
          currency={state.currency}
          eurRate={state.eurRate}
          learningProgress={learningProgress}
          initialName={budgetModal.targetBudget?.workspaceName ?? ''}
          initialSubtitle={budgetModal.targetBudget?.entitySubtitle ?? ''}
          initialPeriod={
            budgetModal.targetBudget?.periodLabel ?? String(new Date().getFullYear())
          }
          initialBudgetMode={
            budgetModal.targetBudget?.mode ??
            budgetModal.initialBudgetMode ??
            'personal'
          }
          onUnlockBusinessByBypass={() => handleUnlockBusinessByBypass(false)}
          onClose={() => setBudgetModal({ open: false, mode: 'create' })}
          onSubmit={handleSubmitBudgetModal}
        />

        {activeWorkspace && (
          <ImportCsvModal
            key={`csv-modal-${activeWorkspace.id}`}
            isOpen={importOpen}
            workspace={activeWorkspace}
            language={lang}
            currency={state.currency}
            eurRate={state.eurRate}
            onClose={() => setImportOpen(false)}
            onLoadDemoBudget={handleLoadDemoBudget}
            onImport={handleImportCsvRows}
          />
        )}

        {activeWorkspace && (
          <AddModuleDrawer
            isOpen={addModuleOpen}
            workspace={activeWorkspace}
            language={lang}
            currency={state.currency}
            eurRate={state.eurRate}
            onClose={() => setAddModuleOpen(false)}
            onToggleBuiltInModule={handleToggleBuiltInModule}
            onApplyBlockPreset={handleApplyBlockPreset}
            onResetToDefaultView={handleResetModuleWorkspaceToDefault}
            onCreateCustomBucket={handleCreateCustomBucket}
          />
        )}

        <SettingsDrawer
          isOpen={settingsOpen}
          language={lang}
          currency={state.currency}
          eurRate={state.eurRate}
          experienceLevel={
            learningProgress.isExperiencedMode ? 'experienced' : 'beginner'
          }
          businessModeEnabled={Boolean(state.businessModeEnabled)}
          budgets={state.budgets}
          personalBudgetCount={
            state.budgets.filter((b) => b.domain === 'private').length
          }
          businessBudgetCount={
            state.budgets.filter((b) => b.domain === 'business').length
          }
          hasActiveBudget={Boolean(activeWorkspace && !isBudgetLocked(activeWorkspace))}
          securityConfig={securityConfig}
          protectedSessionIds={protectedSessionIds}
          focusSecurityToken={securityFocusToken}
          focusSectionRequest={settingsFocusRequest}
          onClose={() => setSettingsOpen(false)}
          onChangeLanguage={handleLanguageChange}
          onChangeCurrency={handleCurrencyChange}
          themePreference={themePreference}
          resolvedTheme={resolvedTheme}
          onChangeTheme={handleChangeTheme}
          onChangeExperienceLevel={handleChangeExperienceLevel}
          onToggleBusinessMode={handleToggleBusinessMode}
          onOpenSecurityAction={(action) => setSecurityModalAction(action)}
          onUpdateAutoLockPrefs={handleUpdateAutoLockPrefs}
          onLockAppNow={handleLockAppNow}
          onLockProtectedBudgetNow={(budgetId) => {
            setSettingsOpen(false);
            handleLockProtectedBudgetNow(budgetId);
          }}
          onOpenDataVault={() => {
            flushPendingSave();
            setVaultOpen(true);
          }}
          onOpenLocalAiSetup={() => {
            if (activeWorkspace && !isBudgetLocked(activeWorkspace)) {
              setAnalystSettingsTrigger((n) => n + 1);
              setAnalystOpen(true);
            }
          }}
          onOpenHelp={() => setHelpOpen(true)}
          onOpenBudget={handleOpenBudget}
          onArchiveBudget={handleArchiveBudget}
          onRestoreArchivedBudget={handleRestoreArchivedBudget}
          onRequestLockBudget={handleRequestLockBudget}
          onRequestRemoveBudgetLock={handleRequestRemoveBudgetLock}
          onOpenExportForBudget={(budgetId) =>
            setExportModal({ open: true, budgetId })
          }
        />

        <HelpCenterDrawer
          isOpen={helpOpen}
          language={lang}
          hasAnyBudget={state.budgets.length > 0}
          hasActiveUnlockedBudget={Boolean(
            activeWorkspace && !isBudgetLocked(activeWorkspace)
          )}
          isOverviewView={
            state.activeView === 'overview' ||
            !activeWorkspace ||
            isBudgetLocked(activeWorkspace)
          }
          onClose={() => setHelpOpen(false)}
          onOpenSecuritySettings={handleOpenSecuritySettings}
          onOpenSettingsSection={handleOpenSettingsSection}
          onOpenDataVault={() => {
            flushPendingSave();
            setVaultOpen(true);
          }}
          onOpenExport={() =>
            setExportModal({
              open: true,
              budgetId: activeWorkspace?.id ?? state.budgets[0]?.id,
            })
          }
          onOpenLocalAiSetup={() => {
            if (activeWorkspace && !isBudgetLocked(activeWorkspace)) {
              setAnalystSettingsTrigger((n) => n + 1);
              setAnalystOpen(true);
            }
          }}
          onOpenImportCsv={() => {
            if (activeWorkspace && !isBudgetLocked(activeWorkspace)) {
              setImportOpen(true);
            }
          }}
          onOpenAddModule={() => {
            if (activeWorkspace && !isBudgetLocked(activeWorkspace)) {
              setAddModuleOpen(true);
            }
          }}
          onGoToOverview={() => handleSelectView('overview')}
        />

        <SecuritySetupModal
          isOpen={securityModalAction !== null}
          action={securityModalAction}
          securityConfig={securityConfig}
          language={lang}
          onClose={() => setSecurityModalAction(null)}
          onUpdated={(nextConfig, msg) => {
            setSecurityConfig(nextConfig);
            setToastMessage(msg);
          }}
        />

        <DataVaultModal
          isOpen={vaultOpen}
          language={lang}
          fullState={buildEncryptedStateForStorage(state)}
          activeWorkspace={
            activeWorkspace && !isBudgetLocked(activeWorkspace)
              ? activeWorkspace
              : undefined
          }
          onClose={() => setVaultOpen(false)}
          onRestoreVault={handleRestoreVaultData}
          onResetActiveBudget={handleResetActiveBudget}
          onWipePartition={handleWipePartition}
          onWipeAllData={handleWipeAllLocalData}
          onLoadTestPersonalBudget={handleLoadTestPersonalBudget}
          onResetTestModeAll={handleResetTestModeAll}
          onOpenBudget={handleOpenBudget}
          onArchiveBudget={handleArchiveBudget}
          onRestoreArchivedBudget={handleRestoreArchivedBudget}
          onRequestLockBudget={handleRequestLockBudget}
          onRequestUnlockBudget={handleRequestUnlockBudget}
          onOpenExportForBudget={(budgetId) =>
            setExportModal({ open: true, budgetId })
          }
          onOpenImportCsv={
            activeWorkspace && !isBudgetLocked(activeWorkspace)
              ? () => setImportOpen(true)
              : undefined
          }
        />

        <ExportBudgetModal
          isOpen={exportModal.open}
          budgets={state.budgets}
          defaultBudgetId={exportModal.budgetId ?? activeWorkspace?.id}
          language={lang}
          currency={state.currency}
          eurRate={state.eurRate}
          onClose={() => setExportModal({ open: false })}
          onPrintPdf={handlePrintBudgetPdf}
          onToast={(msg) => setToastMessage(msg)}
        />

        <BudgetPasswordModal
          isOpen={passwordModal.open}
          mode={passwordModal.mode}
          budget={passwordModal.budget}
          language={lang}
          purposeHint={passwordModal.purposeHint}
          allowPermanentRemove={Boolean(passwordModal.allowPermanentRemove)}
          onClose={() =>
            setPasswordModal({ open: false, mode: 'lock', budget: null })
          }
          onSubmitLock={handleSubmitLockBudget}
          onSubmitUnlock={handleSubmitUnlockBudget}
          onSubmitRemoveLock={handleSubmitRemoveBudgetLock}
        />

        {activeWorkspace && !isBudgetLocked(activeWorkspace) && (
          <LocalAnalystDrawer
            key={`analyst-${activeWorkspace.id}`}
            isOpen={analystOpen}
            workspace={activeWorkspace}
            language={lang}
            currency={state.currency}
            eurRate={state.eurRate}
            initialPrompt={pendingAnalystPrompt}
            openAiSettingsTrigger={analystSettingsTrigger}
            canRevertLastApply={
              Boolean(analystUndoSnapshot) &&
              analystUndoSnapshot?.id === activeWorkspace.id
            }
            onClose={() => setAnalystOpen(false)}
            onApplyProposals={handleApplyAnalystProposals}
            onRevertAppliedProposals={handleRevertAnalystProposals}
            onAssistantStatusChange={setAssistantStatus}
          />
        )}
      </div>

      {/* Dedicated 2–3 Page Bank-Advisor Print/PDF Report (hidden on screen, sole output in @media print) */}
      {printWorkspace && (
        <BankAdvisorPrintReport
          workspace={printWorkspace}
          language={lang}
          currency={state.currency}
          eurRate={state.eurRate}
          includeTransactions={Boolean(printJob?.includeTransactions)}
        />
      )}
    </MotionConfig>
  );
}
