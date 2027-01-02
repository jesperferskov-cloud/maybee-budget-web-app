import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Link2,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AnnualBudgetLineItem,
  CurrencyCode,
  LanguageCode,
  MatrixGroupingMode,
  MatrixViewMode,
  PaymentTiming,
  RecurringSubscription,
  SavingsGoal,
  Transaction,
  WorkspaceDataset,
} from '../../types/budget';
import {
  AnnualDisplayBasis,
  buildEffectiveAnnualPlan,
  computeAnnualBudgetSummary,
  getDefaultAnnualBasis,
  getLineItemMonthlyValues,
  resolveItemPaymentTiming,
} from '../../utils/annualCalculations';
import { isVatAndTaxEnabled, round2 } from '../../utils/calculations';
import { detectFrequencyFromMonths } from '../../utils/csv';
import { convertFromDkk, convertToDkk, formatMoney } from '../../utils/format';
import {
  getMonthFullNames,
  getMonthShortNames,
  getPaymentTimingShortLabel,
  getTaxTagLabel,
  getVatRateShortLabel,
  t,
} from '../../utils/i18n';

interface AnnualMatrixWidgetProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  viewMode: MatrixViewMode;
  groupingMode: MatrixGroupingMode;
  onChangeViewMode: (mode: MatrixViewMode) => void;
  onChangeGroupingMode: (mode: MatrixGroupingMode) => void;
  onOpenAddModal: (type: 'income' | 'expense') => void;
  onOpenEditModal: (item: AnnualBudgetLineItem) => void;
  onOpenEditTransaction?: (tx: Transaction) => void;
  onDeleteItem: (itemId: string) => void;
  onUpdateItemMonthCell: (
    itemId: string,
    monthIndex: number,
    newEnteredDkk: number
  ) => void;
  onUpdateTransferMonth: (monthIndex: number, newTransferDkk: number) => void;
  onApplyFixedTransfer?: (monthlyTransferDkk: number) => void;
  onUpdateOpeningBalance: (newOpeningDkk: number) => void;
  onToggleSubscriptionActive?: (subscriptionId: string) => void;
  onOpenStartupBudget?: () => void;
}

const SAVINGS_KEYWORDS = [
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
];

function isSavingsLineItem(
  title: string,
  category: string,
  savingsCategoryNames: Set<string>,
  explicitIsSavings?: boolean
): boolean {
  if (typeof explicitIsSavings === 'boolean') return explicitIsSavings;
  const normCat = category.trim().toLowerCase();
  if (normCat && savingsCategoryNames.has(normCat)) return true;
  const combined = `${normCat} ${title.trim().toLowerCase()}`;
  return SAVINGS_KEYWORDS.some((kw) => combined.includes(kw));
}

function getLineItemFrequencyLabel(
  monthlyAmountsDkk: number[],
  language: LanguageCode
): string {
  const da = language === 'da';
  const activeMonths = monthlyAmountsDkk
    .map((v, idx) => (v > 0 ? idx : -1))
    .filter((idx) => idx >= 0);
  if (activeMonths.length === 0) return da ? 'Ingen forfald' : 'No dues';
  const detected = detectFrequencyFromMonths(activeMonths);
  if (detected === 'monthly') return da ? 'Hver måned' : 'Monthly';
  if (detected === 'quarterly') return da ? 'Kvartalsvis' : 'Quarterly';
  if (detected === 'semi_annual') return da ? 'Halvårligt' : 'Semi-annually';
  if (detected === 'annual') return da ? 'Årligt' : 'Annually';
  return da ? `${activeMonths.length} mdr./år` : `${activeMonths.length} mo/yr`;
}

type UnifiedExpenseEntry =
  | {
      kind: 'annual';
      id: string;
      title: string;
      category: string;
      values: number[];
      annualTotal: number;
      paymentTiming: PaymentTiming;
      frequencyLabel: string;
      item: AnnualBudgetLineItem;
    }
  | {
      kind: 'subscription';
      id: string;
      title: string;
      category: string;
      values: number[];
      annualTotal: number;
      paymentTiming: PaymentTiming;
      frequencyLabel: string;
      item: AnnualBudgetLineItem;
      subscription: RecurringSubscription;
    }
  | {
      kind: 'savings_goal';
      id: string;
      title: string;
      category: string;
      values: number[];
      annualTotal: number;
      paymentTiming: PaymentTiming;
      frequencyLabel: string;
      item: AnnualBudgetLineItem;
      goal: SavingsGoal;
    }
  | {
      kind: 'ledger';
      id: string;
      title: string;
      category: string;
      values: number[];
      annualTotal: number;
      paymentTiming: PaymentTiming;
      frequencyLabel: string;
      item: AnnualBudgetLineItem;
      transaction: Transaction;
    }
  | {
      kind: 'establishment_loan';
      id: string;
      title: string;
      category: string;
      values: number[];
      annualTotal: number;
      paymentTiming: PaymentTiming;
      frequencyLabel: string;
      item: AnnualBudgetLineItem;
    };

interface ExpenseCategoryGroup {
  key: string;
  categoryName: string;
  entries: UnifiedExpenseEntry[];
  monthlyTotalsDkk: number[];
  annualTotalDkk: number;
  avgMonthlyDkk: number;
  frequencyLabels: string[];
  timingLabels: string[];
}

