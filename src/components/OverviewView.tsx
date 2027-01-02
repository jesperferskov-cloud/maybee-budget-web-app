import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Copy,
  Database,
  Download,
  FileDown,
  FileSpreadsheet,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  BudgetDomain,
  BudgetMode,
  BusinessSubType,
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../types/budget';
import {
  AnnualBudgetSummary,
  computeStartupBudgetSummary,
  computeWorkspaceAnnualSummary,
  getDefaultAnnualBasis,
  StartupBudgetSummary,
} from '../utils/annualCalculations';
import {
  computeWorkspaceMetrics,
  DerivedMetrics,
  isVatAndTaxEnabled,
} from '../utils/calculations';
import { DOMAIN_THEME, getDomainTheme } from '../utils/domainTheme';
import { formatMoney, formatTimeHHMM } from '../utils/format';
import { getBusinessSubTypeLabel, getDomainLabel, t } from '../utils/i18n';
import { LearningProgressStatus } from '../utils/learningProgress';
import { downloadDemoBudgetCsv } from '../data/demoBudget';
import { isBudgetLocked } from '../utils/vault';
import { BusinessUnlockPanel } from './BusinessUnlockPanel';

interface OverviewViewProps {
  budgets: WorkspaceDataset[];
  activeBudgetId: string;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  learningProgress: LearningProgressStatus;
  businessModeEnabled: boolean;
  onEnableBusinessMode: () => void;
  onOpenBudget: (budgetId: string, subType?: BusinessSubType) => void;
  onCreateBudget: (preferredMode?: BudgetMode) => void;
  onLoadDemoBudget: () => void;
  onUnlockBusinessByBypass: (openCreateBusinessModal?: boolean) => void;
  onOpenDataVault: () => void;
  onRenameBudget: (budget: WorkspaceDataset) => void;
  onDuplicateBudget: (budgetId: string) => void;
  onDeleteBudget: (budgetId: string) => void;
  onArchiveBudget: (budgetId: string) => void;
  onRestoreArchivedBudget: (budgetId: string) => void;
  onRequestLockBudget: (budget: WorkspaceDataset) => void;
  onRequestUnlockBudget: (budget: WorkspaceDataset) => void;
  onExportBudget: (budgetId: string) => void;
}

interface BudgetRowModel {
  budget: WorkspaceDataset;
  metrics: DerivedMetrics;
  annualSummary: AnnualBudgetSummary;
  startupSummary: StartupBudgetSummary | null;
  vatEnabled: boolean;
}

interface DomainSummary {
  domain: BudgetDomain;
  count: number;
  incomeDkk: number;
  outflowDkk: number;
  netCashflowDkk: number;
  yearEndBalanceDkk: number;
  outputVatDkk: number;
  inputVatDkk: number;
  netVatBalanceDkk: number;
  reverseChargeTotalDkk: number;
  deductibleExpensesDkk: number;
  estimatedTaxProvisionDkk: number;
  vatBudgetCount: number;
  savingsGoalsMonthlyDkk: number;
}