function formatGridCellNumber(
  amountDkk: number,
  currency: CurrencyCode,
  eurRate: number,
  options?: { signed?: boolean; showZeroAsDash?: boolean }
): string {
  const converted = convertFromDkk(amountDkk, currency, eurRate);
  if (options?.showZeroAsDash && Math.abs(converted) < 0.01) {
    return '—';
  }
  const rounded = Math.round(converted);
  const absVal = Math.abs(rounded);
  const sign = rounded < 0 ? '−' : options?.signed && rounded > 0 ? '+' : '';
  const locale = currency === 'DKK' ? 'da-DK' : 'en-US';
  return `${sign}${absVal.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

interface GridEditableCellProps {
  amountDkk: number;
  currency: CurrencyCode;
  eurRate: number;
  allowNegative?: boolean;
  showZeroAsDash?: boolean;
  className?: string;
  title?: string;
  onCommitDkk: (newDkk: number) => void;
}

const GridEditableCell: React.FC<GridEditableCellProps> = ({
  amountDkk,
  currency,
  eurRate,
  allowNegative = false,
  showZeroAsDash = true,
  className = 'text-[#0F172A] dark:text-[#F1F5F9]',
  title,
  onCommitDkk,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const startEditing = () => {
    const val = Math.round(convertFromDkk(amountDkk, currency, eurRate));
    setDraft(val === 0 ? '' : String(val));
    setEditing(true);
  };

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed === '') {
      onCommitDkk(0);
      setEditing(false);
      return;
    }
    const parsed = parseFloat(trimmed.replace(',', '.'));
    if (!Number.isNaN(parsed) && (allowNegative || parsed >= 0)) {
      onCommitDkk(round2(convertToDkk(parsed, currency, eurRate)));
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        type="number"
        step="any"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setEditing(false);
          }
        }}
        autoFocus
        aria-label={title}
        className="w-[74px] h-6 px-1.5 text-right text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#4338CA] dark:border-[#93A8E8] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular focus:outline-none"
      />
    );
  }

  const isZero = Math.abs(amountDkk) < 0.01;
  const fullFormatted = formatMoney(amountDkk, currency, { eurRate });

  return (
    <button
      type="button"
      onClick={startEditing}
      title={title ? `${title} · ${fullFormatted}` : fullFormatted}
      className={`w-full text-right px-1.5 py-1 rounded tabular text-[12px] whitespace-nowrap hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#4338CA] dark:hover:text-[#B5C6F5] transition-colors cursor-text ${
        isZero && showZeroAsDash ? 'text-[#CBD5E1] dark:text-[#334155]' : className
      }`}
    >
      {formatGridCellNumber(amountDkk, currency, eurRate, { showZeroAsDash })}
    </button>
  );
};

export const AnnualMatrixWidget: React.FC<AnnualMatrixWidgetProps> = ({
  workspace,
  language,
  currency,
  eurRate,
  viewMode,
  groupingMode,
  onChangeViewMode,
  onChangeGroupingMode,
  onOpenAddModal,
  onOpenEditModal,
  onOpenEditTransaction,
  onDeleteItem,
  onUpdateItemMonthCell,
  onUpdateTransferMonth,
  onApplyFixedTransfer,
  onUpdateOpeningBalance,
  onToggleSubscriptionActive,
  onOpenStartupBudget,
}) => {
  const da = language === 'da';
  const showVatTax = isVatAndTaxEnabled(workspace);
  const [basis, setBasis] = useState<AnnualDisplayBasis>(() =>
    getDefaultAnnualBasis(workspace)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    setBasis(getDefaultAnnualBasis(workspace));
  }, [workspace.id, workspace.mode, workspace.showVatAndTaxInPersonal]);

  useEffect(() => {
    setExpandedCategories({});
  }, [workspace.id]);

  const effectiveBasis: AnnualDisplayBasis = showVatTax ? basis : 'gross';
  const monthShorts = getMonthShortNames(language);
  const monthFulls = getMonthFullNames(language);

  const effectivePlanResult = useMemo(
    () => buildEffectiveAnnualPlan(workspace),
    [workspace]
  );

  const summary = useMemo(
    () =>
      computeAnnualBudgetSummary(
        effectivePlanResult.effectivePlan,
        effectiveBasis
      ),
    [effectivePlanResult.effectivePlan, effectiveBasis]
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredIncomeItems = useMemo(() => {
    if (typeFilter === 'expense') return [];
    return workspace.annualPlan.items.filter((item) => {
      if (item.type !== 'income') return false;
      if (!normalizedSearch) return true;
      return (
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch) ||
        item.notes.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [workspace.annualPlan.items, typeFilter, normalizedSearch]);

  const filteredSyncedIncomeTxs = useMemo(() => {
    if (typeFilter === 'expense') return [];
    return effectivePlanResult.ledgerIncomeItems.filter(({ lineItem: item, transaction }) => {
      if (!normalizedSearch) return true;
      return (
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch) ||
        transaction.date.toLowerCase().includes(normalizedSearch) ||
        (transaction.counterparty?.toLowerCase().includes(normalizedSearch) ?? false)
      );
    });
  }, [effectivePlanResult.ledgerIncomeItems, typeFilter, normalizedSearch]);

  const filteredExpenseItems = useMemo(() => {
    if (typeFilter === 'income') return [];
    return workspace.annualPlan.items.filter((item) => {
      if (item.type !== 'expense') return false;
      if (!normalizedSearch) return true;
      return (
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch) ||
        item.notes.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [workspace.annualPlan.items, typeFilter, normalizedSearch]);

  const filteredSyncedSubscriptions = useMemo(() => {
    if (typeFilter === 'income') return [];
    return effectivePlanResult.activeSubscriptionItems.filter(({ lineItem: item, subscription }) => {
      if (!normalizedSearch) return true;
      return (
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch) ||
        subscription.category.toLowerCase().includes(normalizedSearch) ||
        'abonnement'.includes(normalizedSearch) ||
        'subscription'.includes(normalizedSearch)
      );
    });
  }, [effectivePlanResult.activeSubscriptionItems, typeFilter, normalizedSearch]);

  const filteredSyncedSavingsGoals = useMemo(() => {
    if (typeFilter === 'income') return [];
    return effectivePlanResult.activeSavingsGoalItems.filter(({ lineItem: item, goal }) => {
      if (!normalizedSearch) return true;
      return (
        item.title.toLowerCase().includes(normalizedSearch) ||
        goal.accountType.toLowerCase().includes(normalizedSearch) ||
        'opsparing'.includes(normalizedSearch) ||
        'savings'.includes(normalizedSearch)
      );
    });
  }, [effectivePlanResult.activeSavingsGoalItems, typeFilter, normalizedSearch]);

  const filteredSyncedExpenseTxs = useMemo(() => {
    if (typeFilter === 'income') return [];
    return effectivePlanResult.ledgerExpenseItems.filter(({ lineItem: item, transaction }) => {
      if (!normalizedSearch) return true;
      return (
        item.title.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch) ||
        transaction.date.toLowerCase().includes(normalizedSearch) ||
        (transaction.counterparty?.toLowerCase().includes(normalizedSearch) ?? false)
      );
    });
  }, [effectivePlanResult.ledgerExpenseItems, typeFilter, normalizedSearch]);

  const filteredEstablishmentLoanItems = useMemo(() => {
    if (typeFilter === 'income') return [];
    const loanItems = effectivePlanResult.establishmentLoanItems;
    if (loanItems.length === 0) return [];
    if (!normalizedSearch) return loanItems;
    return loanItems.filter(
      (loanItem) =>
        loanItem.title.toLowerCase().includes(normalizedSearch) ||
        loanItem.category.toLowerCase().includes(normalizedSearch) ||
        loanItem.notes.toLowerCase().includes(normalizedSearch) ||
        'etableringsbudget'.includes(normalizedSearch) ||
        'erhvervslån'.includes(normalizedSearch) ||
        'afdrag'.includes(normalizedSearch) ||
        'renter'.includes(normalizedSearch) ||
        'annuitet'.includes(normalizedSearch) ||
        'serielån'.includes(normalizedSearch) ||
        'loan'.includes(normalizedSearch)
    );
  }, [effectivePlanResult.establishmentLoanItems, typeFilter, normalizedSearch]);

  const savingsCategoryNames = useMemo(() => {
    const names = new Set<string>();
    for (const b of workspace.budgets) {
      if (b.group === 'savings' && b.name.trim()) {
        names.add(b.name.trim().toLowerCase());
      }
    }
    return names;
  }, [workspace.budgets]);

  const {
    operatingExpenseEntries,
    savingsEntries,
    expenseCategoryGroups,
    savingsCategoryGroups,
    operatingTotalsByMonth,
    operatingAnnualTotalDkk,
    savingsTotalsByMonth,
    savingsAnnualTotalDkk,
  } = useMemo(() => {
    const fallbackCategory = da ? 'Drift' : 'Operations';
    const allUnified: UnifiedExpenseEntry[] = [];

    for (const item of filteredExpenseItems) {
      const { values, annualTotal } = getLineItemMonthlyValues(item, effectiveBasis);
      allUnified.push({
        kind: 'annual',
        id: item.id,
        title: item.title,
        category: item.category.trim() || fallbackCategory,
        values,
        annualTotal,
        paymentTiming: resolveItemPaymentTiming(item),
        frequencyLabel: getLineItemFrequencyLabel(item.monthlyAmountsDkk, language),
        item,
      });
    }

    for (const { lineItem: item, subscription } of filteredSyncedSubscriptions) {
      const { values, annualTotal } = getLineItemMonthlyValues(item, effectiveBasis);
      allUnified.push({
        kind: 'subscription',
        id: item.id,
        title: item.title,
        category:
          subscription.category.trim() ||
          item.category.trim() ||
          (da ? 'Abonnementer & Medier' : 'Subscriptions & Media'),
        values,
        annualTotal,
        paymentTiming: resolveItemPaymentTiming(item),
        frequencyLabel:
          subscription.billingCycle === 'Annual'
            ? da
              ? 'Årlig aftale'
              : 'Annual plan'
            : da
            ? 'Hver måned'
            : 'Monthly',
        item,
        subscription,
      });
    }

    for (const { lineItem: item, goal } of filteredSyncedSavingsGoals) {
      const { values, annualTotal } = getLineItemMonthlyValues(item, effectiveBasis);
      allUnified.push({
        kind: 'savings_goal',
        id: item.id,
        title: item.title,
        category: da ? 'Opsparing' : 'Savings',
        values,
        annualTotal,
        paymentTiming: resolveItemPaymentTiming(item),
        frequencyLabel: da ? 'Hver måned' : 'Monthly',
        item,
        goal,
      });
    }

    for (const { lineItem: item, transaction } of filteredSyncedExpenseTxs) {
      const { values, annualTotal } = getLineItemMonthlyValues(item, effectiveBasis);
      allUnified.push({
        kind: 'ledger',
        id: item.id,
        title: item.title,
        category: item.category.trim() || fallbackCategory,
        values,
        annualTotal,
        paymentTiming: resolveItemPaymentTiming(item),
        frequencyLabel: da ? 'Enkeltpostering' : 'Single entry',
        item,
        transaction,
      });
    }

    for (const item of filteredEstablishmentLoanItems) {
      const { values, annualTotal } = getLineItemMonthlyValues(item, effectiveBasis);
      allUnified.push({
        kind: 'establishment_loan',
        id: item.id,
        title: item.title,
        category:
          item.category.trim() ||
          (da ? 'Finansiering & Lån' : 'Financing & Loans'),
        values,
        annualTotal,
        paymentTiming: resolveItemPaymentTiming(item),
        frequencyLabel: getLineItemFrequencyLabel(item.monthlyAmountsDkk, language),
        item,
      });
    }

    const operatingList: UnifiedExpenseEntry[] = [];
    const savingsList: UnifiedExpenseEntry[] = [];

    for (const entry of allUnified) {
      const explicitSavings =
        entry.kind === 'annual'
          ? entry.item.isSavings
          : entry.kind === 'savings_goal'
          ? true
          : entry.kind === 'establishment_loan'
          ? false
          : undefined;
      if (
        isSavingsLineItem(
          entry.title,
          entry.category,
          savingsCategoryNames,
          explicitSavings
        )
      ) {
        savingsList.push(entry);
      } else {
        operatingList.push(entry);
      }
    }

    const buildGroups = (
      entries: UnifiedExpenseEntry[],
      prefix: string
    ): ExpenseCategoryGroup[] => {
      const byCat = new Map<string, ExpenseCategoryGroup>();
      for (const entry of entries) {
        const key = `${prefix}:${entry.category.toLowerCase()}`;
        let group = byCat.get(key);
        if (!group) {
          group = {
            key,
            categoryName: entry.category,
            entries: [],
            monthlyTotalsDkk: new Array<number>(12).fill(0),
            annualTotalDkk: 0,
            avgMonthlyDkk: 0,
            frequencyLabels: [],
            timingLabels: [],
          };
          byCat.set(key, group);
        }
        group.entries.push(entry);
        for (let m = 0; m < 12; m++) {
          group.monthlyTotalsDkk[m] = round2(
            group.monthlyTotalsDkk[m] + (entry.values[m] ?? 0)
          );
        }
        group.annualTotalDkk = round2(group.annualTotalDkk + entry.annualTotal);
        if (!group.frequencyLabels.includes(entry.frequencyLabel)) {
          group.frequencyLabels.push(entry.frequencyLabel);
        }
        const timingLabel = getPaymentTimingShortLabel(entry.paymentTiming, language);
        if (!group.timingLabels.includes(timingLabel)) {
          group.timingLabels.push(timingLabel);
        }
      }

      const list = Array.from(byCat.values()).map((g) => ({
        ...g,
        avgMonthlyDkk: round2(g.annualTotalDkk / 12),
      }));
      list.sort((a, b) => b.annualTotalDkk - a.annualTotalDkk);
      return list;
    };

    const opMonths = new Array<number>(12).fill(0);
    let opAnnual = 0;
    for (const entry of operatingList) {
      for (let m = 0; m < 12; m++) {
        opMonths[m] = round2(opMonths[m] + (entry.values[m] ?? 0));
      }
      opAnnual = round2(opAnnual + entry.annualTotal);
    }

    const savMonths = new Array<number>(12).fill(0);
    let savAnnual = 0;
    for (const entry of savingsList) {
      for (let m = 0; m < 12; m++) {
        savMonths[m] = round2(savMonths[m] + (entry.values[m] ?? 0));
      }
      savAnnual = round2(savAnnual + entry.annualTotal);
    }

    return {
      operatingExpenseEntries: operatingList,
      savingsEntries: savingsList,
      expenseCategoryGroups: buildGroups(operatingList, 'exp'),
      savingsCategoryGroups: buildGroups(savingsList, 'sav'),
      operatingTotalsByMonth: opMonths,
      operatingAnnualTotalDkk: opAnnual,
      savingsTotalsByMonth: savMonths,
      savingsAnnualTotalDkk: savAnnual,
    };
  }, [
    filteredExpenseItems,
    filteredSyncedSubscriptions,
    filteredSyncedSavingsGoals,
    filteredSyncedExpenseTxs,
    filteredEstablishmentLoanItems,
    effectiveBasis,
    savingsCategoryNames,
    language,
    da,
  ]);

  const allCollapsibleGroupKeys = useMemo(() => {
    const keys = expenseCategoryGroups.map((g) => g.key);
    for (const sg of savingsCategoryGroups) {
      if (sg.entries.length >= 2) keys.push(sg.key);
    }
    return keys;
  }, [expenseCategoryGroups, savingsCategoryGroups]);

  const areAllCategoriesExpanded = useMemo(
    () =>
      allCollapsibleGroupKeys.length > 0 &&
      allCollapsibleGroupKeys.every((k) => Boolean(expandedCategories[k])),
    [allCollapsibleGroupKeys, expandedCategories]
  );

  const toggleCategoryExpanded = (groupKey: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const handleToggleExpandAll = () => {
    if (areAllCategoriesExpanded) {
      setExpandedCategories({});
    } else {
      const next: Record<string, boolean> = {};
      for (const key of allCollapsibleGroupKeys) {
        next[key] = true;
      }
      setExpandedCategories(next);
    }
  };

  const convertDisplayedEditToEntered = (
    item: AnnualBudgetLineItem,
    editedDisplayDkk: number
  ): number => {
    if (item.vatRateCode !== '25') return round2(editedDisplayDkk);
    if (effectiveBasis === 'net' && item.amountInputMode === 'gross') {
      return round2(editedDisplayDkk * 1.25);
    }
    if (effectiveBasis === 'gross' && item.amountInputMode === 'net') {
      return round2(editedDisplayDkk / 1.25);
    }
    return round2(editedDisplayDkk);
  };

  const currencyHeaderHint =
    currency === 'DKK'
      ? showVatTax
        ? `DKK · ${effectiveBasis === 'net' ? t(language, 'basisNet') : t(language, 'basisGross')}`
        : 'DKK'
      : showVatTax
      ? `EUR · ${effectiveBasis === 'net' ? t(language, 'basisNet') : t(language, 'basisGross')}`
      : 'EUR';

  const incomeItemCount = useMemo(
    () =>
      workspace.annualPlan.items.filter((i) => i.type === 'income').length +
      effectivePlanResult.ledgerIncomeItems.length,
    [workspace.annualPlan.items, effectivePlanResult.ledgerIncomeItems.length]
  );
  const expenseItemCount = useMemo(
    () =>
      workspace.annualPlan.items.filter((i) => i.type === 'expense').length +
      effectivePlanResult.activeSubscriptionItems.length +
      effectivePlanResult.activeSavingsGoalItems.length +
      effectivePlanResult.ledgerExpenseItems.length +
      effectivePlanResult.establishmentLoanItems.length,
    [
      workspace.annualPlan.items,
      effectivePlanResult.activeSubscriptionItems.length,
      effectivePlanResult.activeSavingsGoalItems.length,
      effectivePlanResult.ledgerExpenseItems.length,
      effectivePlanResult.establishmentLoanItems.length,
    ]
  );
  const syncedSubCount = effectivePlanResult.activeSubscriptionItems.length;
  const syncedLedgerCount =
    effectivePlanResult.ledgerIncomeItems.length +
    effectivePlanResult.ledgerExpenseItems.length;
  const hasEstablishmentSync =
    workspace.domain === 'business' &&
    (effectivePlanResult.establishmentLoanItems.length > 0 ||
      effectivePlanResult.linkedEstablishmentReserveDkk > 0 ||
      effectivePlanResult.linkedCreditLineDkk > 0);

  const totalNetWithoutTransfersDkk = round2(
    summary.totalIncomeDkk - summary.totalBudgetExpenseDkk
  );
  const useBudgetAccountRows = summary.hasActiveBudgetTransfer;
  const negativeEndMonths = useMemo(
    () =>
      summary.months
        .filter((m) =>
          useBudgetAccountRows ? m.budgetAccountEndDkk < 0 : m.saldoIAltDkk < 0
        )
        .map((m) => monthShorts[m.monthIndex]),
    [summary.months, monthShorts, useBudgetAccountRows]
  );

  const peakMonthsShortText = useMemo(
    () =>
      summary.peakExpenseMonthIndices
        .slice(0, 4)
        .map((idx) => monthShorts[idx])
        .join(', '),
    [summary.peakExpenseMonthIndices, monthShorts]
  );
  const formattedFixedTransferShort = formatMoney(
    summary.fixedBudgetTransferDkk,
    currency,
    { eurRate, decimals: 0 }
  );
  const canApplyFixedTransfer =
    Boolean(onApplyFixedTransfer) &&
    summary.fixedBudgetTransferDkk > 0 &&
    !summary.fixedBudgetTransferApplied;

  const transferFlowStrip =
    summary.totalBudgetExpenseDkk > 0 || summary.totalIncomeDkk > 0 ? (
      <div className="px-5 py-3 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0">
          {/* Lønkonto (Indtægt / md.) */}
          <div className="min-w-0">
            <div className="text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {da ? 'Lønkonto (Indtægt / md.)' : 'Salary acct (Income / mo)'}
            </div>
            <div className="text-[14px] font-semibold tabular text-[#0F172A] dark:text-[#F1F5F9] leading-tight mt-0.5">
              {summary.totalIncomeDkk > 0
                ? formatMoney(summary.avgMonthlyIncomeDkk, currency, { eurRate })
                : '—'}
            </div>
          </div>

          <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] shrink-0 hidden sm:block" />

          {/* Fast månedlig overførsel til budgetkonto */}
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold text-[#4338CA] dark:text-[#93A8E8]">
              {da
                ? 'Fast månedlig overførsel til budgetkonto'
                : 'Fixed monthly transfer to budget account'}
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5 mt-0.5">
              <span className="text-[14px] font-semibold tabular text-[#0F172A] dark:text-[#F1F5F9] leading-tight">
                {formatMoney(summary.fixedBudgetTransferDkk, currency, { eurRate })}
                <span className="text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                  /{da ? 'md.' : 'mo'}
                </span>
              </span>
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                ·{' '}
                {summary.hasActiveBudgetTransfer ? (
                  summary.budgetAccountIsCovered ? (
                    <span className="text-[#059669] dark:text-[#34D399] font-medium">
                      {da ? 'Budgetkonto dækket (≥ 0 kr.)' : 'Budget acct covered (≥ 0)'}
                    </span>
                  ) : (
                    <span className="text-[#BE123C] dark:text-[#FB7185] font-medium">
                      {da
                        ? `Minus i ${monthShorts[summary.budgetAccountLowestMonthIndex]}`
                        : `Deficit in ${monthShorts[summary.budgetAccountLowestMonthIndex]}`}
                    </span>
                  )
                ) : peakMonthsShortText ? (
                  <span>
                    {da
                      ? `Inkl. startsaldo & spids (${peakMonthsShortText})`
                      : `Incl. start & peaks (${peakMonthsShortText})`}
                  </span>
                ) : (
                  <span>
                    {da ? 'Dækker alle 12 mdr.' : 'Covers all 12 mo'}
                  </span>
                )}
              </span>
            </div>
          </div>

          <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] shrink-0 hidden sm:block" />

          {/* Tilbage på lønkonto (Disponibel konto) */}
          <div className="min-w-0">
            <div className="text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {da
                ? 'Tilbage på lønkonto (Disponibel konto)'
                : 'Remaining on salary account (Disposable)'}
            </div>
            <div
              className={`text-[14px] font-semibold tabular leading-tight mt-0.5 ${
                summary.totalIncomeDkk <= 0
                  ? 'text-[#94A3B8] dark:text-[#64748B]'
                  : summary.disposableSalaryMonthlyAvgDkk < 0
                  ? 'text-[#BE123C] dark:text-[#FB7185]'
                  : 'text-[#059669] dark:text-[#34D399]'
              }`}
            >
              {summary.totalIncomeDkk > 0 ? (
                <>
                  {formatMoney(summary.disposableSalaryMonthlyAvgDkk, currency, {
                    eurRate,
                  })}
                  <span className="text-[11px] font-normal opacity-80">
                    /{da ? 'md.' : 'mo'}
                  </span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
        </div>

        {onApplyFixedTransfer && summary.totalBudgetExpenseDkk > 0 && (
          <div className="no-print shrink-0">
            <button
              type="button"
              disabled={!canApplyFixedTransfer}
              onClick={() => onApplyFixedTransfer(summary.fixedBudgetTransferDkk)}
              className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                canApplyFixedTransfer
                  ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0]'
                  : 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#059669] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#14533E] cursor-default'
              }`}
            >
              {!canApplyFixedTransfer && <Check className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {canApplyFixedTransfer
                  ? da
                    ? `Anvend fast overførsel (${formattedFixedTransferShort}/md.)`
                    : `Apply fixed transfer (${formattedFixedTransferShort}/mo)`
                  : da
                  ? `Fast overførsel anvendt (${formattedFixedTransferShort}/md.)`
                  : `Fixed transfer applied (${formattedFixedTransferShort}/mo)`}
              </span>
            </button>
          </div>
        )}
      </div>
    ) : null;

  if (viewMode === 'simplified') {
    const hasAnyItems = incomeItemCount + expenseItemCount > 0;
    return (
      <div>
        {transferFlowStrip}
        {/* Calm Simplified Toolbar */}
        <div className="no-print px-5 py-3 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#526273] dark:text-[#94A3B8] min-w-0">
            <span className="tabular font-medium text-[#111C28] dark:text-[#F1F5F9]">
              {incomeItemCount}{' '}
              {da
                ? incomeItemCount === 1
                  ? 'indtægt'
                  : 'indtægter'
                : incomeItemCount === 1
                ? 'income'
                : 'incomes'}
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
              ·
            </span>
            <span className="tabular font-medium text-[#111C28] dark:text-[#F1F5F9]">
              {expenseItemCount}{' '}
              {da
                ? expenseItemCount === 1
                  ? 'udgift'
                  : 'udgifter'
                : expenseItemCount === 1
                ? 'expense'
                : 'expenses'}
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
              ·
            </span>
            <span className="tabular">
              {da ? 'Startsaldo (Primo)' : 'Starting balance'}{' '}
              <strong
                className={`font-medium ${
                  summary.openingBalanceDkk < 0
                    ? 'text-[#B42840] dark:text-[#FB7185]'
                    : summary.openingBalanceDkk > 0
                    ? 'text-[#157A5B] dark:text-[#34D399]'
                    : 'text-[#111C28] dark:text-[#F1F5F9]'
                }`}
              >
                {formatMoney(summary.openingBalanceDkk, currency, { eurRate })}
              </strong>
            </span>
            {syncedSubCount > 0 && (
              <>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                  ·
                </span>
                <span className="tabular text-[#64748B] dark:text-[#94A3B8]">
                  {da
                    ? `inkl. ${syncedSubCount} ${
                        syncedSubCount === 1 ? 'aktivt abonnement' : 'aktive abonnementer'
                      }`
                    : `incl. ${syncedSubCount} active ${
                        syncedSubCount === 1 ? 'subscription' : 'subscriptions'
                      }`}
                </span>
              </>
            )}
            {syncedLedgerCount > 0 && (
              <>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                  ·
                </span>
                <span className="tabular text-[#64748B] dark:text-[#94A3B8]">
                  {da
                    ? `${syncedLedgerCount} ${
                        syncedLedgerCount === 1 ? 'postering' : 'posteringer'
                      }`
                    : `${syncedLedgerCount} ledger ${
                        syncedLedgerCount === 1 ? 'entry' : 'entries'
                      }`}
                </span>
              </>
            )}
            {hasEstablishmentSync && (
              <>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                  ·
                </span>
                {onOpenStartupBudget ? (
                  <button
                    type="button"
                    onClick={onOpenStartupBudget}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#334155]/60 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3 h-3 text-[#157A5B] dark:text-[#34D399] shrink-0" />
                    <span>
                      {da
                        ? 'Synkroniseret med Etableringsbudget'
                        : 'Synced with Startup Budget'}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#157A5B] dark:text-[#34D399]">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>
                      {da
                        ? 'Synkroniseret med Etableringsbudget'
                        : 'Synced with Startup Budget'}
                    </span>
                  </span>
                )}
              </>
            )}
            {showVatTax && (
              <div className="ml-1 inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[11px]">
                {(
                  [
                    { id: 'net', label: t(language, 'basisNet') },
                    { id: 'gross', label: t(language, 'basisGross') },
                  ] as const
                ).map((opt) => {
                  const active = basis === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBasis(opt.id)}
                      className={`px-2 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAddModal('income')}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-emerald-200 dark:border-[#14533E] bg-emerald-50 dark:bg-[#052E23]/70 text-[12px] font-medium text-emerald-800 dark:text-[#34D399] hover:bg-emerald-100 dark:hover:bg-[#0B3D2E] hover:border-emerald-300 dark:hover:border-[#1F6E54] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-700" />
              <span>{t(language, 'addIncomeBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAddModal('expense')}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-[#6B1D30] bg-rose-50 dark:bg-[#3B111C]/70 text-[12px] font-medium text-rose-800 dark:text-[#FB7185] hover:bg-rose-100 dark:hover:bg-[#4C1423] hover:border-rose-300 dark:hover:border-[#88243D] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-rose-700" />
              <span>{t(language, 'addExpenseBtn')}</span>
            </button>
          </div>
        </div>

        {/* 4 Essential Rows 12-Month Table */}
        <div className="overflow-x-auto">
          <table className="print-matrix-table w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.04em]">
                <th className="sticky left-0 z-20 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2.5 min-w-[235px] max-w-[270px] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                  {da ? 'Overblik pr. måned' : 'Monthly overview'}
                </th>
                {monthShorts.map((mName) => (
                  <th
                    key={mName}
                    className="px-2 py-2.5 text-right min-w-[76px] tabular font-semibold"
                  >
                    {mName}
                  </th>
                ))}
                <th className="sticky right-0 z-20 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-2.5 text-right min-w-[126px] border-l border-[#E2E8F0] dark:border-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9]">
                  {t(language, 'fullYearCol')}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B] text-[12.5px]">
              {/* Row 1: Indtægter i alt */}
              <tr className="bg-[#FFFFFF] dark:bg-[#111827] hover:bg-[#F8FAFC]/70 dark:hover:bg-[#1E293B]/60 transition-colors">
                <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-3 border-r border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {t(language, 'rowIncomeSubtotal')}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Alle indtægter samlet' : 'All income combined'}
                  </div>
                </td>
                {summary.months.map((mRow) => (
                  <td
                    key={mRow.monthIndex}
                    title={`${monthFulls[mRow.monthIndex]} · ${t(
                      language,
                      'rowIncomeSubtotal'
                    )}: ${formatMoney(mRow.incomeDkk, currency, { eurRate })}`}
                    className={`px-2 py-3 text-right tabular whitespace-nowrap font-medium ${
                      Math.abs(mRow.incomeDkk) < 0.01 ? 'text-[#94A3B8] dark:text-[#64748B]' : 'text-[#157A5B] dark:text-[#34D399]'
                    }`}
                  >
                    {formatGridCellNumber(mRow.incomeDkk, currency, eurRate, {
                      showZeroAsDash: true,
                    })}
                  </td>
                ))}
                <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-3 text-right font-semibold tabular text-[#157A5B] dark:text-[#34D399] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                  {formatMoney(summary.totalIncomeDkk, currency, { eurRate })}
                </td>
              </tr>

              {/* Row 2: Budgetudgifter i alt */}
              <tr className="bg-[#FFFFFF] dark:bg-[#111827] hover:bg-[#F8FAFC]/70 dark:hover:bg-[#1E293B]/60 transition-colors">
                <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-3 border-r border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {t(language, 'rowBudgetudgifterIAlt')}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {syncedSubCount > 0 || syncedLedgerCount > 0
                      ? da
                        ? 'Faste udgifter, aktive abonnementer & posteringer'
                        : 'Fixed expenses, active subscriptions & ledger entries'
                      : da
                      ? 'Faste og planlagte udgifter'
                      : 'Fixed and planned expenses'}
                  </div>
                </td>
                {summary.months.map((mRow) => (
                  <td
                    key={mRow.monthIndex}
                    title={`${monthFulls[mRow.monthIndex]} · ${t(
                      language,
                      'rowBudgetudgifterIAlt'
                    )}: ${formatMoney(mRow.budgetExpenseDkk, currency, { eurRate })}`}
                    className={`px-2 py-3 text-right tabular whitespace-nowrap font-medium ${
                      Math.abs(mRow.budgetExpenseDkk) < 0.01
                        ? 'text-[#94A3B8] dark:text-[#64748B]'
                        : 'text-[#B42840] dark:text-[#FB7185]'
                    }`}
                  >
                    {formatGridCellNumber(mRow.budgetExpenseDkk, currency, eurRate, {
                      showZeroAsDash: true,
                    })}
                  </td>
                ))}
                <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-3 text-right font-semibold tabular text-[#B42840] dark:text-[#FB7185] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                  {formatMoney(summary.totalBudgetExpenseDkk, currency, { eurRate })}
                </td>
              </tr>

              {useBudgetAccountRows ? (
                <>
                  {/* Row 3 (2-Account Mode): Fast overførsel til budgetkonto */}
                  <tr className="bg-[#FFFFFF] dark:bg-[#111827] hover:bg-[#F8FAFC]/70 dark:hover:bg-[#1E293B]/60 transition-colors">
                    <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-3 border-r border-[#E2E8F0] dark:border-[#1E293B]">
                      <div className="font-semibold text-[#4338CA] dark:text-[#93A8E8]">
                        {t(language, 'rowOverfoersel')}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {da
                          ? 'Fra lønkonto (disponibel konto) til budgetkonto'
                          : 'From salary account (disposable) to budget account'}
                      </div>
                    </td>
                    {summary.months.map((mRow) => (
                      <td
                        key={mRow.monthIndex}
                        className="px-2 py-3 text-right tabular whitespace-nowrap font-medium text-[#4338CA] dark:text-[#93A8E8]"
                      >
                        {formatGridCellNumber(mRow.transferDkk, currency, eurRate, {
                          showZeroAsDash: false,
                        })}
                      </td>
                    ))}
                    <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2.5 text-right font-semibold tabular text-[#4338CA] dark:text-[#93A8E8] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                      <div>{formatMoney(summary.totalTransferDkk, currency, { eurRate })}</div>
                      <div className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                        {formatMoney(summary.currentAvgMonthlyTransferDkk, currency, {
                          eurRate,
                        })}
                        /{da ? 'md.' : 'mo'}
                      </div>
                    </td>
                  </tr>

                  {/* Row 4 (2-Account Mode): Budgetkonto ved månedens slut */}
                  <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t-2 border-[#CBD5E1] dark:border-[#334155] font-semibold">
                    <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-3.5 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                      <div className="text-[13px] font-semibold">
                        {da
                          ? 'Budgetkonto ved månedens slut'
                          : 'Budget account at month end'}
                      </div>
                      <div className="text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                        {da
                          ? 'Startsaldo + Fast overførsel − Budgetudgift'
                          : 'Starting balance + Fixed transfer − Expenses'}
                      </div>
                    </td>
                    {summary.months.map((mRow) => {
                      const isNegative = mRow.budgetAccountEndDkk < 0;
                      const isBelowReserve =
                        !isNegative &&
                        workspace.annualPlan.targetReserveDkk > 0 &&
                        mRow.budgetAccountEndDkk < workspace.annualPlan.targetReserveDkk;
                      const cellTone = isNegative
                        ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#B42840] dark:text-[#FB7185] font-semibold'
                        : isBelowReserve
                        ? 'bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24] font-semibold'
                        : 'text-[#157A5B] dark:text-[#34D399] font-semibold';
                      return (
                        <td
                          key={mRow.monthIndex}
                          title={`${monthFulls[mRow.monthIndex]} · ${
                            da ? 'Budgetkonto' : 'Budget account'
                          }: ${formatMoney(mRow.budgetAccountEndDkk, currency, { eurRate })}`}
                          className={`px-2 py-3.5 text-right tabular text-[12.5px] whitespace-nowrap ${cellTone}`}
                        >
                          {formatGridCellNumber(mRow.budgetAccountEndDkk, currency, eurRate)}
                        </td>
                      );
                    })}
                    <td
                      className={`sticky right-0 z-10 px-4 py-3 text-right tabular text-[13px] whitespace-nowrap border-l border-[#CBD5E1] dark:border-[#334155] ${
                        summary.budgetAccountYearEndDkk < 0
                          ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#B42840] dark:text-[#FB7185]'
                          : workspace.annualPlan.targetReserveDkk > 0 &&
                            summary.budgetAccountYearEndDkk <
                              workspace.annualPlan.targetReserveDkk
                          ? 'bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24]'
                          : 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#157A5B] dark:text-[#34D399]'
                      }`}
                    >
                      <div className="text-[9.5px] font-medium opacity-75 leading-tight">
                        {da ? 'Budgetkonto (Dec)' : 'Budget acct (Dec)'}
                      </div>
                      <div>
                        {formatMoney(summary.budgetAccountYearEndDkk, currency, { eurRate })}
                      </div>
                    </td>
                  </tr>

                  {/* Row 5 (2-Account Mode): Tilbage på lønkonto (Disponibel konto) */}
                  {summary.totalIncomeDkk > 0 && (
                    <tr className="bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B] font-semibold">
                      <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-3 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                        <div className="text-[12.5px] font-semibold">
                          {t(language, 'rowDisposableSalary')}
                        </div>
                        <div className="text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          {da
                            ? 'Indtægter i alt − Fast overførsel til budgetkonto'
                            : 'Total income − Fixed transfer to budget account'}
                        </div>
                      </td>
                      {summary.months.map((mRow) => {
                        const isNegative = mRow.disposableSalaryDkk < 0;
                        return (
                          <td
                            key={mRow.monthIndex}
                            className={`px-2 py-3 text-right tabular text-[12.5px] whitespace-nowrap ${
                              isNegative ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#B42840] dark:text-[#FB7185]' : 'text-[#157A5B] dark:text-[#34D399]'
                            }`}
                          >
                            {formatGridCellNumber(mRow.disposableSalaryDkk, currency, eurRate)}
                          </td>
                        );
                      })}
                      <td
                        className={`sticky right-0 z-10 px-4 py-2.5 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B] ${
                          summary.actualDisposableSalaryAnnualDkk < 0
                            ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#B42840] dark:text-[#FB7185]'
                            : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-[#157A5B] dark:text-[#34D399]'
                        }`}
                      >
                        <div>
                          {formatMoney(summary.actualDisposableSalaryAnnualDkk, currency, {
                            eurRate,
                          })}
                        </div>
                        <div className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          {formatMoney(summary.actualDisposableSalaryMonthlyAvgDkk, currency, {
                            eurRate,
                          })}
                          /{da ? 'md.' : 'mo'}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ) : (
                <>
                  {/* Row 3: Tilbage i måneden (Indtægt - Udgift) */}
                  <tr className="bg-[#F8FAFC]/60 dark:bg-[#0F172A]/60 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors">
                    <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-3 border-r border-[#E2E8F0] dark:border-[#1E293B]">
                      <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {t(language, 'rowTilbageIMaaneden')}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Indtægt − Udgift' : 'Income − Expenses'}
                      </div>
                    </td>
                    {summary.months.map((mRow) => {
                      const monthNetDkk = round2(mRow.incomeDkk - mRow.budgetExpenseDkk);
                      const tone =
                        monthNetDkk < 0
                          ? 'text-[#B42840] dark:text-[#FB7185]'
                          : monthNetDkk > 0
                          ? 'text-[#157A5B] dark:text-[#34D399]'
                          : 'text-[#64748B] dark:text-[#94A3B8]';
                      return (
                        <td
                          key={mRow.monthIndex}
                          title={`${monthFulls[mRow.monthIndex]} · ${t(
                            language,
                            'rowTilbageIMaaneden'
                          )}: ${formatMoney(monthNetDkk, currency, { eurRate, signed: true })}`}
                          className={`px-2 py-3 text-right tabular whitespace-nowrap font-medium ${tone}`}
                        >
                          {formatGridCellNumber(monthNetDkk, currency, eurRate, {
                            signed: true,
                          })}
                        </td>
                      );
                    })}
                    <td
                      className={`sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-3 text-right font-semibold tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B] ${
                        totalNetWithoutTransfersDkk < 0
                          ? 'text-[#B42840] dark:text-[#FB7185]'
                          : totalNetWithoutTransfersDkk > 0
                          ? 'text-[#157A5B] dark:text-[#34D399]'
                          : 'text-[#0F172A] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {formatMoney(totalNetWithoutTransfersDkk, currency, {
                        eurRate,
                        signed: true,
                      })}
                    </td>
                  </tr>

                  {/* Row 4: Tilbage ved månedens slut (Cumulative running balance) */}
                  <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t-2 border-[#CBD5E1] dark:border-[#334155] font-semibold">
                    <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-3.5 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                      <div className="text-[13px] font-semibold">
                        {t(language, 'plainMonthEndRemainingLabel')}
                      </div>
                      <div className="text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                        {da
                          ? 'Løbende kontosaldo inkl. startsaldo'
                          : 'Running account balance incl. starting balance'}
                      </div>
                    </td>
                    {summary.months.map((mRow) => {
                      const isNegative = mRow.saldoIAltDkk < 0;
                      const isBelowReserve =
                        !isNegative &&
                        workspace.annualPlan.targetReserveDkk > 0 &&
                        mRow.saldoIAltDkk < workspace.annualPlan.targetReserveDkk;
                      const cellTone = isNegative
                        ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#B42840] dark:text-[#FB7185] font-semibold'
                        : isBelowReserve
                        ? 'bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24] font-semibold'
                        : 'text-[#157A5B] dark:text-[#34D399] font-semibold';
                      return (
                        <td
                          key={mRow.monthIndex}
                          title={`${monthFulls[mRow.monthIndex]} · ${t(
                            language,
                            'plainMonthEndRemainingLabel'
                          )}: ${formatMoney(mRow.saldoIAltDkk, currency, { eurRate })}${
                            isNegative
                              ? da
                                ? ' (Under 0,00 kr.)'
                                : ' (Below 0.00)'
                              : ''
                          }`}
                          className={`px-2 py-3.5 text-right tabular text-[12.5px] whitespace-nowrap ${cellTone}`}
                        >
                          {formatGridCellNumber(mRow.saldoIAltDkk, currency, eurRate)}
                        </td>
                      );
                    })}
                    <td
                      className={`sticky right-0 z-10 px-4 py-3 text-right tabular text-[13px] whitespace-nowrap border-l border-[#CBD5E1] dark:border-[#334155] ${
                        summary.yearEndBalanceDkk < 0
                          ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#B42840] dark:text-[#FB7185]'
                          : workspace.annualPlan.targetReserveDkk > 0 &&
                            summary.yearEndBalanceDkk < workspace.annualPlan.targetReserveDkk
                          ? 'bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24]'
                          : 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#157A5B] dark:text-[#34D399]'
                      }`}
                    >
                      <div className="text-[9.5px] font-medium opacity-75 leading-tight">
                        {t(language, 'yearEndBalanceLabel')}
                      </div>
                      <div>{formatMoney(summary.yearEndBalanceDkk, currency, { eurRate })}</div>
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>

        {/* Calm Simplified Footer with One-Click Switch to Full 12-Month Details */}
        <div className="no-print px-5 py-3 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12px] min-w-0">
            {negativeEndMonths.length > 0 ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-[#B42840] dark:text-[#FB7185] shrink-0" />
                <span className="text-[#B42840] dark:text-[#FB7185]">
                  {da
                    ? `Under 0,00 kr. i ${negativeEndMonths.slice(0, 4).join(', ')}${
                        negativeEndMonths.length > 4
                          ? ` (+${negativeEndMonths.length - 4})`
                          : ''
                      } — justér startsaldo eller fast overførsel ovenfor.`
                    : `Below 0.00 in ${negativeEndMonths.slice(0, 4).join(', ')}${
                        negativeEndMonths.length > 4
                          ? ` (+${negativeEndMonths.length - 4})`
                          : ''
                      } — adjust starting balance or monthly transfer above.`}
                </span>
              </>
            ) : hasAnyItems ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0" />
                <span className="text-[#475569] dark:text-[#94A3B8]">
                  {da
                    ? 'Alle 12 måneder slutter på eller over 0,00 kr.'
                    : 'All 12 months end at or above 0.00.'}
                </span>
              </>
            ) : (
              <span className="text-[#64748B] dark:text-[#94A3B8]">
                {da
                  ? 'Tilføj din første indtægt eller udgift for at se dit 12-måneders overblik.'
                  : 'Add your first income or expense to populate the 12-month overview.'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onChangeViewMode('full')}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#172A3A] dark:text-[#F1F5F9] hover:text-[#3A4C86] dark:hover:text-[#B5C6F5] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t(language, 'matrixShowAllDetails')}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {transferFlowStrip}
      {/* Grid Toolbar */}
      <div className="no-print px-5 py-3 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-[260px] min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(language, 'searchAnnualPlaceholder')}
              className="w-full h-8 pl-8 pr-2.5 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:bg-[#FFFFFF] dark:focus:bg-[#111827] focus:border-[#4338CA] dark:focus:border-[#93A8E8]"
            />
          </div>

          <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[11px]">
            {(
              [
                { id: 'all', label: t(language, 'txAll') },
                { id: 'income', label: t(language, 'rowIncomeHeader') },
                { id: 'expense', label: t(language, 'rowExpenseHeader') },
              ] as const
            ).map((opt) => {
              const active = typeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTypeFilter(opt.id)}
                  className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label={da ? 'Gruppering af udgifter' : 'Expense grouping'}
            className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[11px]"
          >
            {(
              [
                {
                  id: 'grouped',
                  label: da ? 'Grupperet pr. kategori' : 'Grouped by category',
                },
                {
                  id: 'flat',
                  label: da ? 'Alle poster' : 'All items',
                },
              ] as const
            ).map((opt) => {
              const active = groupingMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeGroupingMode(opt.id)}
                  className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {groupingMode === 'grouped' &&
            typeFilter !== 'income' &&
            allCollapsibleGroupKeys.length > 0 && (
              <button
                type="button"
                onClick={handleToggleExpandAll}
                className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap"
              >
                {areAllCategoriesExpanded ? (
                  <>
                    <ChevronsDownUp className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                    <span>{da ? 'Fold sammen' : 'Collapse all'}</span>
                  </>
                ) : (
                  <>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                    <span>{da ? 'Slå alle ud' : 'Expand all'}</span>
                  </>
                )}
              </button>
            )}

          {showVatTax && (
            <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[11px]">
              {(
                [
                  { id: 'net', label: t(language, 'basisNet') },
                  { id: 'gross', label: t(language, 'basisGross') },
                ] as const
              ).map((opt) => {
                const active = basis === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBasis(opt.id)}
                    className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenAddModal('income')}
            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-emerald-200 dark:border-[#14533E] bg-emerald-50 dark:bg-[#052E23]/70 text-[12px] font-medium text-emerald-800 dark:text-[#34D399] hover:bg-emerald-100 dark:hover:bg-[#0B3D2E] hover:border-emerald-300 dark:hover:border-[#1F6E54] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-700" />
            <span>{t(language, 'addIncomeBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenAddModal('expense')}
            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-[#6B1D30] bg-rose-50 dark:bg-[#3B111C]/70 text-[12px] font-medium text-rose-800 dark:text-[#FB7185] hover:bg-rose-100 dark:hover:bg-[#4C1423] hover:border-rose-300 dark:hover:border-[#88243D] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-rose-700" />
            <span>{t(language, 'addExpenseBtn')}</span>
          </button>
        </div>
      </div>

      {/* Hint Strip */}
      <div className="px-5 py-2 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
        <div className="no-print flex flex-wrap items-center gap-2.5">
          <span>
            {groupingMode === 'grouped'
              ? da
                ? 'Klik på en kategori for at se eller redigere de underliggende poster.'
                : 'Click any category row to inspect or edit its underlying line items.'
              : t(language, 'editCellHint')}
          </span>
          {hasEstablishmentSync && (
            <button
              type="button"
              onClick={onOpenStartupBudget}
              disabled={!onOpenStartupBudget}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap disabled:cursor-default"
            >
              <CheckCircle2 className="w-3 h-3 text-[#157A5B] dark:text-[#34D399] shrink-0" />
              <span>
                {da
                  ? 'Synkroniseret med Etableringsbudget'
                  : 'Synced with Startup Budget'}
              </span>
              {effectivePlanResult.establishmentLoanItems.length > 0 && (
                <span className="text-[#64748B] dark:text-[#94A3B8] font-normal">
                  · {da ? 'Afdrag & Renter' : 'Principal & Interest'}
                </span>
              )}
              {effectivePlanResult.linkedEstablishmentReserveDkk > 0 && (
                <span className="text-[#64748B] dark:text-[#94A3B8] font-normal">
                  · {da ? 'Primo-reserve' : 'Opening reserve'}
                </span>
              )}
            </button>
          )}
        </div>
        <span className="tabular font-medium text-[#475569] dark:text-[#94A3B8]">{currencyHeaderHint}</span>
      </div>

      {/* 12-Month Spreadsheet Table */}
      <div className="overflow-x-auto">
        <table className="print-matrix-table w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.04em]">
              <th className="sticky left-0 z-20 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2.5 min-w-[235px] max-w-[275px] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                {groupingMode === 'grouped'
                  ? da
                    ? 'Kategori / Budgetpost'
                    : 'Category / Line item'
                  : t(language, 'colLineItem')}
              </th>
              {monthShorts.map((mName) => (
                <th
                  key={mName}
                  className="px-1.5 py-2.5 text-right min-w-[78px] tabular font-semibold"
                >
                  {mName}
                </th>
              ))}
              <th className="sticky right-0 z-20 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-2 text-right min-w-[132px] border-l border-[#E2E8F0] dark:border-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9]">
                <div>{t(language, 'fullYearCol')}</div>
                <div className="text-[9.5px] font-normal normal-case tracking-normal text-[#64748B] dark:text-[#94A3B8]">
                  {da ? 'Gns./md.' : 'Avg/mo'}
                </div>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-[12px]">
            {/* === INCOME SECTION === */}
            {typeFilter !== 'expense' && (
              <>
                <tr className="bg-[#F8FAFC]/80 dark:bg-[#0F172A]/80">
                  <td
                    colSpan={14}
                    className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#059669] dark:text-[#34D399]"
                  >
                    {t(language, 'rowIncomeHeader')}
                  </td>
                </tr>

                {filteredIncomeItems.length === 0 && filteredSyncedIncomeTxs.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-3 text-[12px] text-[#64748B] dark:text-[#94A3B8] italic">
                      {t(language, 'emptyIncomeRows')}
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredIncomeItems.map((item) => {
                      const { values, annualTotal } = getLineItemMonthlyValues(
                        item,
                        effectiveBasis
                      );
                      return (
                        <tr
                          key={item.id}
                          className="group hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] group-hover:bg-[#F8FAFC] dark:group-hover:bg-[#162033] px-4 py-2 border-r border-[#E2E8F0] dark:border-[#1E293B]">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                                  {item.title}
                                </div>
                                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                  {item.category}
                                  {' · '}
                                  <span className="text-[#475569] dark:text-[#94A3B8]">
                                    {getPaymentTimingShortLabel(
                                      resolveItemPaymentTiming(item),
                                      language
                                    )}
                                  </span>
                                  {showVatTax && (
                                    <>
                                      {' · '}
                                      <span>
                                        {getVatRateShortLabel(item.vatRateCode, language)}
                                      </span>
                                      {' · '}
                                      <span>{getTaxTagLabel(item.taxTag, language)}</span>
                                    </>
                                  )}
                                  {item.notes && ` · ${item.notes}`}
                                </div>
                              </div>
                              <div className="no-print flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onOpenEditModal(item)}
                                  title={t(language, 'txEdit')}
                                  aria-label={t(language, 'txEdit')}
                                  className="h-6 w-6 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#334155]/60"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteItem(item.id)}
                                  title={t(language, 'txDelete')}
                                  aria-label={t(language, 'txDelete')}
                                  className="h-6 w-6 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] hover:bg-[#FFF1F2] dark:hover:bg-[#4C1423]/70"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </td>

                          {values.map((val, mIdx) => (
                            <td key={mIdx} className="px-1 py-1.5 text-right">
                              <GridEditableCell
                                amountDkk={val}
                                currency={currency}
                                eurRate={eurRate}
                                title={`${item.title} (${monthFulls[mIdx]})`}
                                className="text-[#059669] dark:text-[#34D399]"
                                onCommitDkk={(editedDisplayDkk) =>
                                  onUpdateItemMonthCell(
                                    item.id,
                                    mIdx,
                                    convertDisplayedEditToEntered(item, editedDisplayDkk)
                                  )
                                }
                              />
                            </td>
                          ))}

                          <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] group-hover:bg-[#F1F5F9] dark:group-hover:bg-[#1E293B] px-4 py-2 text-right font-semibold tabular text-[#059669] dark:text-[#34D399] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                            {formatMoney(annualTotal, currency, { eurRate })}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Synced Income Entries from Posteringer & Budgetlinjer */}
                    {filteredSyncedIncomeTxs.map(({ lineItem: item, transaction }) => {
                      const { values, annualTotal } = getLineItemMonthlyValues(
                        item,
                        effectiveBasis
                      );
                      return (
                        <tr
                          key={item.id}
                          className="group bg-[#FAFBFD] dark:bg-[#0F172A] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-[#FAFBFD] dark:bg-[#0F172A] group-hover:bg-[#F8FAFC] dark:group-hover:bg-[#162033] px-4 py-2 border-r border-[#E2E8F0] dark:border-[#1E293B]">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                                  {item.title}
                                </div>
                                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                  {item.category}
                                  {' · '}
                                  <span className="text-[#157A5B] dark:text-[#34D399] font-medium">
                                    {da ? 'Fra Posteringer' : 'From Ledger'}
                                  </span>
                                  {' · '}
                                  <span className="tabular">{transaction.date}</span>
                                </div>
                              </div>
                              {onOpenEditTransaction && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEditTransaction(transaction)}
                                  title={t(language, 'txEdit')}
                                  aria-label={t(language, 'txEdit')}
                                  className="no-print h-6 w-6 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#334155]/60 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </td>
                          {values.map((val, mIdx) => (
                            <td
                              key={mIdx}
                              title={
                                Math.abs(val) >= 0.01
                                  ? `${item.title} (${monthFulls[mIdx]}) · ${formatMoney(
                                      val,
                                      currency,
                                      { eurRate }
                                    )} · ${
                                      da
                                        ? 'Redigér i Posteringer & Budgetlinjer'
                                        : 'Edit in Budget Entries & Transactions'
                                    }`
                                  : undefined
                              }
                              className={`px-2 py-2 text-right tabular whitespace-nowrap ${
                                Math.abs(val) < 0.01 ? 'text-[#CBD5E1] dark:text-[#334155]' : 'text-[#059669] dark:text-[#34D399]'
                              }`}
                            >
                              {formatGridCellNumber(val, currency, eurRate, {
                                showZeroAsDash: true,
                              })}
                            </td>
                          ))}
                          <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-right font-semibold tabular text-[#059669] dark:text-[#34D399] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                            {formatMoney(annualTotal, currency, { eurRate })}
                          </td>
                        </tr>
                      );
                    })}
                  </>
                )}

                <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] font-semibold">
                  <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                    {t(language, 'rowIncomeSubtotal')}
                  </td>
                  {summary.months.map((mRow) => (
                    <td
                      key={mRow.monthIndex}
                      className="px-2 py-2 text-right tabular text-[#059669] dark:text-[#34D399] whitespace-nowrap"
                    >
                      {formatGridCellNumber(mRow.incomeDkk, currency, eurRate, {
                        showZeroAsDash: true,
                      })}
                    </td>
                  ))}
                  <td className="sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-2 text-right tabular text-[#059669] dark:text-[#34D399] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                    {formatMoney(summary.totalIncomeDkk, currency, { eurRate })}
                  </td>
                </tr>
              </>
            )}

            {/* === EXPENSE SECTION (OPERATING & LIVING EXPENSES) === */}
            {typeFilter !== 'income' && (() => {
              const renderUnifiedExpenseRow = (
                entry: UnifiedExpenseEntry,
                options: { indented?: boolean; isSavings?: boolean } = {}
              ) => {
                const { indented = false, isSavings = false } = options;
                const avgMonthly = round2(entry.annualTotal / 12);
                const leftPad = indented ? 'pl-9 pr-4' : 'px-4';
                const rowBg = indented
                  ? 'bg-[#FAFBFD] dark:bg-[#0F172A] hover:bg-[#F1F5F9]/70 dark:hover:bg-[#1E293B]'
                  : entry.kind === 'annual'
                  ? 'bg-[#FFFFFF] dark:bg-[#111827] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                  : 'bg-[#FAFBFD] dark:bg-[#0F172A] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70';
                const stickyLeftBg = indented
                  ? 'bg-[#FAFBFD] dark:bg-[#0F172A] group-hover:bg-[#F1F5F9]/70 dark:group-hover:bg-[#1E293B]'
                  : entry.kind === 'annual'
                  ? 'bg-[#FFFFFF] dark:bg-[#111827] group-hover:bg-[#F8FAFC] dark:group-hover:bg-[#162033]'
                  : 'bg-[#FAFBFD] dark:bg-[#0F172A] group-hover:bg-[#F8FAFC] dark:group-hover:bg-[#162033]';
                const valueTone = isSavings ? 'text-[#3A4C86] dark:text-[#93A8E8]' : 'text-[#0F172A] dark:text-[#F1F5F9]';

                if (entry.kind === 'annual') {
                  const item = entry.item;
                  return (
                    <tr
                      key={entry.id}
                      className={`group ${rowBg} transition-colors`}
                    >
                      <td
                        className={`sticky left-0 z-10 ${stickyLeftBg} ${leftPad} py-2 border-r border-[#E2E8F0] dark:border-[#1E293B]`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                              {!indented && (
                                <>
                                  <span>{entry.category}</span>
                                  {' · '}
                                </>
                              )}
                              <span className="text-[#475569] dark:text-[#94A3B8]">{entry.frequencyLabel}</span>
                              {' · '}
                              <span className="text-[#475569] dark:text-[#94A3B8]">
                                {getPaymentTimingShortLabel(entry.paymentTiming, language)}
                              </span>
                              {showVatTax && (
                                <>
                                  {' · '}
                                  <span>
                                    {getVatRateShortLabel(item.vatRateCode, language)}
                                  </span>
                                  {' · '}
                                  <span>{getTaxTagLabel(item.taxTag, language)}</span>
                                </>
                              )}
                              {item.notes && ` · ${item.notes}`}
                            </div>
                          </div>
                          <div className="no-print flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenEditModal(item)}
                              title={t(language, 'txEdit')}
                              aria-label={t(language, 'txEdit')}
                              className="h-6 w-6 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#334155]/60"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteItem(item.id)}
                              title={t(language, 'txDelete')}
                              aria-label={t(language, 'txDelete')}
                              className="h-6 w-6 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] hover:bg-[#FFF1F2] dark:hover:bg-[#4C1423]/70"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </td>

                      {entry.values.map((val, mIdx) => (
                        <td key={mIdx} className="px-1 py-1.5 text-right">
                          <GridEditableCell
                            amountDkk={val}
                            currency={currency}
                            eurRate={eurRate}
                            title={`${item.title} (${monthFulls[mIdx]})`}
                            className={valueTone}
                            onCommitDkk={(editedDisplayDkk) =>
                              onUpdateItemMonthCell(
                                item.id,
                                mIdx,
                                convertDisplayedEditToEntered(item, editedDisplayDkk)
                              )
                            }
                          />
                        </td>
                      ))}

                      <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] group-hover:bg-[#F1F5F9] dark:group-hover:bg-[#1E293B] px-4 py-1.5 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                        <div className={`font-semibold ${valueTone}`}>
                          {formatMoney(entry.annualTotal, currency, { eurRate })}
                        </div>
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {formatMoney(avgMonthly, currency, { eurRate })}/{da ? 'md.' : 'mo'}
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (entry.kind === 'subscription') {
                  const { subscription } = entry;
                  return (
                    <tr
                      key={entry.id}
                      className={`group ${rowBg} transition-colors`}
                    >
                      <td
                        className={`sticky left-0 z-10 ${stickyLeftBg} ${leftPad} py-2 border-r border-[#E2E8F0] dark:border-[#1E293B]`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                              {entry.title}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                              <span className="text-[#B42840] dark:text-[#FB7185] font-medium">
                                {da ? 'Abonnement' : 'Subscription'}
                              </span>
                              {!indented && (
                                <>
                                  {' · '}
                                  <span>{entry.category}</span>
                                </>
                              )}
                              {' · '}
                              <span>{entry.frequencyLabel}</span>
                              {' · '}
                              <span>
                                {da ? 'Fra Abonnementer' : 'From Subscriptions'}
                              </span>
                            </div>
                          </div>
                          {onToggleSubscriptionActive && (
                            <button
                              type="button"
                              onClick={() => onToggleSubscriptionActive(subscription.id)}
                              title={
                                da
                                  ? `Sæt ${subscription.name} på pause for at teste besparelse`
                                  : `Pause ${subscription.name} to test savings`
                              }
                              className="no-print px-1.5 py-0.5 rounded text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#B42840] dark:hover:text-[#FDA4AF] hover:bg-[#FFF1F2] dark:hover:bg-[#4C1423]/70 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity whitespace-nowrap shrink-0"
                            >
                              {da ? 'Pause' : 'Pause'}
                            </button>
                          )}
                        </div>
                      </td>
                      {entry.values.map((val, mIdx) => (
                        <td
                          key={mIdx}
                          title={`${entry.title} (${monthFulls[mIdx]}) · ${formatMoney(
                            val,
                            currency,
                            { eurRate }
                          )} · ${
                            da
                              ? 'Styres i Abonnementer & Faste Aftaler'
                              : 'Managed in Subscriptions & Recurring'
                          }`}
                          className={`px-2 py-2 text-right tabular whitespace-nowrap ${valueTone}`}
                        >
                          {formatGridCellNumber(val, currency, eurRate, {
                            showZeroAsDash: true,
                          })}
                        </td>
                      ))}
                      <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] group-hover:bg-[#F1F5F9] dark:group-hover:bg-[#1E293B] px-4 py-1.5 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                        <div className={`font-semibold ${valueTone}`}>
                          {formatMoney(entry.annualTotal, currency, { eurRate })}
                        </div>
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {formatMoney(avgMonthly, currency, { eurRate })}/{da ? 'md.' : 'mo'}
                        </div>
                      </td>
                    </tr>
                  );
                }

                if (entry.kind === 'savings_goal') {
                  const { goal } = entry;
                  return (
                    <tr
                      key={entry.id}
                      className={`group ${rowBg} transition-colors`}
                    >
                      <td
                        className={`sticky left-0 z-10 ${stickyLeftBg} ${leftPad} py-2 border-r border-[#E2E8F0] dark:border-[#1E293B]`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                              {entry.title}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                              <span className="text-[#157A5B] dark:text-[#34D399] font-medium">
                                {da ? 'Opsparingsmål' : 'Savings goal'}
                              </span>
                              {goal.accountType && (
                                <>
                                  {' · '}
                                  <span>{goal.accountType}</span>
                                </>
                              )}
                              {' · '}
                              <span>{entry.frequencyLabel}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      {entry.values.map((val, mIdx) => (
                        <td
                          key={mIdx}
                          title={`${entry.title} (${monthFulls[mIdx]}) · ${formatMoney(
                            val,
                            currency,
                            { eurRate }
                          )} · ${
                            da
                              ? 'Styres i Opsparingsmål-modulet'
                              : 'Managed in Savings Goals module'
                          }`}
                          className={`px-2 py-2 text-right tabular whitespace-nowrap ${valueTone}`}
                        >
                          {formatGridCellNumber(val, currency, eurRate, {
                            showZeroAsDash: true,
                          })}
                        </td>
                      ))}
                      <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] group-hover:bg-[#F1F5F9] dark:group-hover:bg-[#1E293B] px-4 py-1.5 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                        <div className={`font-semibold ${valueTone}`}>
                          {formatMoney(entry.annualTotal, currency, { eurRate })}
                        </div>
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {formatMoney(avgMonthly, currency, { eurRate })}/{da ? 'md.' : 'mo'}
                        </div>
                      </td>
                    </tr>
                  );
                }

                // Synced Ledger Expense Transaction
                if (entry.kind === 'establishment_loan') {
                  const item = entry.item;
                  return (
                    <tr
                      key={entry.id}
                      data-source={item.source}
                      className="group bg-[#F8FAFC] dark:bg-[#0F172A] hover:bg-[#F1F5F9]/80 dark:hover:bg-[#1E293B] transition-colors"
                    >
                      <td
                        className={`sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] group-hover:bg-[#F1F5F9]/80 dark:group-hover:bg-[#1E293B] ${leftPad} py-2 border-r border-[#E2E8F0] dark:border-[#1E293B]`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                              <Lock
                                aria-hidden="true"
                                className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8] shrink-0"
                              />
                              <span className="truncate">{entry.title}</span>
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                              <span className="text-[#157A5B] dark:text-[#34D399] font-medium">
                                {da
                                  ? 'Synkroniseret fra Etableringsbudget'
                                  : 'Synced from Startup Budget'}
                              </span>
                              {' · '}
                              <span>{entry.frequencyLabel}</span>
                              {' · '}
                              <span>{da ? '0% moms' : '0% VAT'}</span>
                              {item.notes && ` · ${item.notes}`}
                            </div>
                          </div>
                          {onOpenStartupBudget && (
                            <button
                              type="button"
                              onClick={onOpenStartupBudget}
                              title={
                                da
                                  ? 'Redigér lånevilkår i Etableringsbudgettet'
                                  : 'Edit loan terms in Startup Budget'
                              }
                              className="no-print h-6 px-2 inline-flex items-center gap-1 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[10.5px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Link2 className="w-3 h-3 text-[#475569] dark:text-[#94A3B8]" />
                              <span>{da ? 'Redigér' : 'Edit'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                      {entry.values.map((val, mIdx) => (
                        <td
                          key={mIdx}
                          title={
                            Math.abs(val) >= 0.01
                              ? `${entry.title} (${monthFulls[mIdx]}) · ${formatMoney(
                                  val,
                                  currency,
                                  { eurRate }
                                )} · ${
                                  da
                                    ? 'Skrivebeskyttet · Redigér i Etableringsbudgettet'
                                    : 'Read-only · Edit in Startup Budget'
                                }`
                              : undefined
                          }
                          className={`px-2 py-2 text-right tabular whitespace-nowrap ${
                            Math.abs(val) < 0.01 ? 'text-[#CBD5E1] dark:text-[#334155]' : 'text-[#0F172A] dark:text-[#F1F5F9] font-medium'
                          }`}
                        >
                          {formatGridCellNumber(val, currency, eurRate, {
                            showZeroAsDash: true,
                          })}
                        </td>
                      ))}
                      <td className="sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] group-hover:bg-[#E2E8F0]/60 dark:group-hover:bg-[#334155]/60 px-4 py-1.5 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                        <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          {formatMoney(entry.annualTotal, currency, { eurRate })}
                        </div>
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {formatMoney(avgMonthly, currency, { eurRate })}/{da ? 'md.' : 'mo'}
                        </div>
                      </td>
                    </tr>
                  );
                }

                const { transaction } = entry;
                return (
                  <tr key={entry.id} className={`group ${rowBg} transition-colors`}>
                    <td
                      className={`sticky left-0 z-10 ${stickyLeftBg} ${leftPad} py-2 border-r border-[#E2E8F0] dark:border-[#1E293B]`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                            {entry.title}
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                            {!indented && (
                              <>
                                <span>{entry.category}</span>
                                {' · '}
                              </>
                            )}
                            <span className="text-[#475569] dark:text-[#94A3B8] font-medium">
                              {da ? 'Fra Posteringer' : 'From Ledger'}
                            </span>
                            {' · '}
                            <span className="tabular">{transaction.date}</span>
                          </div>
                        </div>
                        {onOpenEditTransaction && (
                          <button
                            type="button"
                            onClick={() => onOpenEditTransaction(transaction)}
                            title={t(language, 'txEdit')}
                            aria-label={t(language, 'txEdit')}
                            className="no-print h-6 w-6 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#334155]/60 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    {entry.values.map((val, mIdx) => (
                      <td
                        key={mIdx}
                        title={
                          Math.abs(val) >= 0.01
                            ? `${entry.title} (${monthFulls[mIdx]}) · ${formatMoney(
                                val,
                                currency,
                                { eurRate }
                              )} · ${
                                da
                                  ? 'Redigér i Posteringer & Budgetlinjer'
                                  : 'Edit in Budget Entries & Transactions'
                              }`
                            : undefined
                        }
                        className={`px-2 py-2 text-right tabular whitespace-nowrap ${
                          Math.abs(val) < 0.01 ? 'text-[#CBD5E1] dark:text-[#334155]' : valueTone
                        }`}
                      >
                        {formatGridCellNumber(val, currency, eurRate, {
                          showZeroAsDash: true,
                        })}
                      </td>
                    ))}
                    <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] group-hover:bg-[#F1F5F9] dark:group-hover:bg-[#1E293B] px-4 py-1.5 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                      <div className={`font-semibold ${valueTone}`}>
                        {formatMoney(entry.annualTotal, currency, { eurRate })}
                      </div>
                      <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {formatMoney(avgMonthly, currency, { eurRate })}/{da ? 'md.' : 'mo'}
                      </div>
                    </td>
                  </tr>
                );
              };

              const renderCategoryGroupRows = (
                group: ExpenseCategoryGroup,
                isSavings = false
              ) => {
                const isExpanded =
                  Boolean(expandedCategories[group.key]) ||
                  normalizedSearch.length > 0;
                const valueTone = isSavings ? 'text-[#3A4C86] dark:text-[#93A8E8]' : 'text-[#0F172A] dark:text-[#F1F5F9]';
                const itemCountLabel = da
                  ? `${group.entries.length} ${group.entries.length === 1 ? 'post' : 'poster'}`
                  : `${group.entries.length} ${group.entries.length === 1 ? 'item' : 'items'}`;
                const freqSummary = group.frequencyLabels.slice(0, 2).join(', ');
                const timingSummary = group.timingLabels.slice(0, 2).join(', ');

                return (
                  <React.Fragment key={group.key}>
                    <tr className="bg-[#FFFFFF] dark:bg-[#111827] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors">
                      <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 px-4 py-2.5 border-r border-[#E2E8F0] dark:border-[#1E293B]">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleCategoryExpanded(group.key)}
                          className="w-full text-left flex items-start gap-2 group/cat focus-visible:outline-2 focus-visible:outline-[#3A4C86] dark:focus-visible:outline-[#93A8E8] rounded"
                        >
                          <span className="mt-0.5 text-[#64748B] dark:text-[#94A3B8] group-hover/cat:text-[#0F172A] shrink-0">
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                              {group.categoryName}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate tabular">
                              <span>{itemCountLabel}</span>
                              {freqSummary && (
                                <>
                                  {' · '}
                                  <span>{freqSummary}</span>
                                </>
                              )}
                              {timingSummary && (
                                <>
                                  {' · '}
                                  <span>{timingSummary}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      </td>

                      {group.monthlyTotalsDkk.map((monthVal, mIdx) => (
                        <td
                          key={mIdx}
                          title={`${group.categoryName} (${monthFulls[mIdx]}): ${formatMoney(
                            monthVal,
                            currency,
                            { eurRate }
                          )}`}
                          className={`px-2 py-2.5 text-right tabular whitespace-nowrap font-medium ${
                            Math.abs(monthVal) < 0.01 ? 'text-[#CBD5E1] dark:text-[#334155]' : valueTone
                          }`}
                        >
                          {formatGridCellNumber(monthVal, currency, eurRate, {
                            showZeroAsDash: true,
                          })}
                        </td>
                      ))}

                      <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                        <div className={`font-semibold ${valueTone}`}>
                          {formatMoney(group.annualTotalDkk, currency, { eurRate })}
                        </div>
                        <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {formatMoney(group.avgMonthlyDkk, currency, { eurRate })}/
                          {da ? 'md.' : 'mo'}
                        </div>
                      </td>
                    </tr>

                    {isExpanded &&
                      group.entries.map((entry) =>
                        renderUnifiedExpenseRow(entry, {
                          indented: true,
                          isSavings,
                        })
                      )}
                  </React.Fragment>
                );
              };

              return (
                <>
                  <tr className="bg-[#F8FAFC]/80 dark:bg-[#0F172A]/80 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                    <td
                      colSpan={14}
                      className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#475569] dark:text-[#94A3B8]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          {savingsEntries.length > 0
                            ? da
                              ? 'Drifts- & Leveudgifter'
                              : 'Operating & Living Expenses'
                            : t(language, 'rowExpenseHeader')}
                        </span>
                        {groupingMode === 'grouped' && expenseCategoryGroups.length > 0 && (
                          <span className="font-normal normal-case tracking-normal text-[#64748B] dark:text-[#94A3B8] tabular">
                            {da
                              ? `${expenseCategoryGroups.length} kategorier · ${operatingExpenseEntries.length} poster`
                              : `${expenseCategoryGroups.length} categories · ${operatingExpenseEntries.length} items`}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>

                  {operatingExpenseEntries.length === 0 && savingsEntries.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="px-4 py-3 text-[12px] text-[#64748B] dark:text-[#94A3B8] italic">
                        {t(language, 'emptyExpenseRows')}
                      </td>
                    </tr>
                  ) : operatingExpenseEntries.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="px-4 py-2.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] italic">
                        {da
                          ? 'Ingen drifts- eller leveudgifter matcher filteret.'
                          : 'No operating or living expenses match the filter.'}
                      </td>
                    </tr>
                  ) : groupingMode === 'grouped' ? (
                    expenseCategoryGroups.map((group) =>
                      renderCategoryGroupRows(group, false)
                    )
                  ) : (
                    operatingExpenseEntries.map((entry) =>
                      renderUnifiedExpenseRow(entry, { indented: false, isSavings: false })
                    )
                  )}

                  {/* Operating/Living Expense Subtotal when Savings are separated below */}
                  {savingsEntries.length > 0 && operatingExpenseEntries.length > 0 && (
                    <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] font-semibold">
                      <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                        <div>
                          {da
                            ? 'Drifts- & leveudgifter i alt'
                            : 'Operating & living expenses subtotal'}
                        </div>
                        <div className="text-[10.5px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          {da ? 'Ekskl. opsparing' : 'Excl. savings'}
                        </div>
                      </td>
                      {operatingTotalsByMonth.map((val, mIdx) => (
                        <td
                          key={mIdx}
                          className="px-2 py-2 text-right tabular text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap"
                        >
                          {formatGridCellNumber(val, currency, eurRate, {
                            showZeroAsDash: true,
                          })}
                        </td>
                      ))}
                      <td className="sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-1.5 text-right tabular text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                        <div>{formatMoney(operatingAnnualTotalDkk, currency, { eurRate })}</div>
                        <div className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          {formatMoney(round2(operatingAnnualTotalDkk / 12), currency, {
                            eurRate,
                          })}
                          /{da ? 'md.' : 'mo'}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* === SEPARATED SAVINGS SECTION === */}
                  {savingsEntries.length > 0 && (
                    <>
                      <tr className="bg-[#F8FAFC]/80 dark:bg-[#0F172A]/80 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                        <td
                          colSpan={14}
                          className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#3A4C86] dark:text-[#93A8E8]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              {da ? 'Opsparing & Buffer' : 'Savings & Reserves'}
                            </span>
                            <span className="font-normal normal-case tracking-normal text-[#64748B] dark:text-[#94A3B8]">
                              {da
                                ? 'Holdes adskilt fra drifts- og leveudgifter'
                                : 'Kept separate from operating & living expenses'}
                            </span>
                          </div>
                        </td>
                      </tr>

                      {groupingMode === 'grouped'
                        ? savingsCategoryGroups.map((group) =>
                            group.entries.length >= 2
                              ? renderCategoryGroupRows(group, true)
                              : renderUnifiedExpenseRow(group.entries[0], {
                                  indented: false,
                                  isSavings: true,
                                })
                          )
                        : savingsEntries.map((entry) =>
                            renderUnifiedExpenseRow(entry, {
                              indented: false,
                              isSavings: true,
                            })
                          )}

                      <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] font-semibold">
                        <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-[#3A4C86] dark:text-[#93A8E8] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                          {da ? 'Opsparing i alt' : 'Total savings'}
                        </td>
                        {savingsTotalsByMonth.map((val, mIdx) => (
                          <td
                            key={mIdx}
                            className="px-2 py-2 text-right tabular text-[#3A4C86] dark:text-[#93A8E8] whitespace-nowrap"
                          >
                            {formatGridCellNumber(val, currency, eurRate, {
                              showZeroAsDash: true,
                            })}
                          </td>
                        ))}
                        <td className="sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-1.5 text-right tabular text-[#3A4C86] dark:text-[#93A8E8] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                          <div>{formatMoney(savingsAnnualTotalDkk, currency, { eurRate })}</div>
                          <div className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                            {formatMoney(round2(savingsAnnualTotalDkk / 12), currency, {
                              eurRate,
                            })}
                            /{da ? 'md.' : 'mo'}
                          </div>
                        </td>
                      </tr>
                    </>
                  )}
                </>
              );
            })()}

            {/* === SALDOOVERFØRSEL SUMMARY ROWS === */}
            <tr className="border-t-2 border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] font-medium">
              <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2.5 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="font-semibold">{t(language, 'rowBudgetudgift')}</div>
                {savingsEntries.length > 0 && (
                  <div className="text-[10.5px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                    {da
                      ? 'Driftsudgifter + Opsparing (samlet træk)'
                      : 'Expenses + Savings (total outflow)'}
                  </div>
                )}
              </td>
              {summary.months.map((mRow) => (
                <td
                  key={mRow.monthIndex}
                  className="px-2 py-2.5 text-right tabular text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap"
                >
                  {formatGridCellNumber(mRow.budgetExpenseDkk, currency, eurRate)}
                </td>
              ))}
              <td className="sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-2 text-right font-semibold tabular text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                <div>{formatMoney(summary.totalBudgetExpenseDkk, currency, { eurRate })}</div>
                <div className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                  {formatMoney(round2(summary.totalBudgetExpenseDkk / 12), currency, {
                    eurRate,
                  })}
                  /{da ? 'md.' : 'mo'}
                </div>
              </td>
            </tr>

            <tr className="bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-2 text-[#4338CA] dark:text-[#93A8E8] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="font-semibold">{t(language, 'rowOverfoersel')}</div>
                <div className="no-print text-[10.5px] text-[#64748B] dark:text-[#94A3B8] font-normal">
                  {t(language, 'rowOverfoerselSub')}
                </div>
              </td>
              {summary.months.map((mRow) => (
                <td key={mRow.monthIndex} className="px-1 py-1.5 text-right">
                  <GridEditableCell
                    amountDkk={mRow.transferDkk}
                    currency={currency}
                    eurRate={eurRate}
                    showZeroAsDash={false}
                    title={`${t(language, 'rowOverfoersel')} (${monthFulls[mRow.monthIndex]})`}
                    className={
                      mRow.transferDkk > 0
                        ? 'font-medium text-[#4338CA] dark:text-[#93A8E8]'
                        : 'text-[#64748B] dark:text-[#94A3B8]'
                    }
                    onCommitDkk={(newTransferDkk) =>
                      onUpdateTransferMonth(mRow.monthIndex, newTransferDkk)
                    }
                  />
                </td>
              ))}
              <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-1.5 text-right font-semibold tabular text-[#4338CA] dark:text-[#93A8E8] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                <div>{formatMoney(summary.totalTransferDkk, currency, { eurRate })}</div>
                <div className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                  {formatMoney(summary.currentAvgMonthlyTransferDkk, currency, { eurRate })}/
                  {da ? 'md.' : 'mo'}
                </div>
              </td>
            </tr>

            <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] font-medium">
              <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2.5 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="font-semibold">
                  {useBudgetAccountRows
                    ? da
                      ? 'Saldo måned (Budgetkonto)'
                      : 'Monthly net (Budget account)'
                    : t(language, 'rowSaldoMaaned')}
                </div>
                <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] font-normal">
                  {useBudgetAccountRows
                    ? da
                      ? 'Fast overførsel − Budgetudgift'
                      : 'Fixed transfer − Budgeted expense'
                    : da
                    ? 'Indtægt − Budgetudgift'
                    : 'Income − Budgeted Expense'}
                </div>
              </td>
              {summary.months.map((mRow) => {
                const netVal = useBudgetAccountRows
                  ? mRow.budgetAccountNetDkk
                  : mRow.saldoMaanedDkk;
                const color =
                  netVal < 0
                    ? 'text-[#BE123C] dark:text-[#FB7185]'
                    : netVal > 0
                    ? 'text-[#059669] dark:text-[#34D399]'
                    : 'text-[#64748B] dark:text-[#94A3B8]';
                return (
                  <td
                    key={mRow.monthIndex}
                    className={`px-2 py-2.5 text-right tabular whitespace-nowrap ${color}`}
                  >
                    {formatGridCellNumber(netVal, currency, eurRate, {
                      signed: true,
                    })}
                  </td>
                );
              })}
              {(() => {
                const annualNetVal = useBudgetAccountRows
                  ? round2(summary.totalTransferDkk - summary.totalBudgetExpenseDkk)
                  : summary.totalSaldoMaanedDkk;
                return (
                  <td
                    className={`sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-2.5 text-right font-semibold tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B] ${
                      annualNetVal < 0
                        ? 'text-[#BE123C] dark:text-[#FB7185]'
                        : annualNetVal > 0
                        ? 'text-[#059669] dark:text-[#34D399]'
                        : 'text-[#0F172A] dark:text-[#F1F5F9]'
                    }`}
                  >
                    {formatMoney(annualNetVal, currency, {
                      eurRate,
                      signed: true,
                    })}
                  </td>
                );
              })()}
            </tr>

            {effectivePlanResult.establishmentReserveItem &&
              effectivePlanResult.linkedEstablishmentReserveDkk > 0 && (
                <tr
                  data-source="establishment_reserve"
                  className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B]"
                >
                  <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-[#475569] dark:text-[#94A3B8] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                          <Lock
                            aria-hidden="true"
                            className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8] shrink-0"
                          />
                          <span className="truncate">
                            {effectivePlanResult.establishmentReserveItem.title}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          <span className="text-[#3A4C86] dark:text-[#93A8E8] font-medium">
                            {da ? 'Fra Etableringsbudget' : 'From Startup Budget'}
                          </span>
                          {' · '}
                          <span>
                            {da
                              ? 'Indgår i Jan Primo (0% moms · Ikke omsætning)'
                              : 'Included in Jan Opening (0% VAT · Not revenue)'}
                          </span>
                        </div>
                      </div>
                      {onOpenStartupBudget && (
                        <button
                          type="button"
                          onClick={onOpenStartupBudget}
                          className="no-print h-6 px-2 inline-flex items-center gap-1 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[10.5px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                        >
                          <Link2 className="w-3 h-3 text-[#475569] dark:text-[#94A3B8]" />
                          <span>{da ? 'Redigér' : 'Edit'}</span>
                        </button>
                      )}
                    </div>
                  </td>
                  {summary.months.map((mRow) => (
                    <td
                      key={mRow.monthIndex}
                      className={`px-2 py-2 text-right tabular whitespace-nowrap ${
                        mRow.monthIndex === 0
                          ? 'font-medium text-[#157A5B] dark:text-[#34D399]'
                          : 'text-[#CBD5E1] dark:text-[#334155]'
                      }`}
                    >
                      {mRow.monthIndex === 0
                        ? formatGridCellNumber(
                            effectivePlanResult.linkedEstablishmentReserveDkk,
                            currency,
                            eurRate
                          )
                        : '—'}
                    </td>
                  ))}
                  <td className="sticky right-0 z-10 bg-[#F1F5F9] dark:bg-[#1E293B] px-4 py-2 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B] text-[#157A5B] dark:text-[#34D399] font-medium">
                    <span className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8] mr-1.5">
                      {da ? 'Reserve' : 'Reserve'}
                    </span>
                    {formatMoney(
                      effectivePlanResult.linkedEstablishmentReserveDkk,
                      currency,
                      { eurRate }
                    )}
                  </td>
                </tr>
              )}

            <tr className="bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-2 text-[#475569] dark:text-[#94A3B8] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                  {useBudgetAccountRows
                    ? da
                      ? 'Saldo overført (Budgetkonto)'
                      : 'Carried over (Budget account)'
                    : t(language, 'rowSaldoOverfoert')}
                </div>
                <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                  {effectivePlanResult.linkedEstablishmentReserveDkk > 0
                    ? da
                      ? 'Jan Primo inkl. koblet likviditetsreserve · Overført fra forrige md.'
                      : 'Jan Opening incl. linked liquidity reserve · Carried from prior month'
                    : da
                    ? 'Startsaldo (Primo) i Jan · Overført fra forrige md.'
                    : 'Jan opening balance · Carried from prior month'}
                </div>
              </td>
              {summary.months.map((mRow) => {
                const carriedVal = useBudgetAccountRows
                  ? mRow.budgetAccountOpeningDkk
                  : mRow.saldoOverfoertDkk;
                return (
                  <td
                    key={mRow.monthIndex}
                    className={`px-1 py-1.5 text-right tabular whitespace-nowrap ${
                      carriedVal < 0 ? 'text-[#BE123C] dark:text-[#FB7185]' : 'text-[#475569] dark:text-[#94A3B8]'
                    }`}
                  >
                    {mRow.monthIndex === 0 ? (
                      <GridEditableCell
                        amountDkk={summary.openingBalanceDkk}
                        currency={currency}
                        eurRate={eurRate}
                        allowNegative
                        showZeroAsDash={false}
                        title={t(language, 'openingBalanceLabel')}
                        className={`font-medium ${
                          summary.openingBalanceDkk < 0
                            ? 'text-[#BE123C] dark:text-[#FB7185]'
                            : summary.openingBalanceDkk > 0
                            ? 'text-[#157A5B] dark:text-[#34D399]'
                            : 'text-[#0F172A] dark:text-[#F1F5F9]'
                        }`}
                        onCommitDkk={onUpdateOpeningBalance}
                      />
                    ) : (
                      <span className="px-1.5">
                        {formatGridCellNumber(carriedVal, currency, eurRate)}
                      </span>
                    )}
                  </td>
                );
              })}
              <td
                className={`sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-right tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B] ${
                  summary.openingBalanceDkk < 0
                    ? 'text-[#BE123C] dark:text-[#FB7185] font-medium'
                    : summary.openingBalanceDkk > 0
                    ? 'text-[#157A5B] dark:text-[#34D399] font-medium'
                    : 'text-[#475569] dark:text-[#94A3B8]'
                }`}
              >
                <span className="text-[10px] font-normal tracking-[0.02em] text-[#64748B] dark:text-[#94A3B8] mr-1.5">
                  {workspace.mode === 'personal' ? 'Start' : 'Primo'}
                </span>
                {formatMoney(summary.openingBalanceDkk, currency, { eurRate })}
              </td>
            </tr>

            <tr className="bg-[#F8FAFC] dark:bg-[#0F172A] border-t-2 border-[#CBD5E1] dark:border-[#334155] font-semibold">
              <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-3 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="text-[13px] font-semibold">
                  {useBudgetAccountRows
                    ? da
                      ? 'Budgetkonto ved månedens slut (Ultimo)'
                      : 'Budget account month-end (Ultimo)'
                    : workspace.mode === 'personal'
                    ? t(language, 'plainMonthEndRemainingLabel')
                    : `${t(language, 'rowSaldoIAlt')} (Ultimo)`}
                </div>
                <div className="text-[10.5px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                  {useBudgetAccountRows
                    ? summary.budgetAccountIsCovered
                      ? da
                        ? 'Dækket hele året (≥ 0 kr.) · Startsaldo + Fast overførsel − Budgetudgift'
                        : 'Covered all year (≥ 0) · Opening + Fixed transfer − Expenses'
                      : da
                      ? `Går i minus i ${monthFulls[summary.budgetAccountLowestMonthIndex]} — øg fast overførsel eller startsaldo`
                      : `Dips below zero in ${monthFulls[summary.budgetAccountLowestMonthIndex]} — increase transfer or opening balance`
                    : workspace.mode === 'personal'
                    ? da
                      ? 'Det der står tilbage på kontoen ved udgangen af hver måned'
                      : 'What remains on your account at the end of each month'
                    : da
                    ? 'Akkumuleret slutsaldo · Saldo overført + Saldo måned'
                    : 'Cumulative month-end · Carried Over + Monthly Balance'}
                </div>
              </td>
              {summary.months.map((mRow) => {
                const endVal = useBudgetAccountRows
                  ? mRow.budgetAccountEndDkk
                  : mRow.saldoIAltDkk;
                const minVal = useBudgetAccountRows
                  ? mRow.budgetAccountMinDkk
                  : mRow.intraMonthMinBalanceDkk;
                const creditFloor = -summary.creditLimitDkk;
                const cellTone =
                  endVal < creditFloor - 0.005
                    ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#BE123C] dark:text-[#FB7185]'
                    : workspace.annualPlan.targetReserveDkk > 0 &&
                      endVal < workspace.annualPlan.targetReserveDkk
                    ? 'bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24]'
                    : endVal < 0
                    ? 'text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'text-[#059669] dark:text-[#34D399]';
                return (
                  <td
                    key={mRow.monthIndex}
                    title={`${monthFulls[mRow.monthIndex]} · ${
                      useBudgetAccountRows
                        ? da
                          ? 'Budgetkonto (Ultimo)'
                          : 'Budget account (Ultimo)'
                        : `${t(language, 'rowSaldoIAlt')} (Ultimo)`
                    }: ${formatMoney(endVal, currency, {
                      eurRate,
                    })} · ${t(language, 'intraMonthLowestLabel')}: ${formatMoney(
                      minVal,
                      currency,
                      { eurRate }
                    )}`}
                    className={`px-2 py-3 text-right tabular text-[12.5px] whitespace-nowrap ${cellTone}`}
                  >
                    {formatGridCellNumber(endVal, currency, eurRate)}
                  </td>
                );
              })}
              {(() => {
                const yearEndVal = useBudgetAccountRows
                  ? summary.budgetAccountYearEndDkk
                  : summary.yearEndBalanceDkk;
                const creditFloor = -summary.creditLimitDkk;
                return (
                  <td
                    title={`${t(language, 'yearEndBalanceLabel')}: ${formatMoney(
                      yearEndVal,
                      currency,
                      { eurRate }
                    )}`}
                    className={`sticky right-0 z-10 px-4 py-2.5 text-right tabular text-[13px] whitespace-nowrap border-l border-[#CBD5E1] dark:border-[#334155] ${
                      yearEndVal < creditFloor - 0.005
                        ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#BE123C] dark:text-[#FB7185]'
                        : workspace.annualPlan.targetReserveDkk > 0 &&
                          yearEndVal < workspace.annualPlan.targetReserveDkk
                        ? 'bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24]'
                        : yearEndVal < 0
                        ? 'bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]'
                        : 'bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#059669] dark:text-[#34D399]'
                    }`}
                  >
                    <div className="text-[9.5px] font-medium opacity-75 leading-tight">
                      {useBudgetAccountRows
                        ? da
                          ? 'Budgetkonto (Dec)'
                          : 'Budget acct (Dec)'
                        : t(language, 'yearEndBalanceLabel')}
                    </div>
                    <div>{formatMoney(yearEndVal, currency, { eurRate })}</div>
                  </td>
                );
              })()}
            </tr>

            {/* Intra-month Trough Balance ("Laveste saldo i måneden") */}
            <tr className="bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B] text-[11.5px]">
              <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-2 text-[#475569] dark:text-[#94A3B8] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                  {useBudgetAccountRows
                    ? da
                      ? 'Laveste saldo på budgetkonto'
                      : 'Lowest budget account balance'
                    : t(language, 'intraMonthLowestLabel')}
                </div>
                <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                  {t(language, 'intraMonthSubLabel')}
                </div>
              </td>
              {summary.months.map((mRow) => {
                const minVal = useBudgetAccountRows
                  ? mRow.budgetAccountMinDkk
                  : mRow.intraMonthMinBalanceDkk;
                const minStage = useBudgetAccountRows
                  ? mRow.budgetAccountMinStage
                  : mRow.intraMonthMinStage;
                const firstDayVal = useBudgetAccountRows
                  ? mRow.budgetAccountFirstDayDkk
                  : mRow.firstDayBalanceDkk;
                const midVal = useBudgetAccountRows
                  ? mRow.budgetAccountMidMonthDkk
                  : mRow.midMonthBalanceDkk;
                const endVal = useBudgetAccountRows
                  ? mRow.budgetAccountEndDkk
                  : mRow.saldoIAltDkk;
                const creditFloor = -summary.creditLimitDkk;
                const cellTone =
                  minVal < creditFloor - 0.005
                    ? 'bg-[#FFF1F2]/80 dark:bg-[#3B111C]/45 text-[#BE123C] dark:text-[#FB7185] font-semibold'
                    : (!useBudgetAccountRows && mRow.intraMonthWarning !== 'none') ||
                      (workspace.annualPlan.targetReserveDkk > 0 &&
                        minVal < workspace.annualPlan.targetReserveDkk)
                    ? 'bg-[#FFFBEB]/80 dark:bg-[#38230A]/45 text-[#B45309] dark:text-[#FBBF24] font-medium'
                    : 'text-[#475569] dark:text-[#94A3B8]';
                const stageLabel = getPaymentTimingShortLabel(minStage, language);
                return (
                  <td
                    key={mRow.monthIndex}
                    title={`${monthFulls[mRow.monthIndex]} · ${t(
                      language,
                      'intraMonthLowestLabel'
                    )} (${stageLabel}): ${formatMoney(minVal, currency, {
                      eurRate,
                    })} · ${da ? '1. bankdag' : '1st day'}: ${formatMoney(
                      firstDayVal,
                      currency,
                      { eurRate }
                    )} · ${da ? '15. i md.' : '15th'}: ${formatMoney(midVal, currency, {
                      eurRate,
                    })} · Ultimo: ${formatMoney(endVal, currency, {
                      eurRate,
                    })}`}
                    className={`px-2 py-2 text-right tabular whitespace-nowrap ${cellTone}`}
                  >
                    {formatGridCellNumber(minVal, currency, eurRate)}
                  </td>
                );
              })}
              {(() => {
                const yearMinVal = useBudgetAccountRows
                  ? summary.budgetAccountMinBalanceDkk
                  : summary.intraMonthMinBalanceDkk;
                const yearMinMonthIdx = useBudgetAccountRows
                  ? summary.budgetAccountLowestMonthIndex
                  : summary.intraMonthLowestMonthIndex;
                const yearMinStage = useBudgetAccountRows
                  ? summary.budgetAccountLowestStage
                  : summary.intraMonthLowestStage;
                const creditFloor = -summary.creditLimitDkk;
                return (
                  <td
                    title={`${t(language, 'intraMonthLowestLabel')} (${
                      monthFulls[yearMinMonthIdx] ?? monthFulls[0]
                    } · ${getPaymentTimingShortLabel(yearMinStage, language)}): ${formatMoney(
                      yearMinVal,
                      currency,
                      { eurRate }
                    )}`}
                    className={`sticky right-0 z-10 px-4 py-2 text-right font-semibold tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B] ${
                      yearMinVal < creditFloor - 0.005
                        ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#BE123C] dark:text-[#FB7185]'
                        : (!useBudgetAccountRows && summary.hasLiquidityWarning) ||
                          (workspace.annualPlan.targetReserveDkk > 0 &&
                            yearMinVal < workspace.annualPlan.targetReserveDkk)
                        ? 'bg-[#FFFBEB] dark:bg-[#38230A]/55 text-[#B45309] dark:text-[#FBBF24]'
                        : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]'
                    }`}
                  >
                    <div className="text-[9.5px] font-medium opacity-75 leading-tight">
                      {da ? 'Årets lavpunkt' : 'Year low'}
                    </div>
                    <div>{formatMoney(yearMinVal, currency, { eurRate })}</div>
                  </td>
                );
              })()}
            </tr>

            {/* Dedicated Disposable Salary Row ("Tilbage på lønkonto / Disponibel konto") */}
            {summary.totalIncomeDkk > 0 && (
              <tr className="bg-[#F8FAFC]/80 dark:bg-[#0F172A]/80 border-t-2 border-[#E2E8F0] dark:border-[#1E293B] font-semibold">
                <td className="sticky left-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2.5 text-[#0F172A] dark:text-[#F1F5F9] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="text-[12.5px] font-semibold">
                    {t(language, 'rowDisposableSalary')}
                  </div>
                  <div className="text-[10.5px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                    {useBudgetAccountRows
                      ? da
                        ? 'Indtægter i alt − Fast overførsel til budgetkonto · Til dagligt forbrug'
                        : 'Total income − Fixed transfer to budget account · For daily spending'
                      : da
                      ? `Indtægter i alt − anbefalet fast overførsel (${formattedFixedTransferShort}/md.)`
                      : `Total income − recommended fixed transfer (${formattedFixedTransferShort}/mo)`}
                  </div>
                </td>
                {summary.months.map((mRow) => {
                  const dispVal = useBudgetAccountRows
                    ? mRow.disposableSalaryDkk
                    : mRow.projectedDisposableSalaryDkk;
                  const cellTone =
                    dispVal < 0
                      ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#BE123C] dark:text-[#FB7185]'
                      : 'text-[#059669] dark:text-[#34D399]';
                  return (
                    <td
                      key={mRow.monthIndex}
                      title={`${monthFulls[mRow.monthIndex]} · ${t(
                        language,
                        'rowDisposableSalary'
                      )}: ${formatMoney(dispVal, currency, { eurRate })}`}
                      className={`px-2 py-2.5 text-right tabular text-[12px] whitespace-nowrap ${cellTone}`}
                    >
                      {formatGridCellNumber(dispVal, currency, eurRate)}
                    </td>
                  );
                })}
                {(() => {
                  const annualDisp = useBudgetAccountRows
                    ? summary.actualDisposableSalaryAnnualDkk
                    : summary.projectedDisposableSalaryAnnualDkk;
                  const avgDisp = useBudgetAccountRows
                    ? summary.actualDisposableSalaryMonthlyAvgDkk
                    : summary.projectedDisposableSalaryMonthlyAvgDkk;
                  return (
                    <td
                      className={`sticky right-0 z-10 px-4 py-2 text-right font-semibold tabular whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B] ${
                        annualDisp < 0
                          ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#BE123C] dark:text-[#FB7185]'
                          : 'bg-[#ECFDF5]/80 dark:bg-[#052E23]/50 text-[#059669] dark:text-[#34D399]'
                      }`}
                    >
                      <div>{formatMoney(annualDisp, currency, { eurRate })}</div>
                      <div className="text-[10px] font-normal text-[#475569] dark:text-[#94A3B8]">
                        {formatMoney(avgDisp, currency, { eurRate })}/{da ? 'md.' : 'mo'}
                      </div>
                    </td>
                  );
                })()}
              </tr>
            )}

            {showVatTax && (
              <tr className="bg-[#FFFFFF] dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B] text-[11.5px]">
                <td className="sticky left-0 z-10 bg-[#FFFFFF] dark:bg-[#111827] px-4 py-2 text-[#475569] dark:text-[#94A3B8] border-r border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="font-medium text-[#4338CA] dark:text-[#93A8E8]">
                    {t(language, 'rowNetVatSummary')}
                  </div>
                  <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                    {language === 'da'
                      ? 'Salgsmoms − Købsmoms (+ skyldig / − til gode)'
                      : 'Output VAT − Input VAT (+ payable / − receivable)'}
                  </div>
                </td>
                {summary.months.map((mRow) => (
                  <td
                    key={mRow.monthIndex}
                    className="px-2 py-2 text-right tabular text-[#475569] dark:text-[#94A3B8] whitespace-nowrap"
                  >
                    {formatGridCellNumber(mRow.netVatDkk, currency, eurRate, {
                      signed: true,
                    })}
                  </td>
                ))}
                <td className="sticky right-0 z-10 bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-2 text-right font-semibold tabular text-[#4338CA] dark:text-[#93A8E8] whitespace-nowrap border-l border-[#E2E8F0] dark:border-[#1E293B]">
                  {formatMoney(summary.totalNetVatDkk, currency, {
                    eurRate,
                    signed: true,
                  })}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Subtle footer switch back to Simplified overview */}
      <div className="no-print px-5 py-2.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
        <span className="tabular">
          {incomeItemCount}{' '}
          {da
            ? incomeItemCount === 1
              ? 'indtægtspost'
              : 'indtægtsposter'
            : incomeItemCount === 1
            ? 'income line'
            : 'income lines'}{' '}
          · {expenseItemCount}{' '}
          {da
            ? expenseItemCount === 1
              ? 'udgiftspost'
              : 'udgiftsposter'
            : expenseItemCount === 1
            ? 'expense line'
            : 'expense lines'}
          {syncedSubCount > 0 && (
            <>
              {' · '}
              {da
                ? `${syncedSubCount} ${
                    syncedSubCount === 1 ? 'aktivt abonnement' : 'aktive abonnementer'
                  }`
                : `${syncedSubCount} active ${
                    syncedSubCount === 1 ? 'subscription' : 'subscriptions'
                  }`}
            </>
          )}
          {syncedLedgerCount > 0 && (
            <>
              {' · '}
              {da
                ? `${syncedLedgerCount} fra posteringer`
                : `${syncedLedgerCount} from ledger`}
            </>
          )}
        </span>
        <button
          type="button"
          onClick={() => onChangeViewMode('simplified')}
          className="inline-flex items-center gap-1 font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#111C28] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3 h-3 shrink-0" />
          <span>{t(language, 'matrixSwitchSimplified')}</span>
        </button>
      </div>
    </div>
  );
};