function summarizeDomainRows(
  domain: BudgetDomain,
  rows: BudgetRowModel[]
): DomainSummary {
  const scopedRows = rows.filter((row) => row.budget.domain === domain);
  let incomeDkk = 0;
  let outflowDkk = 0;
  let netCashflowDkk = 0;
  let yearEndBalanceDkk = 0;
  let outputVatDkk = 0;
  let inputVatDkk = 0;
  let netVatBalanceDkk = 0;
  let reverseChargeTotalDkk = 0;
  let deductibleExpensesDkk = 0;
  let estimatedTaxProvisionDkk = 0;
  let vatBudgetCount = 0;
  let savingsGoalsMonthlyDkk = 0;

  for (const row of scopedRows) {
    incomeDkk += row.metrics.totalIncomeDkk;
    outflowDkk += row.metrics.totalOutflowDkk;
    netCashflowDkk += row.metrics.netOperatingCashflowDkk;
    yearEndBalanceDkk += row.annualSummary.yearEndBalanceDkk;

    if (domain === 'private') {
      savingsGoalsMonthlyDkk += row.budget.savingsGoals.reduce(
        (sum, g) => sum + g.monthlyContributionDkk,
        0
      );
    }

    if (domain === 'business' && row.vatEnabled) {
      vatBudgetCount += 1;
      outputVatDkk += row.metrics.outputVatDkk;
      inputVatDkk += row.metrics.inputVatDkk;
      netVatBalanceDkk += row.metrics.netVatBalanceDkk;
      reverseChargeTotalDkk += row.metrics.reverseChargeTotalDkk;
      deductibleExpensesDkk += row.metrics.deductibleExpensesDkk;
      estimatedTaxProvisionDkk += row.metrics.estimatedTaxProvisionDkk;
    }
  }

  return {
    domain,
    count: scopedRows.length,
    incomeDkk,
    outflowDkk,
    netCashflowDkk,
    yearEndBalanceDkk,
    outputVatDkk,
    inputVatDkk,
    netVatBalanceDkk,
    reverseChargeTotalDkk,
    deductibleExpensesDkk,
    estimatedTaxProvisionDkk,
    vatBudgetCount,
    savingsGoalsMonthlyDkk,
  };
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  budgets,
  activeBudgetId,
  language,
  currency,
  eurRate,
  learningProgress,
  businessModeEnabled,
  onEnableBusinessMode,
  onOpenBudget,
  onCreateBudget,
  onLoadDemoBudget,
  onUnlockBusinessByBypass,
  onOpenDataVault,
  onRenameBudget,
  onDuplicateBudget,
  onDeleteBudget,
  onArchiveBudget,
  onRestoreArchivedBudget,
  onRequestLockBudget,
  onRequestUnlockBudget,
  onExportBudget,
}) => {
  const [domainFilter, setDomainFilter] = useState<'all' | BudgetDomain>('all');
  const [archiveTab, setArchiveTab] = useState<'active' | 'archived'>('active');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const da = language === 'da';

  const fmt = (val: number, opts?: { signed?: boolean; decimals?: number }) =>
    formatMoney(val, currency, { eurRate, ...opts });

  const allModels: BudgetRowModel[] = useMemo(
    () =>
      budgets.map((budget) => ({
        budget,
        metrics: computeWorkspaceMetrics(budget),
        annualSummary: computeWorkspaceAnnualSummary(
          budget,
          getDefaultAnnualBasis(budget)
        ),
        startupSummary:
          budget.domain === 'business'
            ? computeStartupBudgetSummary(budget.startupBudget)
            : null,
        vatEnabled: isVatAndTaxEnabled(budget),
      })),
    [budgets]
  );

  const activeModels = useMemo(
    () => allModels.filter((item) => !item.budget.archived),
    [allModels]
  );

  const archivedModels = useMemo(
    () => allModels.filter((item) => Boolean(item.budget.archived)),
    [allModels]
  );

  const effectiveArchiveTab: 'active' | 'archived' =
    archiveTab === 'active' && activeModels.length === 0 && archivedModels.length > 0
      ? 'archived'
      : archiveTab;

  const activeUnlockedModels = useMemo(
    () => activeModels.filter((item) => !isBudgetLocked(item.budget)),
    [activeModels]
  );

  const tableBaseModels =
    effectiveArchiveTab === 'archived' ? archivedModels : activeModels;

  // Strictly isolated domain slices — never mixed or carried over
  const privateActiveUnlocked = useMemo(
    () => activeUnlockedModels.filter((r) => r.budget.domain === 'private'),
    [activeUnlockedModels]
  );
  const businessActiveUnlocked = useMemo(
    () => activeUnlockedModels.filter((r) => r.budget.domain === 'business'),
    [activeUnlockedModels]
  );

  const privateTableModels = useMemo(
    () => tableBaseModels.filter((r) => r.budget.domain === 'private'),
    [tableBaseModels]
  );
  const businessTableModels = useMemo(
    () => tableBaseModels.filter((r) => r.budget.domain === 'business'),
    [tableBaseModels]
  );

  const allBusinessCount = useMemo(
    () => allModels.filter((r) => r.budget.domain === 'business').length,
    [allModels]
  );

  const privateSummary = useMemo(
    () => summarizeDomainRows('private', privateActiveUnlocked),
    [privateActiveUnlocked]
  );
  const businessSummary = useMemo(
    () => summarizeDomainRows('business', businessActiveUnlocked),
    [businessActiveUnlocked]
  );

  const businessStartupModels = useMemo(
    () => businessActiveUnlocked.filter((r) => r.startupSummary !== null),
    [businessActiveUnlocked]
  );

  const businessStartupOverview = useMemo(() => {
    if (businessStartupModels.length === 0) return null;
    let totalStartupRequiredDkk = 0;
    let totalStartupNetCapexDkk = 0;
    let totalStartupVatDkk = 0;
    let totalAvailableCapitalDkk = 0;
    let totalRemainingCapitalDkk = 0;
    let totalLiquidityReserveDkk = 0;
    let totalCashBalanceDkk = 0;
    let totalMonthlyBurnDkk = 0;
    let lowestIntraMonthTroughDkk = Infinity;

    for (const row of businessStartupModels) {
      const st = row.startupSummary!;
      totalStartupRequiredDkk += st.totalGrossRequiredDkk;
      totalStartupNetCapexDkk += st.totalNetCapexDkk;
      totalStartupVatDkk += st.totalInputVatDkk;
      totalAvailableCapitalDkk += st.totalAvailableCapitalDkk;
      totalRemainingCapitalDkk += st.remainingOperatingCapitalDkk;
      totalLiquidityReserveDkk += st.liquidityReserveDkk;
      totalCashBalanceDkk += row.budget.cashBalanceDkk;

      const avgMonthlyNet =
        (row.annualSummary.totalIncomeDkk - row.annualSummary.totalBudgetExpenseDkk) / 12;
      if (avgMonthlyNet < 0) {
        totalMonthlyBurnDkk += Math.abs(avgMonthlyNet);
      }
      if (row.annualSummary.intraMonthMinBalanceDkk < lowestIntraMonthTroughDkk) {
        lowestIntraMonthTroughDkk = row.annualSummary.intraMonthMinBalanceDkk;
      }
    }

    // Zero double-counting: cashBalanceDkk holds manual operating cash, liquidityReserveDkk is the earmarked reserve, and remainingOperatingCapitalDkk is unallocated surplus
    const combinedOperatingCashDkk =
      totalCashBalanceDkk +
      totalLiquidityReserveDkk +
      Math.max(0, totalRemainingCapitalDkk);
    const operatingRunwayMonths =
      totalMonthlyBurnDkk > 0 ? combinedOperatingCashDkk / totalMonthlyBurnDkk : null;

    return {
      totalStartupRequiredDkk,
      totalStartupNetCapexDkk,
      totalStartupVatDkk,
      totalAvailableCapitalDkk,
      totalRemainingCapitalDkk,
      totalLiquidityReserveDkk,
      totalCashBalanceDkk,
      totalMonthlyBurnDkk,
      operatingRunwayMonths,
      lowestIntraMonthTroughDkk:
        lowestIntraMonthTroughDkk === Infinity ? 0 : lowestIntraMonthTroughDkk,
    };
  }, [businessStartupModels]);

  const formatBudgetCount = (count: number) =>
    count === 1
      ? `1 ${t(language, 'budgetCountSingle')}`
      : `${count} ${t(language, 'budgetsCount')}`;

  const getVatStatusText = (
    netVatBalanceDkk: number
  ): { label: string; colorClass: string } => {
    if (netVatBalanceDkk > 0) {
      return { label: t(language, 'kpiVatPayable'), colorClass: 'text-[#3A4C86] dark:text-[#93A8E8]' };
    }
    if (netVatBalanceDkk < 0) {
      return { label: t(language, 'kpiVatReceivable'), colorClass: 'text-[#157A5B] dark:text-[#34D399]' };
    }
    return { label: t(language, 'kpiVatBalanced'), colorClass: 'text-[#64748B] dark:text-[#94A3B8]' };
  };

  const privateTheme = getDomainTheme('private');
  const businessTheme = getDomainTheme('business');

  const showBusinessTrack = businessModeEnabled || allBusinessCount > 0;
  const effectiveDomainFilter: 'all' | BudgetDomain = showBusinessTrack
    ? domainFilter
    : 'all';
  const showPrivateSection =
    effectiveDomainFilter === 'all' || effectiveDomainFilter === 'private';
  const showBusinessSection =
    showBusinessTrack &&
    (effectiveDomainFilter === 'all' || effectiveDomainFilter === 'business');

  const renderDomainTable = (
    rows: BudgetRowModel[],
    domain: BudgetDomain
  ) => {
    const isBusiness = domain === 'business';
    const domainTheme = getDomainTheme(domain);

    if (rows.length === 0) {
      return (
        <div className="px-5 py-10 text-center">
          <div className="text-[13.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">
            {effectiveArchiveTab === 'archived'
              ? da
                ? `Ingen arkiverede ${getDomainLabel(domain, language).toLowerCase()}-budgetter`
                : `No archived ${getDomainLabel(domain, language).toLowerCase()} budgets`
              : da
              ? `Ingen ${getDomainLabel(domain, language).toLowerCase()}-budgetter endnu`
              : `No ${getDomainLabel(domain, language).toLowerCase()} budgets yet`}
          </div>
          <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-1 max-w-[460px] mx-auto">
            {effectiveArchiveTab === 'archived'
              ? da
                ? 'Klik på arkiv-ikonet ud for et aktivt budget for at flytte det til arkivet.'
                : 'Click the archive button on any active budget to store it here.'
              : isBusiness
              ? da
                ? 'Opret et virksomhedsbudget med Etableringsbudget, Driftsbudget, 25% dansk moms og skattereserve — fuldt adskilt fra Privat.'
                : 'Create a business budget with Startup Budget, Operating Budget, 25% Danish VAT, and tax reserves — strictly separated from Personal.'
              : da
              ? 'Opret et privatbudget til husstand, faste udgifter og opsparing — helt uden moms- og regnskabsstøj.'
              : 'Create a personal budget for household income, expenses, and savings — zero VAT or accounting clutter.'}
          </p>
          {effectiveArchiveTab === 'active' && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onCreateBudget(isBusiness ? 'smb' : 'personal')}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {isBusiness
                    ? da
                      ? 'Nyt Virksomhed-budget'
                      : 'New Business budget'
                    : da
                    ? 'Nyt Privat-budget'
                    : 'New Personal budget'}
                </span>
              </button>

              {!isBusiness && (
                <>
                  <button
                    type="button"
                    onClick={onLoadDemoBudget}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1]" />
                    <span>
                      {da
                        ? 'Indlæs eksempelbudget (Demo)'
                        : 'Load sample budget (Demo)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadDemoBudgetCsv(language, currency, eurRate)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8]" />
                    <span>{da ? 'Hent eksempel-CSV' : 'Download sample CSV'}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                {t(language, 'colBudgetName')}
              </th>
              {isBusiness && (
                <th className="py-2.5 px-3 whitespace-nowrap">
                  {da ? 'Budgetvisning' : 'View'}
                </th>
              )}
              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                {isBusiness
                  ? da
                    ? 'Omsætning'
                    : 'Revenue'
                  : t(language, 'colIncome')}
              </th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                {isBusiness
                  ? da
                    ? 'Driftsudgifter'
                    : 'Operating Exp.'
                  : t(language, 'colExpenses')}
              </th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                {t(language, 'colNetCashflow')}
              </th>
              {isBusiness && (
                <th className="py-2.5 px-3 text-right whitespace-nowrap">
                  {t(language, 'colVatStatus')}
                </th>
              )}
              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                {t(language, 'colUpdated')}
              </th>
              <th className="no-print py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                {t(language, 'colActions')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B] text-[12px]">
            {rows.map(({ budget, metrics, annualSummary, vatEnabled }) => {
              const isCurrent = budget.id === activeBudgetId && !budget.archived;
              const isDeleting = confirmDeleteId === budget.id;
              const locked = isBudgetLocked(budget);

              const annualStatusLabel = locked
                ? da
                  ? 'Adgangskodebeskyttet (AES-256)'
                  : 'Password-protected (AES-256)'
                : annualSummary.annualStatus === 'deficit'
                ? `${t(language, 'statusDeficit')} (${annualSummary.deficitMonthsCount} ${
                    da ? 'mdr.' : 'mo'
                  })`
                : annualSummary.annualStatus === 'below_target'
                ? t(language, 'statusBelowTarget')
                : t(language, 'statusBalanced');
              const annualStatusColor = locked
                ? 'text-[#3A4C86] dark:text-[#93A8E8]'
                : annualSummary.annualStatus === 'deficit'
                ? 'text-[#B42840] dark:text-[#FB7185]'
                : annualSummary.annualStatus === 'below_target'
                ? 'text-[#A65F14] dark:text-[#FBBF24]'
                : 'text-[#157A5B] dark:text-[#34D399]';

              return (
                <tr
                  key={budget.id}
                  className={`group ${domainTheme.hoverBg} transition-colors duration-150`}
                >
                  <td className="py-3 pl-5 pr-3 min-w-[220px]">
                    <button
                      type="button"
                      onClick={() =>
                        budget.archived
                          ? onRestoreArchivedBudget(budget.id)
                          : onOpenBudget(budget.id)
                      }
                      className="text-left group/name focus-visible:outline-2 focus-visible:outline-[#3A4C86] dark:focus-visible:outline-[#93A8E8] rounded"
                    >
                      <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] group-hover/name:text-[#3A4C86] transition-colors">
                        <span>{budget.workspaceName}</span>
                        {budget.isDemo && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[10px] font-medium text-[#475569] dark:text-[#94A3B8] leading-none shrink-0">
                            Demo
                          </span>
                        )}
                        {locked && (
                          <Lock
                            aria-label={da ? 'Beskyttet' : 'Locked'}
                            className="w-3.5 h-3.5 text-[#3A4C86] dark:text-[#93A8E8] shrink-0"
                          />
                        )}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="truncate max-w-[230px]">
                          {budget.entitySubtitle}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium whitespace-nowrap ${annualStatusColor}`}>
                          {annualStatusLabel}
                        </span>
                        {isCurrent && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`${domainTheme.text} font-medium whitespace-nowrap`}
                            >
                              {t(language, 'activeBudgetLabel')}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  </td>

                  {isBusiness && (
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="text-[11.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8]">
                        {getBusinessSubTypeLabel(
                          budget.businessSubType ?? 'operating',
                          language
                        )}
                      </span>
                    </td>
                  )}

                  <td className="py-3 px-3 text-right tabular text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap">
                    {locked ? (
                      <span className="text-[#94A3B8] dark:text-[#64748B]">—</span>
                    ) : (
                      fmt(metrics.totalIncomeDkk)
                    )}
                  </td>

                  <td className="py-3 px-3 text-right tabular text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                    {locked ? (
                      <span className="text-[#94A3B8] dark:text-[#64748B]">—</span>
                    ) : (
                      fmt(metrics.totalOutflowDkk)
                    )}
                  </td>

                  <td className="py-3 px-3 text-right tabular whitespace-nowrap">
                    {locked ? (
                      <span className="text-[#94A3B8] dark:text-[#64748B] text-[11px]">
                        {da ? 'Låst' : 'Locked'}
                      </span>
                    ) : (
                      <>
                        <div
                          className={`font-medium ${
                            metrics.netOperatingCashflowDkk >= 0
                              ? 'text-[#157A5B] dark:text-[#34D399]'
                              : 'text-[#B42840] dark:text-[#FB7185]'
                          }`}
                        >
                          {fmt(metrics.netOperatingCashflowDkk, { signed: true })}
                        </div>
                        <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                          {da ? 'Slutsaldo (Dec):' : 'Year-end (Dec):'}{' '}
                          <span
                            className={
                              annualSummary.yearEndBalanceDkk < 0
                                ? 'text-[#B42840] dark:text-[#FB7185] font-medium'
                                : 'text-[#475569] dark:text-[#94A3B8]'
                            }
                          >
                            {fmt(annualSummary.yearEndBalanceDkk)}
                          </span>
                        </div>
                      </>
                    )}
                  </td>

                  {isBusiness && (
                    <td className="py-3 px-3 text-right tabular whitespace-nowrap">
                      {locked || !vatEnabled ? (
                        <span className="text-[#94A3B8] dark:text-[#64748B]">—</span>
                      ) : metrics.netVatBalanceDkk > 0 ? (
                        <div>
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                            {fmt(metrics.netVatPayableDkk)}
                          </div>
                          <div className="text-[11px] text-[#3A4C86] dark:text-[#93A8E8]">
                            {t(language, 'kpiVatPayable')}
                          </div>
                        </div>
                      ) : metrics.netVatBalanceDkk < 0 ? (
                        <div>
                          <div className="font-medium text-[#157A5B] dark:text-[#34D399]">
                            {fmt(metrics.vatReceivableDkk)}
                          </div>
                          <div className="text-[11px] text-[#157A5B] dark:text-[#34D399]">
                            {t(language, 'kpiVatReceivable')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          {t(language, 'kpiVatBalanced')}
                        </span>
                      )}
                    </td>
                  )}

                  <td className="py-3 px-3 text-right tabular text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                    {budget.archived && budget.archivedAt
                      ? budget.archivedAt.slice(0, 10)
                      : formatTimeHHMM(budget.updatedAt)}
                  </td>

                  <td className="no-print py-3 pl-3 pr-5 text-right whitespace-nowrap">
                    {isDeleting ? (
                      <div className="inline-flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteBudget(budget.id);
                            setConfirmDeleteId(null);
                          }}
                          className="font-medium text-[#B42840] dark:text-[#FB7185] hover:underline"
                        >
                          {t(language, 'confirm')}
                        </button>
                        <span className="text-[#CBD5E1] dark:text-[#334155]">/</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                        >
                          {t(language, 'cancel')}
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-1">
                        {budget.archived ? (
                          <button
                            type="button"
                            onClick={() => onRestoreArchivedBudget(budget.id)}
                            className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#0F172A] dark:border-[#94A3B8] bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[11px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                          >
                            <ArchiveRestore className="w-3 h-3" />
                            <span>{da ? 'Gendan fra arkiv' : 'Restore'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenBudget(budget.id)}
                            className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors"
                          >
                            <span>
                              {locked
                                ? da
                                  ? 'Lås op'
                                  : 'Unlock'
                                : t(language, 'actionOpen')}
                            </span>
                            <ArrowRight className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8]" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onExportBudget(budget.id)}
                          title={da ? 'Eksportér budget' : 'Export budget'}
                          aria-label={`${da ? 'Eksportér' : 'Export'} ${budget.workspaceName}`}
                          className="w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            locked
                              ? onRequestUnlockBudget(budget)
                              : onRequestLockBudget(budget)
                          }
                          title={
                            locked
                              ? da
                                ? 'Lås budget op'
                                : 'Unlock budget'
                              : da
                              ? 'Beskyt med adgangskode'
                              : 'Protect with password'
                          }
                          aria-label={
                            locked
                              ? `${da ? 'Lås op' : 'Unlock'} ${budget.workspaceName}`
                              : `${da ? 'Beskyt' : 'Protect'} ${budget.workspaceName}`
                          }
                          className={`w-7 h-7 inline-flex items-center justify-center rounded transition-colors ${
                            locked
                              ? 'text-[#3A4C86] dark:text-[#93A8E8] hover:bg-[#EEF2FF] dark:hover:bg-[#1E2C4D]'
                              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                          }`}
                        >
                          {locked ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {!budget.archived && (
                          <>
                            <button
                              type="button"
                              onClick={() => onArchiveBudget(budget.id)}
                              title={da ? 'Arkivér budget' : 'Archive budget'}
                              aria-label={`${da ? 'Arkivér' : 'Archive'} ${budget.workspaceName}`}
                              className="w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRenameBudget(budget)}
                              title={t(language, 'actionRename')}
                              aria-label={`${t(language, 'actionRename')} ${budget.workspaceName}`}
                              className="w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                onClick={() => onDuplicateBudget(budget.id)}
                                title={t(language, 'actionDuplicate')}
                                aria-label={`${t(language, 'actionDuplicate')} ${budget.workspaceName}`}
                                className="w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}

                        {budget.isDemo ? (
                          <button
                            type="button"
                            onClick={() => onDeleteBudget(budget.id)}
                            title={da ? 'Slet demobudget med ét klik' : 'Delete demo budget in one click'}
                            aria-label={`${da ? 'Slet demo' : 'Delete demo'} ${budget.workspaceName}`}
                            className="h-7 px-2 inline-flex items-center gap-1 rounded border border-[#F4C4CE] dark:border-[#6B1D30] bg-[#FDF2F4] dark:bg-[#3B111C]/55 text-[11px] font-medium text-[#B42840] dark:text-[#FB7185] hover:bg-[#FCE7EB] dark:hover:bg-[#4C1423]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B42840]/30 dark:focus-visible:ring-[#FB7185]/40 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>{da ? 'Slet demo' : 'Delete demo'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(budget.id)}
                            title={t(language, 'actionDelete')}
                            aria-label={`${t(language, 'actionDelete')} ${budget.workspaceName}`}
                            className="w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#B42840] dark:hover:text-[#FDA4AF] hover:bg-[#FDF2F4] dark:hover:bg-[#4C1423]/70 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  if (budgets.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] leading-tight">
            {t(language, 'overviewTitle')}
          </h1>
          <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            {businessModeEnabled
              ? da
                ? 'Adskilt lokal budgetstyring for Privat og Virksomhed'
                : 'Separated local-first budgeting for Personal and Business'
              : da
              ? 'Lokal budgetstyring til husstand og privatøkonomi'
              : 'Local-first budgeting for household and personal finances'}
          </p>
        </div>

        <section className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl px-6 py-12 sm:px-10 sm:py-16 flex flex-col items-center text-center">
          <div className="w-11 h-11 rounded-lg bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-center mb-5">
            <svg
              width="22"
              height="22"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="1.5"
                y="1.5"
                width="17"
                height="17"
                rx="4"
                className="stroke-[#0F172A] dark:stroke-[#F1F5F9]"
                strokeWidth="1.5"
              />
              <line x1="6" y1="7" x2="14" y2="7" className="stroke-[#6B5E4F] dark:stroke-[#D6C7B5]" strokeWidth="1.5" />
              <line x1="6" y1="10.2" x2="11.5" y2="10.2" className="stroke-[#0F172A] dark:stroke-[#F1F5F9]" strokeWidth="1.5" />
              <line x1="6" y1="13.4" x2="14" y2="13.4" className="stroke-[#3A4C86] dark:stroke-[#93A8E8]" strokeWidth="1.5" />
            </svg>
          </div>

          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9]">
            {da ? 'Velkommen til maybee budget' : 'Welcome to maybee budget'}
          </h2>
          <p className="mt-2 max-w-[520px] text-[13.5px] leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            {da
              ? 'Få overblik over indtægter, faste udgifter, månedlig overførsel og "hvad nu hvis"-scenarier i din privatøkonomi. Alle tal gemmes udelukkende lokalt på din egen enhed.'
              : 'Get clarity on income, regular expenses, monthly transfers, and "what if" scenarios in your personal budget. All figures stay stored strictly locally on your device.'}
          </p>

          <div className="mt-7 flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onCreateBudget('personal')}
                className="h-10 px-5 inline-flex items-center gap-2 rounded-lg bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[13px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors duration-150 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {da ? 'Start dit første Privat-budget' : 'Start your first Personal budget'}
                </span>
              </button>

              {businessModeEnabled && (
                <button
                  type="button"
                  onClick={() => onCreateBudget('smb')}
                  className="h-10 px-4 inline-flex items-center gap-2 rounded-lg border border-[#D5DDEC] dark:border-[#26355C] bg-[#F2F4FA] dark:bg-[#141D33] text-[13px] font-medium text-[#3A4C86] dark:text-[#93A8E8] hover:bg-[#E7ECF7] dark:hover:bg-[#1E2C4D] transition-colors duration-150 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {da ? 'Nyt Virksomhed-budget' : 'New Business budget'}
                  </span>
                </button>
              )}
            </div>

            {/* Non-destructive Demo Budget & Sample CSV Secondary Actions */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onLoadDemoBudget}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1]" />
                <span>
                  {da
                    ? 'Indlæs eksempelbudget (Demo)'
                    : 'Load sample budget (Demo)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => downloadDemoBudgetCsv(language, currency, eurRate)}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8]" />
                <span>{da ? 'Hent eksempel-CSV' : 'Download sample CSV'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenDataVault}
              className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors"
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {da
                  ? 'Har du en backup? Gendan fra lokal .json-fil'
                  : 'Have a backup? Restore from a local .json file'}
              </span>
            </button>
          </div>

          <div
            className={`mt-10 pt-7 border-t border-[#E2E8F0] dark:border-[#1E293B] w-full ${
              businessModeEnabled
                ? 'max-w-[780px] grid-cols-1 sm:grid-cols-3'
                : 'max-w-[600px] grid-cols-1 sm:grid-cols-2'
            } grid gap-4 text-left`}
          >
            <div className="p-4 rounded-lg bg-[#F7F5F2] dark:bg-[#1C1917] border border-[#E3DDD5] dark:border-[#342E28] flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#5C4E3E] dark:text-[#D6C7B5]">
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden="true" className="w-2 h-2 rounded-[2px] bg-[#8E7F6D]" />
                    <span>{da ? 'Privat' : 'Personal'}</span>
                  </span>
                  <span className="text-[11px] font-medium text-[#157A5B] dark:text-[#34D399]">
                    {da ? 'Standard' : 'Default'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {da
                    ? 'Husstand og privatøkonomi — 12-måneders budgetmatrix, månedlig overførsel og opsparingsmål uden overflødig støj.'
                    : 'Household and personal budget management — 12-month budget matrix, monthly transfers, and savings goals with zero clutter.'}
                </p>
              </div>
            </div>

            {businessModeEnabled && (
              <div className="p-4 rounded-lg bg-[#F2F4FA] dark:bg-[#141D33] border border-[#D5DDEC] dark:border-[#26355C] flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#3A4C86] dark:text-[#93A8E8]">
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className="w-2 h-2 rounded-[2px] bg-[#4A5D9E]" />
                      <span>{da ? 'Virksomhed' : 'Business'}</span>
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {da
                      ? 'Enkeltmandsvirksomhed, ApS og A/S — Etableringsbudget, Driftsbudget, 25% dansk moms og skattereserve.'
                      : 'Sole proprietorships, ApS, and A/S — Startup Budget, Operating Budget, 25% Danish VAT, and tax reserves.'}
                  </p>
                </div>
              </div>
            )}

            <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
              <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                <Lock className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8]" />
                <span>{da ? '100% lokalt på din enhed' : '100% local on your device'}</span>
              </div>
              <p className="mt-1.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                {da
                  ? 'Dine budgetter gemmes direkte i browseren med valgfri adgangskodebeskyttelse og eksport uden eksterne servere.'
                  : 'Your budgets are stored directly in your browser with optional password protection and export with zero external servers.'}
              </p>
            </div>
          </div>

          {!businessModeEnabled && (
            <div className="mt-6 pt-4 border-t border-[#F1F5F9] dark:border-[#1E293B] w-full max-w-[600px] flex justify-center">
              <button
                type="button"
                onClick={onEnableBusinessMode}
                className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-4 hover:underline transition-colors"
              >
                {da
                  ? 'Aktivér Virksomhedsspor (valgfrit)'
                  : 'Enable Business track (optional)'}
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header — Clean & Uncluttered Action Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] leading-tight">
            {t(language, 'overviewTitle')}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
            <span>
              {showBusinessTrack
                ? da
                  ? 'Adskilt overblik for Privat og Virksomhed'
                  : 'Separated overview for Personal and Business budgets'
                : da
                ? 'Overblik over dine private budgetter'
                : 'Overview of your personal budgets'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular">
              {formatBudgetCount(activeModels.length)}
              {archivedModels.length > 0
                ? ` · ${archivedModels.length} ${da ? 'arkiveret' : 'archived'}`
                : ''}
            </span>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Domain Filter Segmented Control (Alle | Privat | Virksomhed) — only when Business track is active */}
          {showBusinessTrack && (
            <div
              role="group"
              aria-label={t(language, 'colMode')}
              className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[12px]"
            >
              {(['all', 'private', 'business'] as const).map((domain) => {
                const active = effectiveDomainFilter === domain;
                const theme =
                  domain === 'all' ? null : getDomainTheme(domain);
                const label =
                  domain === 'all'
                    ? t(language, 'modeAll')
                    : getDomainLabel(domain, language);
                const activeClass =
                  domain === 'all'
                    ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                    : `bg-[#FFFFFF] dark:bg-[#111827] ${theme!.text} border ${theme!.activeBorder}`;
                return (
                  <button
                    key={domain}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDomainFilter(domain)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors duration-150 whitespace-nowrap inline-flex items-center gap-1.5 ${
                      active
                        ? activeClass
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                    }`}
                  >
                    {theme && (
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-[1.5px] ${theme.swatch} ${
                          active ? 'opacity-100' : 'opacity-60'
                        }`}
                      />
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active / Archived Toggle */}
          <div
            role="group"
            aria-label={da ? 'Aktive eller arkiverede budgetter' : 'Active or archived budgets'}
            className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[11px]"
          >
            <button
              type="button"
              aria-pressed={effectiveArchiveTab === 'active'}
              onClick={() => setArchiveTab('active')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap tabular ${
                effectiveArchiveTab === 'active'
                  ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
              }`}
            >
              {da ? 'Aktive' : 'Active'} ({activeModels.length})
            </button>
            <button
              type="button"
              aria-pressed={effectiveArchiveTab === 'archived'}
              onClick={() => setArchiveTab('archived')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap tabular inline-flex items-center gap-1 ${
                effectiveArchiveTab === 'archived'
                  ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
              }`}
            >
              <Archive className="w-3 h-3" />
              <span>
                {da ? 'Arkiv' : 'Archived'} ({archivedModels.length})
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenDataVault}
            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 hover:border-[#CBD5E1] dark:hover:border-[#475569] transition-colors duration-150 whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            <span>{t(language, 'dataBackup')}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onCreateBudget(
                domainFilter === 'business' ? 'smb' : 'personal'
              )
            }
            className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors duration-150 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t(language, 'newBudget')}</span>
          </button>
        </div>
      </div>

      {/* ===================================================================
          PRIMARY TOP SECTION: PRIVAT (Strictly isolated — zero VAT / business)
         =================================================================== */}
      {showPrivateSection && (
        <section
          aria-labelledby="overview-section-private"
          className="flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border ${privateTheme.border} ${privateTheme.surfaceTint} text-[12px] font-semibold ${privateTheme.text}`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-[1.5px] ${privateTheme.swatch}`}
                />
                <span id="overview-section-private">
                  {getDomainLabel('private', language)}
                </span>
              </span>
              <span className="text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                {formatBudgetCount(privateTableModels.length)}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#CBD5E1] dark:text-[#334155]">
                ·
              </span>
              <span className="hidden sm:inline text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                {da
                  ? 'Husstand og privatøkonomi — uden moms-, skatte- eller regnskabsstøj'
                  : 'Household & personal finances — zero VAT, tax, or accounting clutter'}
              </span>
            </div>

            <div className="no-print flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onLoadDemoBudget}
                className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3 h-3 text-[#334155] dark:text-[#CBD5E1]" />
                <span>
                  {da
                    ? 'Indlæs eksempelbudget (Demo)'
                    : 'Load sample budget (Demo)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => downloadDemoBudgetCsv(language, currency, eurRate)}
                className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-[#475569] dark:text-[#94A3B8]" />
                <span>{da ? 'Hent eksempel-CSV' : 'Download sample CSV'}</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateBudget('personal')}
                className={`h-7 px-2.5 inline-flex items-center gap-1 rounded border ${privateTheme.border} bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium ${privateTheme.text} ${privateTheme.hoverBg} transition-colors whitespace-nowrap`}
              >
                <Plus className="w-3 h-3" />
                <span>{da ? 'Nyt Privat-budget' : 'New Personal budget'}</span>
              </button>
            </div>
          </div>

          {/* Privat KPI Strip — strictly private unlocked active budgets */}
          {effectiveArchiveTab === 'active' && privateSummary.count > 0 && (
            <div
              className={`print-card bg-[#FFFFFF] dark:bg-[#111827] border ${privateTheme.border} rounded-lg overflow-hidden`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
                <div className="px-5 py-4 min-w-0">
                  <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                    {da ? 'Indtægt (Privat · netto)' : 'Income (Personal · net)'}
                  </div>
                  <div className="mt-1 text-[21px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] tabular truncate">
                    {fmt(privateSummary.incomeDkk)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular truncate">
                    {formatBudgetCount(privateSummary.count)}
                  </div>
                </div>

                <div className="px-5 py-4 min-w-0">
                  <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                    {da ? 'Udgifter (Privat)' : 'Expenses (Personal)'}
                  </div>
                  <div className="mt-1 text-[21px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] tabular truncate">
                    {fmt(privateSummary.outflowDkk)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {da
                      ? 'Faste og variable udgifter'
                      : 'Fixed and variable expenses'}
                  </div>
                </div>

                <div className="px-5 py-4 min-w-0">
                  <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                    {da ? 'Netto råderum (md.)' : 'Monthly Net Disposable'}
                  </div>
                  <div
                    className={`mt-1 text-[21px] font-semibold tracking-[-0.025em] tabular truncate ${
                      privateSummary.netCashflowDkk >= 0
                        ? 'text-[#157A5B] dark:text-[#34D399]'
                        : 'text-[#B42840] dark:text-[#FB7185]'
                    }`}
                  >
                    {fmt(privateSummary.netCashflowDkk, { signed: true })}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {da
                      ? 'Tilbage efter indtægter og faste udgifter'
                      : 'Remaining after income and regular expenses'}
                  </div>
                </div>

                <div className="px-5 py-4 min-w-0">
                  <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                    {t(language, 'yearEndBalanceLabel')}
                  </div>
                  <div
                    className={`mt-1 text-[21px] font-semibold tracking-[-0.025em] tabular truncate ${
                      privateSummary.yearEndBalanceDkk >= 0
                        ? 'text-[#0F172A] dark:text-[#F1F5F9]'
                        : 'text-[#B42840] dark:text-[#FB7185]'
                    }`}
                  >
                    {fmt(privateSummary.yearEndBalanceDkk)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#157A5B] dark:text-[#34D399] tabular truncate">
                    {da ? 'Opsparingsmål / md.:' : 'Savings goals / mo:'}{' '}
                    {fmt(privateSummary.savingsGoalsMonthlyDkk)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Privat Budgets Table */}
          <div className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
            {renderDomainTable(privateTableModels, 'private')}
          </div>
        </section>
      )}

      {/* ===================================================================
          SECONDARY SECTION BELOW: VIRKSOMHED (Strictly isolated business data)
         =================================================================== */}
      {showBusinessSection && (
        <section
          aria-labelledby="overview-section-business"
          className={`flex flex-col gap-4 ${
            showPrivateSection ? 'pt-6 border-t border-[#E2E8F0] dark:border-[#1E293B]' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border ${businessTheme.border} ${businessTheme.surfaceTint} text-[12px] font-semibold ${businessTheme.text}`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-[1.5px] ${businessTheme.swatch}`}
                />
                <span id="overview-section-business">
                  {getDomainLabel('business', language)}
                </span>
              </span>
              <span className="text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                {formatBudgetCount(businessTableModels.length)}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#CBD5E1] dark:text-[#334155]">
                ·
              </span>
              <span className="hidden sm:inline text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                {da
                  ? 'Enkeltmandsvirksomhed, ApS & A/S · Etableringsbudget, Driftsbudget, 25% moms og skattereserve'
                  : 'Sole proprietorships, ApS & A/S · Startup Budget, Operating Budget, 25% Danish VAT & tax reserves'}
              </span>
            </div>

            {learningProgress.isBusinessUnlocked && (
              <button
                type="button"
                onClick={() => onCreateBudget('smb')}
                className={`no-print h-7 px-2.5 inline-flex items-center gap-1 rounded border ${businessTheme.border} bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium ${businessTheme.text} ${businessTheme.hoverBg} transition-colors whitespace-nowrap`}
              >
                <Plus className="w-3 h-3" />
                <span>{da ? 'Nyt Virksomhed-budget' : 'New Business budget'}</span>
              </button>
            )}
          </div>

          {/* When Business is still locked and no business budgets exist, render discreet unlock panel */}
          {!learningProgress.isBusinessUnlocked && allBusinessCount === 0 ? (
            <div className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#D5DDEC] dark:border-[#26355C] rounded-lg p-5">
              <BusinessUnlockPanel
                language={language}
                progress={learningProgress}
                compact
                onUnlockByBypass={() => onUnlockBusinessByBypass(true)}
              />
            </div>
          ) : (
            <>
              {/* Virksomhed KPI Strip — strictly business unlocked active budgets */}
              {effectiveArchiveTab === 'active' && businessSummary.count > 0 && (
                <div
                  className={`print-card bg-[#FFFFFF] dark:bg-[#111827] border ${businessTheme.border} rounded-lg overflow-hidden`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                        {da
                          ? 'Omsætning (ekskl. moms)'
                          : 'Revenue (excl. VAT)'}
                      </div>
                      <div className="mt-1 text-[21px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] tabular truncate">
                        {fmt(businessSummary.incomeDkk)}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular truncate">
                        {formatBudgetCount(businessSummary.count)}
                      </div>
                    </div>

                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                        {da
                          ? 'Driftsudgifter (ekskl. moms)'
                          : 'Operating Expenses (excl. VAT)'}
                      </div>
                      <div className="mt-1 text-[21px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] tabular truncate">
                        {fmt(businessSummary.outflowDkk)}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular truncate">
                        {da ? 'Slutsaldo (Dec):' : 'Year-end (Dec):'}{' '}
                        {fmt(businessSummary.yearEndBalanceDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                        {da
                          ? 'Netto cashflow (drift / md.)'
                          : 'Operating Net Cashflow / mo'}
                      </div>
                      <div
                        className={`mt-1 text-[21px] font-semibold tracking-[-0.025em] tabular truncate ${
                          businessSummary.netCashflowDkk >= 0
                            ? 'text-[#157A5B] dark:text-[#34D399]'
                            : 'text-[#B42840] dark:text-[#FB7185]'
                        }`}
                      >
                        {fmt(businessSummary.netCashflowDkk, { signed: true })}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular truncate">
                        {t(language, 'kpiEstTaxReserve')}:{' '}
                        {fmt(businessSummary.estimatedTaxProvisionDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                        {t(language, 'kpiVatPosition')}
                      </div>
                      <div className="mt-1 text-[21px] font-semibold tracking-[-0.025em] text-[#0F172A] dark:text-[#F1F5F9] tabular truncate">
                        {fmt(Math.abs(businessSummary.netVatBalanceDkk))}
                      </div>
                      <div
                        className={`mt-0.5 text-[11.5px] font-medium tabular truncate ${
                          getVatStatusText(businessSummary.netVatBalanceDkk).colorClass
                        }`}
                      >
                        {getVatStatusText(businessSummary.netVatBalanceDkk).label} ·{' '}
                        {businessSummary.vatBudgetCount}{' '}
                        {t(language, 'kpiActiveVatBudgets')}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Combined Business Startup Capital & Operating Runway Summary Card */}
              {effectiveArchiveTab === 'active' && businessStartupOverview && (
                <div
                  className={`print-card bg-[#FFFFFF] dark:bg-[#111827] border ${DOMAIN_THEME.smb.border} rounded-lg overflow-hidden`}
                >
                  <div
                    className={`px-5 py-3.5 border-b ${DOMAIN_THEME.smb.border} ${DOMAIN_THEME.smb.surfaceTint} flex flex-wrap items-center justify-between gap-3`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-[2px] shrink-0 ${DOMAIN_THEME.smb.swatch}`}
                        />
                        <h3 className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em]">
                          {da
                            ? 'Etableringsbudget & Driftslikviditet'
                            : 'Startup Capital & Operating Runway'}
                        </h3>
                      </div>
                      <p className="text-[12px] text-[#475569] dark:text-[#94A3B8] mt-0.5">
                        {da
                          ? 'Sammenkobler engangs-CAPEX ved etablering med løbende driftslikviditet for virksomhedsbudgetter'
                          : 'Links initial startup CAPEX with ongoing operating liquidity strictly for business budgets'}
                      </p>
                    </div>
                    <div className="no-print flex flex-wrap items-center gap-2">
                      {businessStartupModels.map((row) => {
                        const activeSub = row.budget.businessSubType ?? 'operating';
                        return (
                          <div
                            key={row.budget.id}
                            className="inline-flex items-center gap-1 p-1 bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-lg text-[11.5px]"
                          >
                            <span className="px-2 font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate max-w-[140px]">
                              {row.budget.workspaceName}
                            </span>
                            {(['operating', 'startup'] as const).map((sub) => {
                              const isActive = activeSub === sub;
                              return (
                                <button
                                  key={sub}
                                  type="button"
                                  aria-pressed={isActive}
                                  onClick={() => onOpenBudget(row.budget.id, sub)}
                                  className={`px-2.5 py-1 rounded-md whitespace-nowrap transition-all ${
                                    isActive
                                      ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] font-semibold shadow-sm ring-1 ring-[#0F172A]/15 dark:ring-[#F1F5F9]/20'
                                      : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-[#475569] dark:text-[#94A3B8] font-medium hover:bg-[#E2E8F0]/70 dark:hover:bg-[#334155]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                                  }`}
                                >
                                  {getBusinessSubTypeLabel(sub, language)}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Kapitalbehov ved etablering' : 'Startup Capital Requirement'}
                      </div>
                      <div className="mt-1 text-[19px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {fmt(businessStartupOverview.totalStartupRequiredDkk)}
                      </div>
                      <div className="mt-1 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
                        {da ? 'CAPEX netto:' : 'Net CAPEX:'}{' '}
                        {fmt(businessStartupOverview.totalStartupNetCapexDkk)} ·{' '}
                        {da ? 'Købsmoms:' : 'VAT:'}{' '}
                        {fmt(businessStartupOverview.totalStartupVatDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Restkapital efter etablering' : 'Post-Startup Operating Capital'}
                      </div>
                      <div
                        className={`mt-1 text-[19px] font-semibold tracking-tight tabular ${
                          businessStartupOverview.totalRemainingCapitalDkk < 0
                            ? 'text-[#B42840] dark:text-[#FB7185]'
                            : 'text-[#157A5B] dark:text-[#34D399]'
                        }`}
                      >
                        {fmt(businessStartupOverview.totalRemainingCapitalDkk, { signed: true })}
                      </div>
                      <div className="mt-1 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
                        {da ? 'Startkapital + lån:' : 'Capital + debt:'}{' '}
                        {fmt(businessStartupOverview.totalAvailableCapitalDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Driftslikviditet (Runway)' : 'Operating Liquidity (Runway)'}
                      </div>
                      <div className="mt-1 text-[19px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {businessStartupOverview.operatingRunwayMonths !== null
                          ? `${businessStartupOverview.operatingRunwayMonths.toFixed(1)} ${
                              da ? 'mdr.' : 'mo'
                            }`
                          : da
                          ? 'Selvfinansierende'
                          : 'Cashflow positive'}
                      </div>
                      <div className="mt-1 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
                        {da ? 'Likvid beholdning:' : 'Liquid cash:'}{' '}
                        {fmt(businessStartupOverview.totalCashBalanceDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-4 min-w-0">
                      <div className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Laveste månedslikviditet (Drift)' : 'Lowest Intra-Month Trough'}
                      </div>
                      <div
                        className={`mt-1 text-[19px] font-semibold tracking-tight tabular ${
                          businessStartupOverview.lowestIntraMonthTroughDkk < 0
                            ? 'text-[#B42840] dark:text-[#FB7185]'
                            : 'text-[#157A5B] dark:text-[#34D399]'
                        }`}
                      >
                        {fmt(businessStartupOverview.lowestIntraMonthTroughDkk)}
                      </div>
                      <div className="mt-1 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                        {da
                          ? 'Inkl. 1. bankdag og Ultimo termin-belastning'
                          : 'Includes 1st banking day & month-end termin spikes'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Virksomhed Budgets Table */}
              <div className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
                {renderDomainTable(businessTableModels, 'business')}
              </div>

              {/* Danish VAT & Tax Breakdown — Strictly Virksomhed */}
              {effectiveArchiveTab === 'active' && businessSummary.vatBudgetCount > 0 && (
                <div className="print-card bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em]">
                        {da
                          ? 'Moms- og skatteoverblik · Virksomhed'
                          : 'Danish VAT & Tax Summary · Business'}
                      </h3>
                      <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        {da
                          ? '25% dansk moms, 0% momsfri og EU reverse charge · Privatbudgetter er holdt fuldstændig adskilt'
                          : '25% Danish VAT, 0% exempt, and EU reverse charge · Personal budgets are strictly excluded'}
                      </p>
                    </div>
                    <span className="text-[11.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8] tabular">
                      {formatBudgetCount(businessSummary.vatBudgetCount)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] dark:divide-[#1E293B]">
                    <div className="px-5 py-3.5 min-w-0">
                      <div className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {t(language, 'outputVatLabel')}
                      </div>
                      <div className="mt-1 text-[16px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {fmt(businessSummary.outputVatDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-3.5 min-w-0">
                      <div className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {t(language, 'inputVatLabel')}
                      </div>
                      <div className="mt-1 text-[16px] font-semibold text-[#157A5B] dark:text-[#34D399] tabular">
                        {fmt(-businessSummary.inputVatDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-3.5 min-w-0">
                      <div className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {t(language, 'reverseChargeLabel')}
                      </div>
                      <div className="mt-1 text-[16px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {fmt(businessSummary.reverseChargeTotalDkk)}
                      </div>
                    </div>

                    <div className="px-5 py-3.5 min-w-0">
                      <div className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {t(language, 'deductibleOpexLabel')}
                      </div>
                      <div className="mt-1 text-[16px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {fmt(businessSummary.deductibleExpensesDkk)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Discreet, low-friction opt-in when Virksomhed track is hidden */}
      {!showBusinessTrack && (
        <div className="no-print pt-3 border-t border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-center">
          <button
            type="button"
            onClick={onEnableBusinessMode}
            className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-4 hover:underline transition-colors"
          >
            {da
              ? 'Aktivér Virksomhedsspor (valgfrit)'
              : 'Enable Business track (optional)'}
          </button>
        </div>
      )}
    </div>
  );
};
