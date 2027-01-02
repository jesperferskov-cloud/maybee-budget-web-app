import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Blocks,
  Check,
  CheckCircle2,
  LayoutGrid,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AnnualBudgetLineItem,
  BuilderStep,
  CurrencyCode,
  LanguageCode,
  SavingsGoal,
  WorkspaceDataset,
} from '../types/budget';
import {
  computeWorkspaceAnnualSummary,
  getDefaultAnnualBasis,
  getLineItemMonthlyValues,
} from '../utils/annualCalculations';
import { isVatAndTaxEnabled, round2 } from '../utils/calculations';
import { convertFromDkk, convertToDkk, formatMoney } from '../utils/format';
import { getMonthFullNames, getMonthShortNames, t } from '../utils/i18n';
import { SavingsGoalsWidget } from './widgets/SavingsGoalsWidget';
import { TransferAdvisorWidget } from './widgets/TransferAdvisorWidget';
import { SignedBalanceInput } from './SignedBalanceInput';

interface BudgetBuilderFlowProps {
  workspace: WorkspaceDataset;
  step: BuilderStep;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  step1BackLabel?: string;
  onBackFromStep1: () => void;
  onChangeStep: (step: BuilderStep) => void;
  onSaveAnnualItem: (item: Omit<AnnualBudgetLineItem, 'id'>, editingId?: string) => void;
  onDeleteAnnualItem: (itemId: string) => void;
  onUpdateOpeningBalance: (newOpeningDkk: number) => void;
  onUpdateCreditLimit?: (newCreditLimitDkk: number) => void;
  onUpdateTargetReserve: (newTargetReserveDkk: number) => void;
  onApplySuggestedTransfer: (monthlyTransferDkk: number, resetOpeningBalance?: boolean) => void;
  onApplySuggestedOpeningBalance: (newOpeningDkk: number, resetTransfers?: boolean) => void;
  onResetTransfers: () => void;
  onUpdateGoalField: (
    goalId: string,
    field: 'currentDkk' | 'targetDkk' | 'monthlyContributionDkk',
    valueDkk: number
  ) => void;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onDeleteGoal: (goalId: string) => void;
  onFinishToFullWorkspace: () => void;
}

interface PresetItem {
  titleDa: string;
  titleEn: string;
  categoryDa: string;
  categoryEn: string;
  defaultFreq?: 'monthly' | 'quarterly';
}

const PERSONAL_INCOME_PRESETS: PresetItem[] = [
  { titleDa: 'Løn efter skat', titleEn: 'Net salary', categoryDa: 'Lønindkomst', categoryEn: 'Salary' },
  { titleDa: 'SU', titleEn: 'Student grant (SU)', categoryDa: 'SU & Uddannelse', categoryEn: 'Student grant' },
  { titleDa: 'Fritidsjob', titleEn: 'Part-time job', categoryDa: 'Lønindkomst', categoryEn: 'Salary' },
  { titleDa: 'Boligstøtte', titleEn: 'Housing benefit', categoryDa: 'Tilskud', categoryEn: 'Benefits' },
  { titleDa: 'Pension', titleEn: 'Pension', categoryDa: 'Pension', categoryEn: 'Pension' },
];

const BUSINESS_INCOME_PRESETS: PresetItem[] = [
  { titleDa: 'Fakturering / Omsætning', titleEn: 'Client billing', categoryDa: 'Omsætning / Fakturering', categoryEn: 'Revenue / Consulting' },
  { titleDa: 'Fast aftale / Retainer', titleEn: 'Monthly retainer', categoryDa: 'Abonnementsindtægt', categoryEn: 'Recurring Revenue' },
  { titleDa: 'Rådgivning', titleEn: 'Consulting', categoryDa: 'Rådgivning', categoryEn: 'Consulting' },
];

const PERSONAL_EXPENSE_PRESETS: PresetItem[] = [
  { titleDa: 'Husleje / Bolig', titleEn: 'Rent / Housing', categoryDa: 'Bolig & Forbrug', categoryEn: 'Housing & Utilities' },
  { titleDa: 'Mad & Dagligvarer', titleEn: 'Food & Groceries', categoryDa: 'Dagligvarer', categoryEn: 'Groceries' },
  { titleDa: 'Transport', titleEn: 'Transport', categoryDa: 'Transport', categoryEn: 'Transport' },
  { titleDa: 'Mobil & Internet', titleEn: 'Mobile & Internet', categoryDa: 'Bolig & Forbrug', categoryEn: 'Housing & Utilities' },
  { titleDa: 'Forsikring', titleEn: 'Insurance', categoryDa: 'Forsikring & A-kasse', categoryEn: 'Insurance & Union', defaultFreq: 'quarterly' },
  { titleDa: 'Fritid', titleEn: 'Leisure', categoryDa: 'Fritid & Øvrigt', categoryEn: 'Leisure & Misc' },
];

const BUSINESS_EXPENSE_PRESETS: PresetItem[] = [
  { titleDa: 'Kontor & Drift', titleEn: 'Office & Operations', categoryDa: 'Kontorplads & Drift', categoryEn: 'Office & Operations' },
  { titleDa: 'Software & SaaS', titleEn: 'Software & SaaS', categoryDa: 'Software & SaaS', categoryEn: 'Software & SaaS' },
  { titleDa: 'Revisor & Regnskab', titleEn: 'Accounting', categoryDa: 'Revisor & Regnskab', categoryEn: 'Accounting & Bookkeeping', defaultFreq: 'quarterly' },
  { titleDa: 'Forsikring', titleEn: 'Business Insurance', categoryDa: 'Forsikring', categoryEn: 'Insurance', defaultFreq: 'quarterly' },
  { titleDa: 'Mobil & Internet', titleEn: 'Phone & Internet', categoryDa: 'Kontorplads & Drift', categoryEn: 'Office & Operations' },
  { titleDa: 'Transport & Kørsel', titleEn: 'Travel & Transport', categoryDa: 'Udstyr & Kørsel', categoryEn: 'Equipment & Travel' },
];

const QUICK_SAVINGS_PRESETS = [
  { nameDa: 'Nødopsparing', nameEn: 'Emergency buffer', targetDkk: 15000, monthlyDkk: 1000 },
  { nameDa: 'Sommerferie', nameEn: 'Summer holiday', targetDkk: 10000, monthlyDkk: 850 },
  { nameDa: 'Indskud til bolig', nameEn: 'Apartment deposit', targetDkk: 30000, monthlyDkk: 1500 },
  { nameDa: 'Ny computer / telefon', nameEn: 'New laptop / phone', targetDkk: 8000, monthlyDkk: 700 },
];

type SimpleExpenseFreq = 'monthly' | 'quarterly' | 'biannual' | 'custom_months';

function formatCompactStrip(
  amountDkk: number,
  currency: CurrencyCode,
  eurRate: number
): string {
  const converted = Math.round(convertFromDkk(amountDkk, currency, eurRate));
  const absVal = Math.abs(converted);
  const sign = converted < 0 ? '−' : '';
  const locale = currency === 'DKK' ? 'da-DK' : 'en-US';
  return `${sign}${absVal.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export const BudgetBuilderFlow: React.FC<BudgetBuilderFlowProps> = ({
  workspace,
  step,
  language,
  currency,
  eurRate,
  step1BackLabel,
  onBackFromStep1,
  onChangeStep,
  onSaveAnnualItem,
  onDeleteAnnualItem,
  onUpdateOpeningBalance,
  onUpdateCreditLimit,
  onUpdateTargetReserve,
  onApplySuggestedTransfer,
  onApplySuggestedOpeningBalance,
  onResetTransfers,
  onUpdateGoalField,
  onAddGoal,
  onDeleteGoal,
  onFinishToFullWorkspace,
}) => {
  const da = language === 'da';
  const isPersonal = workspace.mode === 'personal';
  const showVatTax = isVatAndTaxEnabled(workspace);
  const basis = getDefaultAnnualBasis(workspace);
  const monthShorts = getMonthShortNames(language);
  const monthFulls = getMonthFullNames(language);

  const summary = useMemo(
    () => computeWorkspaceAnnualSummary(workspace, basis),
    [workspace, basis]
  );

  const incomeItems = useMemo(
    () => workspace.annualPlan.items.filter((i) => i.type === 'income'),
    [workspace.annualPlan.items]
  );

  const expenseItems = useMemo(
    () => workspace.annualPlan.items.filter((i) => i.type === 'expense'),
    [workspace.annualPlan.items]
  );

  const avgMonthlyIncomeDkk = round2(summary.totalIncomeDkk / 12);
  const avgMonthlyExpenseDkk = round2(summary.totalBudgetExpenseDkk / 12);
  const avgMonthlyLeftoverDkk = round2(avgMonthlyIncomeDkk - avgMonthlyExpenseDkk);

  // Step 1 — Income Form State (supports adding & editing existing items)
  const [editingIncId, setEditingIncId] = useState<string | null>(null);
  const [incTitle, setIncTitle] = useState('');
  const [incCategory, setIncCategory] = useState('');
  const [incAmount, setIncAmount] = useState('');
  const [incFreq, setIncFreq] = useState<'monthly' | 'custom_months'>('monthly');
  const [incSelectedMonths, setIncSelectedMonths] = useState<boolean[]>(() =>
    new Array<boolean>(12).fill(true)
  );
  const [incError, setIncError] = useState<string | null>(null);

  // Opening balance & optional credit limit draft synced cleanly to workspace
  const [draftOpeningDkk, setDraftOpeningDkk] = useState<number>(
    workspace.annualPlan.openingBalanceDkk
  );
  const [draftCreditLimitDkk, setDraftCreditLimitDkk] = useState<number>(
    Math.max(0, workspace.annualPlan.creditLimitDkk ?? 0)
  );
  const [openingSavedFlash, setOpeningSavedFlash] = useState(false);

  useEffect(() => {
    setDraftOpeningDkk(workspace.annualPlan.openingBalanceDkk);
  }, [workspace.id, workspace.annualPlan.openingBalanceDkk]);

  useEffect(() => {
    setDraftCreditLimitDkk(Math.max(0, workspace.annualPlan.creditLimitDkk ?? 0));
  }, [workspace.id, workspace.annualPlan.creditLimitDkk]);

  // Step 2 — Expense Form State (supports adding & editing existing items)
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expFreq, setExpFreq] = useState<SimpleExpenseFreq>('monthly');
  const [expSelectedMonths, setExpSelectedMonths] = useState<boolean[]>(() =>
    new Array<boolean>(12).fill(true)
  );
  const [expError, setExpError] = useState<string | null>(null);

  // Step 3 — Optional savings block toggle (expanded by default if goals exist)
  const [showSavingsBlock, setShowSavingsBlock] = useState<boolean>(
    () => workspace.savingsGoals.length > 0
  );

  useEffect(() => {
    if (workspace.savingsGoals.length > 0) {
      setShowSavingsBlock(true);
    }
  }, [workspace.savingsGoals.length]);

  const fmt = (val: number, opts?: { signed?: boolean; decimals?: number }) =>
    formatMoney(val, currency, { eurRate, ...opts });

  const incomePresets = isPersonal ? PERSONAL_INCOME_PRESETS : BUSINESS_INCOME_PRESETS;
  const expensePresets = isPersonal ? PERSONAL_EXPENSE_PRESETS : BUSINESS_EXPENSE_PRESETS;

  const commitOpeningBalance = (explicitDkk?: number) => {
    const targetDkk = round2(explicitDkk ?? draftOpeningDkk);
    if (Math.abs(targetDkk - workspace.annualPlan.openingBalanceDkk) >= 0.01) {
      onUpdateOpeningBalance(targetDkk);
      setOpeningSavedFlash(true);
      window.setTimeout(() => setOpeningSavedFlash(false), 1600);
    }
  };

  const commitCreditLimit = (explicitDkk?: number) => {
    const targetDkk = Math.max(0, round2(explicitDkk ?? draftCreditLimitDkk));
    const current = Math.max(0, workspace.annualPlan.creditLimitDkk ?? 0);
    if (onUpdateCreditLimit && Math.abs(targetDkk - current) >= 0.01) {
      onUpdateCreditLimit(targetDkk);
      setOpeningSavedFlash(true);
      window.setTimeout(() => setOpeningSavedFlash(false), 1600);
    }
  };

  const handleGoBack = () => {
    if (step === 1) {
      commitOpeningBalance();
      onBackFromStep1();
      return;
    }
    if (step === 2) {
      onChangeStep(1);
      return;
    }
    onChangeStep(2);
  };

  const resetIncomeForm = () => {
    setEditingIncId(null);
    setIncTitle('');
    setIncCategory('');
    setIncAmount('');
    setIncFreq('monthly');
    setIncSelectedMonths(new Array<boolean>(12).fill(true));
    setIncError(null);
  };

  const handleStartEditIncome = (item: AnnualBudgetLineItem) => {
    const activeFlags = item.monthlyAmountsDkk.map((v) => v > 0);
    const firstNonZero = item.monthlyAmountsDkk.find((v) => v > 0) ?? 0;
    const displayVal = round2(convertFromDkk(firstNonZero, currency, eurRate));
    setEditingIncId(item.id);
    setIncTitle(item.title);
    setIncCategory(item.category);
    setIncAmount(displayVal > 0 ? String(displayVal) : '');
    setIncFreq(activeFlags.every(Boolean) ? 'monthly' : 'custom_months');
    setIncSelectedMonths(activeFlags.some(Boolean) ? activeFlags : new Array<boolean>(12).fill(true));
    setIncError(null);
  };

  const handleSelectIncomePreset = (preset: PresetItem) => {
    setIncTitle(da ? preset.titleDa : preset.titleEn);
    setIncCategory(da ? preset.categoryDa : preset.categoryEn);
    setIncError(null);
  };

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = incTitle.trim();
    const parsed = parseFloat(incAmount.replace(/\s/g, '').replace(',', '.'));
    if (!trimmedTitle) {
      setIncError(
        da
          ? 'Skriv hvad indtægten er (f.eks. Løn efter skat eller SU).'
          : 'Enter an income name (e.g. Net salary).'
      );
      return;
    }
    if (Number.isNaN(parsed) || parsed <= 0) {
      setIncError(da ? 'Indtast et beløb større end 0.' : 'Enter an amount greater than 0.');
      return;
    }

    const amountDkk = round2(convertToDkk(parsed, currency, eurRate));
    const monthlyAmounts = new Array<number>(12).fill(0);
    if (incFreq === 'monthly') {
      monthlyAmounts.fill(amountDkk);
    } else {
      const hasAny = incSelectedMonths.some(Boolean);
      if (!hasAny) {
        setIncError(da ? 'Vælg mindst én måned.' : 'Select at least one month.');
        return;
      }
      for (let m = 0; m < 12; m++) {
        if (incSelectedMonths[m]) monthlyAmounts[m] = amountDkk;
      }
    }

    const existing = editingIncId ? incomeItems.find((i) => i.id === editingIncId) : undefined;
    const activeCount = monthlyAmounts.filter((v) => v > 0).length;
    onSaveAnnualItem(
      {
        title: trimmedTitle,
        category: incCategory.trim() || existing?.category || (da ? 'Lønindkomst' : 'Income'),
        type: 'income',
        amountInputMode: existing?.amountInputMode ?? (showVatTax ? 'net' : 'gross'),
        vatRateCode: existing?.vatRateCode ?? (showVatTax ? '25' : '0'),
        taxTag: existing?.taxTag ?? (showVatTax ? 'taxable_revenue' : 'personal_income'),
        frequency:
          activeCount === 12
            ? 'monthly'
            : activeCount === 1
            ? 'one_time'
            : 'custom_months',
        paymentTiming: existing?.paymentTiming ?? 'last_banking_day',
        notes: existing?.notes ?? '',
        monthlyAmountsDkk: monthlyAmounts,
      },
      editingIncId ?? undefined
    );

    resetIncomeForm();
  };

  const resetExpenseForm = () => {
    setEditingExpId(null);
    setExpTitle('');
    setExpCategory('');
    setExpAmount('');
    setExpFreq('monthly');
    setExpSelectedMonths(new Array<boolean>(12).fill(true));
    setExpError(null);
  };

  const handleStartEditExpense = (item: AnnualBudgetLineItem) => {
    const activeFlags = item.monthlyAmountsDkk.map((v) => v > 0);
    const activeIndices = activeFlags
      .map((flag, idx) => (flag ? idx : -1))
      .filter((idx) => idx >= 0);
    const firstNonZero = item.monthlyAmountsDkk.find((v) => v > 0) ?? 0;
    const displayVal = round2(convertFromDkk(firstNonZero, currency, eurRate));

    setEditingExpId(item.id);
    setExpTitle(item.title);
    setExpCategory(item.category);
    setExpAmount(displayVal > 0 ? String(displayVal) : '');

    if (activeIndices.length === 12) {
      setExpFreq('monthly');
    } else if (
      activeIndices.length === 4 &&
      activeIndices.every((idx, i) => idx === [0, 3, 6, 9][i])
    ) {
      setExpFreq('quarterly');
    } else if (
      activeIndices.length === 2 &&
      activeIndices[0] === 0 &&
      activeIndices[1] === 6
    ) {
      setExpFreq('biannual');
    } else {
      setExpFreq('custom_months');
    }

    setExpSelectedMonths(activeFlags.some(Boolean) ? activeFlags : new Array<boolean>(12).fill(true));
    setExpError(null);
  };

  const handleSelectExpensePreset = (preset: PresetItem) => {
    setExpTitle(da ? preset.titleDa : preset.titleEn);
    setExpCategory(da ? preset.categoryDa : preset.categoryEn);
    if (preset.defaultFreq === 'quarterly') {
      setExpFreq('quarterly');
      setExpSelectedMonths(
        Array.from({ length: 12 }, (_, idx) => idx === 0 || idx === 3 || idx === 6 || idx === 9)
      );
    } else {
      setExpFreq('monthly');
      setExpSelectedMonths(new Array<boolean>(12).fill(true));
    }
    setExpError(null);
  };

  const handleSelectExpenseFreq = (nextFreq: SimpleExpenseFreq) => {
    setExpFreq(nextFreq);
    if (nextFreq === 'monthly') {
      setExpSelectedMonths(new Array<boolean>(12).fill(true));
    } else if (nextFreq === 'quarterly') {
      setExpSelectedMonths(
        Array.from({ length: 12 }, (_, idx) => idx === 0 || idx === 3 || idx === 6 || idx === 9)
      );
    } else if (nextFreq === 'biannual') {
      setExpSelectedMonths(Array.from({ length: 12 }, (_, idx) => idx === 0 || idx === 6));
    }
    setExpError(null);
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = expTitle.trim();
    const parsed = parseFloat(expAmount.replace(/\s/g, '').replace(',', '.'));
    if (!trimmedTitle) {
      setExpError(
        da ? 'Vælg en udgift eller skriv et navn.' : 'Select a preset or enter an expense name.'
      );
      return;
    }
    if (Number.isNaN(parsed) || parsed <= 0) {
      setExpError(da ? 'Indtast et beløb større end 0.' : 'Enter an amount greater than 0.');
      return;
    }

    const amountDkk = round2(convertToDkk(parsed, currency, eurRate));
    const monthlyAmounts = new Array<number>(12).fill(0);

    if (expFreq === 'monthly') {
      monthlyAmounts.fill(amountDkk);
    } else if (expFreq === 'quarterly') {
      [0, 3, 6, 9].forEach((idx) => {
        monthlyAmounts[idx] = amountDkk;
      });
    } else if (expFreq === 'biannual') {
      [0, 6].forEach((idx) => {
        monthlyAmounts[idx] = amountDkk;
      });
    } else {
      const hasAny = expSelectedMonths.some(Boolean);
      if (!hasAny) {
        setExpError(da ? 'Vælg mindst én måned.' : 'Select at least one month.');
        return;
      }
      for (let m = 0; m < 12; m++) {
        if (expSelectedMonths[m]) monthlyAmounts[m] = amountDkk;
      }
    }

    const existing = editingExpId ? expenseItems.find((i) => i.id === editingExpId) : undefined;
    const activeCount = monthlyAmounts.filter((v) => v > 0).length;
    onSaveAnnualItem(
      {
        title: trimmedTitle,
        category: expCategory.trim() || existing?.category || (da ? 'Faste udgifter' : 'Regular expenses'),
        type: 'expense',
        amountInputMode: existing?.amountInputMode ?? (showVatTax ? 'net' : 'gross'),
        vatRateCode: existing?.vatRateCode ?? (showVatTax ? '25' : '0'),
        taxTag: existing?.taxTag ?? (showVatTax ? 'operating_expense' : 'private_non_deductible'),
        frequency:
          activeCount === 12
            ? 'monthly'
            : activeCount === 1
            ? 'one_time'
            : 'custom_months',
        paymentTiming: existing?.paymentTiming ?? 'first_banking_day',
        notes: existing?.notes ?? '',
        monthlyAmountsDkk: monthlyAmounts,
      },
      editingExpId ?? undefined
    );

    resetExpenseForm();
  };

  const describeFrequency = (item: AnnualBudgetLineItem): string => {
    const activeMonths = item.monthlyAmountsDkk
      .map((val, idx) => (val > 0 ? idx : -1))
      .filter((idx) => idx >= 0);

    if (activeMonths.length === 12) {
      return da ? 'Hver måned' : 'Every month';
    }
    if (activeMonths.length === 4) {
      return da
        ? `Kvartalsvis (${activeMonths.map((m) => monthShorts[m]).join(', ')})`
        : `Quarterly (${activeMonths.map((m) => monthShorts[m]).join(', ')})`;
    }
    if (activeMonths.length === 2) {
      return da
        ? `Halvårlig (${activeMonths.map((m) => monthShorts[m]).join(', ')})`
        : `Bi-annual (${activeMonths.map((m) => monthShorts[m]).join(', ')})`;
    }
    if (activeMonths.length === 1) {
      return monthFulls[activeMonths[0]] ?? monthShorts[activeMonths[0]];
    }
    return `${activeMonths.length} ${da ? 'mdr.' : 'mo'}`;
  };

  const blockSteps: {
    id: BuilderStep;
    shortTitle: string;
    accentBar: string;
    metaText: string;
    hasData: boolean;
  }[] = [
    {
      id: 1,
      shortTitle: t(language, 'builderStep1Short'),
      accentBar: 'bg-[#157A5B]',
      metaText:
        incomeItems.length > 0
          ? `${incomeItems.length} ${da ? (incomeItems.length === 1 ? 'post' : 'poster') : incomeItems.length === 1 ? 'item' : 'items'} · ${fmt(avgMonthlyIncomeDkk, { decimals: 0 })}/${da ? 'md.' : 'mo'}`
          : da
          ? 'Klar til at tilføje'
          : 'Ready to add',
      hasData: incomeItems.length > 0,
    },
    {
      id: 2,
      shortTitle: t(language, 'builderStep2Short'),
      accentBar: 'bg-[#B42840]',
      metaText:
        expenseItems.length > 0
          ? `${expenseItems.length} ${da ? (expenseItems.length === 1 ? 'post' : 'poster') : expenseItems.length === 1 ? 'item' : 'items'} · ${fmt(avgMonthlyExpenseDkk, { decimals: 0 })}/${da ? 'md.' : 'mo'}`
          : da
          ? 'Faste & kvartalsvise'
          : 'Fixed & quarterly',
      hasData: expenseItems.length > 0,
    },
    {
      id: 3,
      shortTitle: t(language, 'builderStep3Short'),
      accentBar: 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120]',
      metaText:
        summary.deficitMonthsCount > 0
          ? da
            ? `${summary.deficitMonthsCount} mdr. i minus`
            : `${summary.deficitMonthsCount} mo below 0`
          : da
          ? 'Tjek balance & mål'
          : 'Check balance & goals',
      hasData: summary.deficitMonthsCount === 0 && (incomeItems.length > 0 || expenseItems.length > 0),
    },
  ];

  const resolvedStep1BackLabel = step1BackLabel ?? t(language, 'builderBack');

  return (
    <div className="no-print max-w-[1040px] mx-auto pb-8 flex flex-col gap-5">
      {/* Modular Budget-Module Navigation Header with persistent ← Tilbage */}
      <nav
        aria-label={da ? 'Budgetbygger moduler' : 'Budget builder modules'}
        className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-[#EDF1F5] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleGoBack}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8] shrink-0" />
              <span>{t(language, 'builderBack')}</span>
            </button>

            <span aria-hidden="true" className="h-4 w-px bg-[#E2E8F0] dark:bg-[#1E293B] shrink-0" />

            <div className="flex items-center gap-1.5 text-[12px] text-[#475569] dark:text-[#94A3B8] min-w-0">
              <Blocks className="w-3.5 h-3.5 text-[#172A3A] dark:text-[#F1F5F9] shrink-0" />
              <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                {workspace.workspaceName}
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155] hidden sm:inline">
                ·
              </span>
              <span className="text-[#64748B] dark:text-[#94A3B8] hidden sm:inline whitespace-nowrap">
                {da ? 'Byg ét modul ad gangen' : 'Build one module at a time'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (step === 1) commitOpeningBalance();
              onFinishToFullWorkspace();
            }}
            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#EDF1F5] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
            <span>{t(language, 'fullOverviewBtn')}</span>
          </button>
        </div>

        {/* 3 Connected Budget Modules Progress Strip */}
        <div className="p-3 sm:px-5 sm:py-3.5 bg-[#F8FAFC] dark:bg-[#0F172A] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {blockSteps.map((s) => {
            const isActive = step === s.id;
            const isCompleted = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (step === 1) commitOpeningBalance();
                  onChangeStep(s.id);
                }}
                aria-current={isActive ? 'step' : undefined}
                className={`text-left rounded-lg border overflow-hidden transition-colors ${
                  isActive
                    ? 'bg-[#FFFFFF] dark:bg-[#111827] border-[#172A3A] dark:border-[#94A3B8]'
                    : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                }`}
              >
                <div
                  className={`h-[3px] w-full ${
                    isActive || isCompleted ? s.accentBar : 'bg-[#E2E8F0] dark:bg-[#1E293B]'
                  }`}
                />
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className={`text-[12.5px] font-semibold truncate ${
                        isActive ? 'text-[#0F172A] dark:text-[#F1F5F9]' : 'text-[#334155] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {s.shortTitle}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate tabular">
                      {s.metaText}
                    </div>
                  </div>
                  {isCompleted && (
                    <span className="w-5 h-5 rounded-md bg-[#ECFDF5] dark:bg-[#052E23]/60 border border-[#A7F3D0] dark:border-[#14533E] text-[#157A5B] dark:text-[#34D399] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      {/* STEP 1 — Indtægtsmodul */}
      {step === 1 && (
        <section className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
          <div className="h-[3px] w-full bg-[#157A5B]" />
          <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-[#EDF1F5] dark:border-[#1E293B]">
            <div className="text-[12px] font-medium text-[#157A5B] dark:text-[#34D399]">
              {da ? 'Budgetmodul 1 af 3 · Indtægtsmodul' : 'Budget module 1 of 3 · Income module'}
            </div>
            <h1 className="mt-1.5 text-[21px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[#0F172A] dark:text-[#F1F5F9]">
              {t(language, 'builderStep1Title')}
            </h1>
            <p className="mt-1 text-[13.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed max-w-[620px]">
              {t(language, 'builderStep1Subtitle')}
            </p>
          </div>

          <div className="px-6 sm:px-8 py-6 flex flex-col gap-6">
            {/* Quick Income Presets */}
            <div>
              <div className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-2">
                {da
                  ? 'Vælg hurtigt (eller skriv din egen nedenfor)'
                  : 'Quick pick (or enter your own below)'}
              </div>
              <div className="flex flex-wrap gap-2">
                {incomePresets.map((preset) => {
                  const label = da ? preset.titleDa : preset.titleEn;
                  const selected = incTitle.trim().toLowerCase() === label.toLowerCase();
                  return (
                    <button
                      key={preset.titleDa}
                      type="button"
                      onClick={() => handleSelectIncomePreset(preset)}
                      className={`h-8 px-3 rounded-md border text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                        selected
                          ? 'border-[#157A5B] dark:border-[#34D399] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#0F172A] dark:text-[#F1F5F9]'
                          : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[#334155] dark:text-[#CBD5E1] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Focused Add/Edit Income Form */}
            <form onSubmit={handleAddIncome} className="flex flex-col gap-3.5">
              {editingIncId && (
                <div className="px-3.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da ? `Retter indtægt: ${incTitle}` : `Editing income: ${incTitle}`}
                  </span>
                  <button
                    type="button"
                    onClick={resetIncomeForm}
                    className="inline-flex items-center gap-1 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] font-medium whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{da ? 'Annullér rettelse' : 'Cancel edit'}</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="builder-inc-title"
                    className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da ? 'Hvor kommer pengene fra?' : 'Income source'}
                  </label>
                  <input
                    id="builder-inc-title"
                    type="text"
                    value={incTitle}
                    onChange={(e) => {
                      setIncTitle(e.target.value);
                      setIncError(null);
                    }}
                    placeholder={
                      da ? 'f.eks. Løn efter skat, SU, Pension' : 'e.g. Net salary, Student grant'
                    }
                    className="w-full h-10 px-3 text-[13.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="builder-inc-amount"
                    className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da
                      ? `Beløb (${currency === 'DKK' ? 'kr.' : 'EUR'})`
                      : `Amount (${currency})`}
                  </label>
                  <input
                    id="builder-inc-amount"
                    type="number"
                    min="0"
                    step="any"
                    value={incAmount}
                    onChange={(e) => {
                      setIncAmount(e.target.value);
                      setIncError(null);
                    }}
                    placeholder={da ? 'f.eks. 18500' : 'e.g. 2500'}
                    className="w-full h-10 px-3 text-[13.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] tabular"
                  />
                </div>

                <div className="sm:col-span-4 flex flex-col">
                  <span className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    {da ? 'Hvor ofte?' : 'How often?'}
                  </span>
                  <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md h-10">
                    <button
                      type="button"
                      onClick={() => setIncFreq('monthly')}
                      className={`flex-1 h-full px-2.5 rounded text-[12px] font-medium transition-colors whitespace-nowrap ${
                        incFreq === 'monthly'
                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                      }`}
                    >
                      {da ? 'Hver måned' : 'Every month'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIncFreq('custom_months')}
                      className={`flex-1 h-full px-2.5 rounded text-[12px] font-medium transition-colors whitespace-nowrap ${
                        incFreq === 'custom_months'
                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                      }`}
                    >
                      {da ? 'Valgte måneder' : 'Specific months'}
                    </button>
                  </div>
                </div>
              </div>

              {incFreq === 'custom_months' && (
                <div className="p-3.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8]">
                      {da
                        ? 'Vælg hvilke måneder indtægten kommer'
                        : 'Choose which months this income arrives'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIncSelectedMonths(new Array<boolean>(12).fill(true))}
                      className="text-[11.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8] hover:underline"
                    >
                      {da ? 'Vælg alle 12' : 'Select all 12'}
                    </button>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-12 gap-1.5">
                    {monthShorts.map((label, idx) => {
                      const active = incSelectedMonths[idx];
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() =>
                            setIncSelectedMonths((prev) =>
                              prev.map((v, i) => (i === idx ? !v : v))
                            )
                          }
                          className={`h-8 rounded border text-[11.5px] font-medium transition-colors ${
                            active
                              ? 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#172A3A] dark:border-[#94A3B8] text-[#FFFFFF]'
                              : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] text-[#64748B] dark:text-[#94A3B8] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {incError && (
                <p className="text-[12px] text-[#B42840] dark:text-[#FB7185]" role="alert">
                  {incError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="h-9 px-4 inline-flex items-center gap-1.5 rounded-md border border-emerald-200 dark:border-[#14533E] bg-emerald-50 dark:bg-[#052E23]/70 text-[12.5px] font-medium text-emerald-800 dark:text-[#34D399] hover:bg-emerald-100 dark:hover:bg-[#0B3D2E] hover:border-emerald-300 dark:hover:border-[#1F6E54] transition-colors whitespace-nowrap"
                >
                  {editingIncId ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-emerald-700" />
                  )}
                  <span>
                    {editingIncId
                      ? da
                        ? 'Gem ændring'
                        : 'Save change'
                      : da
                      ? 'Tilføj til indtægtsmodul'
                      : 'Add to income module'}
                  </span>
                </button>

                {editingIncId && (
                  <button
                    type="button"
                    onClick={resetIncomeForm}
                    className="h-9 px-3 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 whitespace-nowrap"
                  >
                    {t(language, 'cancel')}
                  </button>
                )}
              </div>
            </form>

            {/* Added Incomes List */}
            {incomeItems.length > 0 && (
              <div className="pt-5 border-t border-[#EDF1F5] dark:border-[#1E293B]">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <h2 className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {da ? 'Dine indtægter' : 'Your income'}
                  </h2>
                  <div className="text-[13px] text-[#475569] dark:text-[#94A3B8] tabular">
                    {da ? 'Gennemsnit pr. måned:' : 'Monthly average:'}{' '}
                    <strong className="font-semibold text-[#157A5B] dark:text-[#34D399]">
                      {fmt(avgMonthlyIncomeDkk)}/{da ? 'md.' : 'mo'}
                    </strong>
                    <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">
                      {fmt(summary.totalIncomeDkk)}/{da ? 'år' : 'yr'}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[#EDF1F5] dark:divide-[#1E293B] border-t border-b border-[#EDF1F5] dark:border-[#1E293B]">
                  {incomeItems.map((item) => {
                    const vals = getLineItemMonthlyValues(item, basis);
                    const avgPerMonth = vals.annualTotal / 12;
                    const isEditing = editingIncId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`py-2.5 flex items-center justify-between gap-3 text-[13px] ${
                          isEditing ? 'bg-[#F8FAFC] dark:bg-[#0F172A] -mx-2 px-2 rounded' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                            {describeFrequency(item)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 tabular">
                          <div className="text-right mr-1">
                            <div className="font-semibold text-[#157A5B] dark:text-[#34D399]">
                              {fmt(avgPerMonth)}/{da ? 'md.' : 'mo'}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              {fmt(vals.annualTotal)}/{da ? 'år' : 'yr'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleStartEditIncome(item)}
                            aria-label={`${da ? 'Redigér' : 'Edit'} ${item.title}`}
                            title={da ? 'Ret indtægt' : 'Edit income'}
                            className="w-8 h-8 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingIncId === item.id) resetIncomeForm();
                              onDeleteAnnualItem(item.id);
                            }}
                            aria-label={`${da ? 'Fjern' : 'Remove'} ${item.title}`}
                            className="w-8 h-8 inline-flex items-center justify-center rounded text-[#94A3B8] dark:text-[#64748B] hover:text-[#B42840] dark:hover:text-[#FDA4AF] hover:bg-[#FDF2F4] dark:hover:bg-[#4C1423]/70 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Current Budget Account Balance (- Deficit / + Surplus) */}
            <div className="pt-5 border-t border-[#EDF1F5] dark:border-[#1E293B]">
              <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="max-w-[540px]">
                    <label
                      htmlFor="builder-opening-balance"
                      className="block text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      {da
                        ? 'Nuværende saldo på budgetkonto (overskud eller underskud)'
                        : 'Current budget account balance (surplus or deficit)'}
                    </label>
                    <p className="mt-0.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                      {da
                        ? 'Skriv både plus (+) eller minus (−), f.eks. −2.500 kr. Et negativt beløb starter kontoen i underskud, mens et positivt beløb giver en startbuffer fra dag ét.'
                        : 'Enter either a positive (+) or negative (−) balance, e.g. −2,500. A negative balance starts the account in deficit, while a positive balance gives a starting cushion from day one.'}
                    </p>
                  </div>
                  {openingSavedFlash && (
                    <span className="text-[12px] font-medium text-[#157A5B] dark:text-[#34D399] inline-flex items-center gap-1 whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" />
                      {da ? 'Gemt i Startsaldo' : 'Saved to Starting balance'}
                    </span>
                  )}
                </div>

                <SignedBalanceInput
                  id="builder-opening-balance"
                  valueDkk={draftOpeningDkk}
                  currency={currency}
                  eurRate={eurRate}
                  language={language}
                  onDraftChangeDkk={setDraftOpeningDkk}
                  onCommitDkk={(nextDkk) => {
                    setDraftOpeningDkk(nextDkk);
                    commitOpeningBalance(nextDkk);
                  }}
                  showCreditLimit
                  creditLimitDkk={draftCreditLimitDkk}
                  onCreditLimitDraftChangeDkk={setDraftCreditLimitDkk}
                  onCreditLimitCommitDkk={(nextDkk) => {
                    setDraftCreditLimitDkk(nextDkk);
                    commitCreditLimit(nextDkk);
                  }}
                  showResultSummary
                />
              </div>
            </div>
          </div>

          {/* Step 1 Footer — Always includes clear ← Tilbage */}
          <div className="px-6 sm:px-8 py-4 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleGoBack}
              className="h-10 px-4 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{resolvedStep1BackLabel}</span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              {incomeItems.length > 0 ? (
                <>
                  <span className="text-[12.5px] text-[#475569] dark:text-[#94A3B8] tabular hidden sm:inline">
                    {da ? 'Indtægt klar:' : 'Income ready:'}{' '}
                    <strong className="font-semibold text-[#157A5B] dark:text-[#34D399]">
                      {fmt(avgMonthlyIncomeDkk)}/{da ? 'md.' : 'mo'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      commitOpeningBalance();
                      onChangeStep(2);
                    }}
                    className="h-10 px-5 inline-flex items-center gap-2 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[13px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                  >
                    <span>{t(language, 'builderNextToExpenses')}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    commitOpeningBalance();
                    onChangeStep(2);
                  }}
                  className="h-10 px-4 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12.5px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
                >
                  <span>
                    {da ? 'Fortsæt uden indtægt (kun udgiftskonto)' : 'Continue without income'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* STEP 2 — 12-Måneders Udgiftsmodul */}
      {step === 2 && (
        <section className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
          <div className="h-[3px] w-full bg-[#B42840]" />
          <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-[#EDF1F5] dark:border-[#1E293B] flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[540px]">
              <div className="text-[12px] font-medium text-[#B42840] dark:text-[#FB7185]">
                {da ? 'Budgetmodul 2 af 3 · Udgiftsmodul' : 'Budget module 2 of 3 · Expenses module'}
              </div>
              <h1 className="mt-1.5 text-[21px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[#0F172A] dark:text-[#F1F5F9]">
                {t(language, 'builderStep2Title')}
              </h1>
              <p className="mt-1 text-[13.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                {t(language, 'builderStep2Subtitle')}
              </p>
            </div>

            {/* Live plain-language summary */}
            <div className="px-4 py-3 rounded-lg bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] min-w-[260px]">
              <div className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                {t(language, 'plainLeftAfterFixedLabel')}
              </div>
              <div
                className={`mt-0.5 text-[20px] font-semibold tracking-[-0.02em] tabular ${
                  avgMonthlyLeftoverDkk >= 0 ? 'text-[#157A5B] dark:text-[#34D399]' : 'text-[#B42840] dark:text-[#FB7185]'
                }`}
              >
                {fmt(avgMonthlyLeftoverDkk)}/{da ? 'md.' : 'mo'}
              </div>
              <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                {da ? 'Indtægt' : 'Income'}:{' '}
                <span className="text-[#157A5B] dark:text-[#34D399] font-medium">
                  {fmt(avgMonthlyIncomeDkk, { decimals: 0 })}
                </span>{' '}
                · {da ? 'Udgifter' : 'Expenses'}:{' '}
                <span className="text-[#B42840] dark:text-[#FB7185] font-medium">
                  {fmt(avgMonthlyExpenseDkk, { decimals: 0 })}
                </span>
              </div>
            </div>
          </div>

          <div className="px-6 sm:px-8 py-6 flex flex-col gap-6">
            {/* Quick Beginner Expense Presets */}
            <div>
              <div className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-2">
                {da
                  ? 'Klik på en typisk udgift — eller indtast din egen'
                  : 'Click a common expense — or type your own'}
              </div>
              <div className="flex flex-wrap gap-2">
                {expensePresets.map((preset) => {
                  const label = da ? preset.titleDa : preset.titleEn;
                  const alreadyAdded = expenseItems.some(
                    (it) => it.title.trim().toLowerCase() === label.toLowerCase()
                  );
                  const selected = expTitle.trim().toLowerCase() === label.toLowerCase();
                  return (
                    <button
                      key={preset.titleDa}
                      type="button"
                      onClick={() => handleSelectExpensePreset(preset)}
                      className={`h-8 px-3 rounded-md border text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        selected
                          ? 'border-[#B42840] dark:border-[#FB7185] bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[#0F172A] dark:text-[#F1F5F9]'
                          : alreadyAdded
                          ? 'border-[#D1FAE5] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#157A5B] dark:text-[#34D399]'
                          : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[#334155] dark:text-[#CBD5E1] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                      }`}
                    >
                      {alreadyAdded && <Check className="w-3 h-3 shrink-0" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Add / Edit Expense Form */}
            <form onSubmit={handleAddExpense} className="flex flex-col gap-3.5">
              {editingExpId && (
                <div className="px-3.5 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da ? `Retter udgift: ${expTitle}` : `Editing expense: ${expTitle}`}
                  </span>
                  <button
                    type="button"
                    onClick={resetExpenseForm}
                    className="inline-flex items-center gap-1 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] font-medium whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{da ? 'Annullér rettelse' : 'Cancel edit'}</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="builder-exp-title"
                    className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da ? 'Udgift' : 'Expense'}
                  </label>
                  <input
                    id="builder-exp-title"
                    type="text"
                    value={expTitle}
                    onChange={(e) => {
                      setExpTitle(e.target.value);
                      setExpError(null);
                    }}
                    placeholder={da ? 'f.eks. Husleje / Bolig' : 'e.g. Rent / Housing'}
                    className="w-full h-10 px-3 text-[13.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="builder-exp-amount"
                    className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {expFreq === 'monthly'
                      ? da
                        ? `Beløb pr. md. (${currency === 'DKK' ? 'kr.' : 'EUR'})`
                        : `Amount / mo (${currency})`
                      : da
                      ? `Beløb pr. betaling (${currency === 'DKK' ? 'kr.' : 'EUR'})`
                      : `Amount per payment (${currency})`}
                  </label>
                  <input
                    id="builder-exp-amount"
                    type="number"
                    min="0"
                    step="any"
                    value={expAmount}
                    onChange={(e) => {
                      setExpAmount(e.target.value);
                      setExpError(null);
                    }}
                    placeholder={da ? 'f.eks. 6500' : 'e.g. 900'}
                    className="w-full h-10 px-3 text-[13.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] tabular"
                  />
                </div>

                <div className="sm:col-span-5 flex flex-col">
                  <span className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                    {da ? 'Hvor ofte betales den?' : 'Payment frequency'}
                  </span>
                  <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md h-10">
                    {(
                      [
                        { id: 'monthly', da: 'Hver md.', en: 'Monthly' },
                        { id: 'quarterly', da: 'Kvartal', en: 'Quarterly' },
                        { id: 'biannual', da: 'Halvår', en: 'Bi-annual' },
                        { id: 'custom_months', da: 'Valgte', en: 'Custom' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectExpenseFreq(opt.id)}
                        className={`flex-1 h-full px-2 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                          expFreq === opt.id
                            ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                            : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                        }`}
                      >
                        {da ? opt.da : opt.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {expFreq === 'custom_months' && (
                <div className="p-3.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-2">
                    {da
                      ? 'Vælg hvilke måneder regningen betales'
                      : 'Select the months this bill is paid'}
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-12 gap-1.5">
                    {monthShorts.map((label, idx) => {
                      const active = expSelectedMonths[idx];
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() =>
                            setExpSelectedMonths((prev) =>
                              prev.map((v, i) => (i === idx ? !v : v))
                            )
                          }
                          className={`h-8 rounded border text-[11.5px] font-medium transition-colors ${
                            active
                              ? 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#172A3A] dark:border-[#94A3B8] text-[#FFFFFF]'
                              : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] text-[#64748B] dark:text-[#94A3B8] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {expError && (
                <p className="text-[12px] text-[#B42840] dark:text-[#FB7185]" role="alert">
                  {expError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="h-9 px-4 inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-[#6B1D30] bg-rose-50 dark:bg-[#3B111C]/70 text-[12.5px] font-medium text-rose-800 dark:text-[#FB7185] hover:bg-rose-100 dark:hover:bg-[#4C1423] hover:border-rose-300 dark:hover:border-[#88243D] transition-colors whitespace-nowrap"
                >
                  {editingExpId ? (
                    <Check className="w-3.5 h-3.5 text-rose-700" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-rose-700" />
                  )}
                  <span>
                    {editingExpId
                      ? da
                        ? 'Gem ændring'
                        : 'Save change'
                      : da
                      ? 'Tilføj til udgiftsmodul'
                      : 'Add to expenses module'}
                  </span>
                </button>

                {editingExpId && (
                  <button
                    type="button"
                    onClick={resetExpenseForm}
                    className="h-9 px-3 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 whitespace-nowrap"
                  >
                    {t(language, 'cancel')}
                  </button>
                )}
              </div>
            </form>

            {/* Added Expenses List */}
            {expenseItems.length > 0 && (
              <div className="pt-5 border-t border-[#EDF1F5] dark:border-[#1E293B]">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <h2 className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? `Dine udgifter (${expenseItems.length})`
                      : `Your expenses (${expenseItems.length})`}
                  </h2>
                  <div className="text-[12.5px] text-[#64748B] dark:text-[#94A3B8] tabular">
                    {da ? 'Samlet pr. måned i snit:' : 'Monthly average:'}{' '}
                    <strong className="font-semibold text-[#B42840] dark:text-[#FB7185]">
                      {fmt(avgMonthlyExpenseDkk)}/{da ? 'md.' : 'mo'}
                    </strong>
                    <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {fmt(summary.totalBudgetExpenseDkk)}/{da ? 'år' : 'yr'}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[#EDF1F5] dark:divide-[#1E293B] border-t border-b border-[#EDF1F5] dark:border-[#1E293B]">
                  {expenseItems.map((item) => {
                    const vals = getLineItemMonthlyValues(item, basis);
                    const avgPerMonth = vals.annualTotal / 12;
                    const isEditing = editingExpId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`py-2.5 flex items-center justify-between gap-3 text-[13px] ${
                          isEditing ? 'bg-[#F8FAFC] dark:bg-[#0F172A] -mx-2 px-2 rounded' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                            {describeFrequency(item)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 tabular">
                          <div className="text-right mr-1">
                            <div className="font-semibold text-[#B42840] dark:text-[#FB7185]">
                              {fmt(avgPerMonth)}/{da ? 'md.' : 'mo'}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              {fmt(vals.annualTotal)}/{da ? 'år' : 'yr'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleStartEditExpense(item)}
                            aria-label={`${da ? 'Redigér' : 'Edit'} ${item.title}`}
                            title={da ? 'Ret udgift' : 'Edit expense'}
                            className="w-8 h-8 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingExpId === item.id) resetExpenseForm();
                              onDeleteAnnualItem(item.id);
                            }}
                            aria-label={`${da ? 'Fjern' : 'Remove'} ${item.title}`}
                            className="w-8 h-8 inline-flex items-center justify-center rounded text-[#94A3B8] dark:text-[#64748B] hover:text-[#B42840] dark:hover:text-[#FDA4AF] hover:bg-[#FDF2F4] dark:hover:bg-[#4C1423]/70 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Simplified 12-Month Preview (Synced live with 12-Month Matrix engine) */}
            <div className="pt-5 border-t border-[#EDF1F5] dark:border-[#1E293B]">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? 'Forhåndsvisning af 12-måneders budgetmatricen'
                      : 'Live 12-month budget matrix preview'}
                  </h2>
                  <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Opdateres i realtid — måneder under 0,00 kr. i slutsaldo markeres med blød rosa.'
                      : 'Updates in real time — months dipping below 0.00 are highlighted in soft rose.'}
                  </p>
                </div>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {da
                    ? 'Udgift · Tilbage i md. · Slutsaldo'
                    : 'Expense · Month net · Month-end'}
                </span>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="grid grid-cols-12 gap-1.5 min-w-[720px]">
                  {summary.months.map((mRow) => {
                    const monthNet = round2(mRow.incomeDkk - mRow.budgetExpenseDkk);
                    const endNegative = mRow.saldoIAltDkk < 0;
                    const isSpike =
                      avgMonthlyExpenseDkk > 0 &&
                      mRow.budgetExpenseDkk > avgMonthlyExpenseDkk * 1.15;
                    const barColor = endNegative
                      ? 'bg-[#B42840]'
                      : monthNet < 0 || isSpike
                      ? 'bg-[#D97706]'
                      : 'bg-[#157A5B]';

                    return (
                      <div
                        key={mRow.monthIndex}
                        title={`${monthFulls[mRow.monthIndex]} · ${
                          da ? 'Udgifter' : 'Expenses'
                        }: ${fmt(mRow.budgetExpenseDkk)} · ${t(
                          language,
                          'rowTilbageIMaaneden'
                        )}: ${fmt(monthNet, { signed: true })} · ${t(
                          language,
                          'plainMonthEndRemainingLabel'
                        )}: ${fmt(mRow.saldoIAltDkk)}`}
                        className={`rounded-md border overflow-hidden text-center ${
                          endNegative
                            ? 'border-[#FECDD3] dark:border-[#6B1D30] bg-[#FFF1F2]/70 dark:bg-[#3B111C]/45'
                            : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A]'
                        }`}
                      >
                        <div className={`h-[3px] w-full ${barColor}`} />
                        <div className="px-1 py-2">
                          <div className="text-[10.5px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                            {monthShorts[mRow.monthIndex]}
                          </div>
                          <div className="mt-1 text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular">
                            {formatCompactStrip(mRow.budgetExpenseDkk, currency, eurRate)}
                          </div>
                          <div
                            className={`mt-0.5 text-[10px] tabular ${
                              monthNet < 0 ? 'text-[#B42840] dark:text-[#FB7185]' : 'text-[#157A5B] dark:text-[#34D399]'
                            }`}
                          >
                            {monthNet >= 0 ? '+' : ''}
                            {formatCompactStrip(monthNet, currency, eurRate)}
                          </div>
                          <div
                            className={`mt-1 pt-1 border-t text-[10px] font-semibold tabular ${
                              endNegative
                                ? 'border-[#FECDD3] dark:border-[#6B1D30] text-[#B42840] dark:text-[#FB7185]'
                                : 'border-[#E2E8F0] dark:border-[#1E293B] text-[#334155] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {formatCompactStrip(mRow.saldoIAltDkk, currency, eurRate)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Step 2 Footer */}
          <div className="px-6 sm:px-8 py-4 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onChangeStep(1)}
              className="h-10 px-4 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{t(language, 'builderBack')}</span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[12.5px] text-[#475569] dark:text-[#94A3B8] tabular hidden sm:inline">
                {t(language, 'plainLeftAfterFixedLabel')}:{' '}
                <strong
                  className={
                    avgMonthlyLeftoverDkk >= 0
                      ? 'font-semibold text-[#157A5B] dark:text-[#34D399]'
                      : 'font-semibold text-[#B42840] dark:text-[#FB7185]'
                  }
                >
                  {fmt(avgMonthlyLeftoverDkk)}/{da ? 'md.' : 'mo'}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onChangeStep(3)}
                className="h-10 px-5 inline-flex items-center gap-2 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[13px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
              >
                <span>{t(language, 'builderNextToBalance')}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STEP 3 — Saldo- & Overførselsmodul + Opsparingsmodul */}
      {step === 3 && (
        <div className="flex flex-col gap-5">
          {/* Saldo- & Overførselsmodul */}
          <section className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
            <div className="h-[3px] w-full bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120]" />
            <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-[#EDF1F5] dark:border-[#1E293B] flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[600px]">
                <div className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  {da
                    ? 'Budgetmodul 3 af 3 · Saldo- & Overførselsmodul'
                    : 'Budget module 3 of 3 · Balance & Transfer module'}
                </div>
                <h1 className="mt-1.5 text-[21px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[#0F172A] dark:text-[#F1F5F9]">
                  {t(language, 'builderStep3Title')}
                </h1>
                <p className="mt-1 text-[13.5px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  {t(language, 'builderStep3Subtitle')}
                </p>
              </div>

              <div
                className={`px-4 py-2.5 rounded-lg border text-[12.5px] flex items-center gap-2.5 ${
                  summary.deficitMonthsCount > 0 || summary.intraMonthMinBalanceDkk < 0
                    ? 'bg-[#FFF1F2] dark:bg-[#3B111C]/55 border-[#FECDD3] dark:border-[#6B1D30] text-[#B42840] dark:text-[#FB7185]'
                    : 'bg-[#ECFDF5] dark:bg-[#052E23]/60 border-[#A7F3D0] dark:border-[#14533E] text-[#157A5B] dark:text-[#34D399]'
                }`}
              >
                {summary.deficitMonthsCount > 0 || summary.intraMonthMinBalanceDkk < 0 ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <div>
                  <div className="font-semibold">
                    {summary.deficitMonthsCount > 0
                      ? da
                        ? `${summary.deficitMonthsCount} ${
                            summary.deficitMonthsCount === 1 ? 'måned går' : 'måneder går'
                          } i minus`
                        : `${summary.deficitMonthsCount} ${
                            summary.deficitMonthsCount === 1 ? 'month dips' : 'months dip'
                          } below zero`
                      : summary.intraMonthMinBalanceDkk < 0
                      ? da
                        ? 'Kortvarigt minus midt i måneden'
                        : 'Short dip during the month'
                      : da
                      ? 'Hele året hænger sammen'
                      : 'The whole year stays positive'}
                  </div>
                  <div className="text-[11.5px] opacity-90 tabular">
                    {t(language, 'plainMonthEndRemainingLabel')} ({monthShorts[11]}):{' '}
                    <strong>{fmt(summary.yearEndBalanceDkk)}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Balance & Transfer Advisor (plain beginner mode) */}
            <TransferAdvisorWidget
              workspace={workspace}
              language={language}
              currency={currency}
              eurRate={eurRate}
              plainBeginnerMode
              onApplySuggestedTransfer={onApplySuggestedTransfer}
              onApplySuggestedOpeningBalance={onApplySuggestedOpeningBalance}
              onResetTransfers={onResetTransfers}
              onUpdateOpeningBalance={onUpdateOpeningBalance}
              onUpdateTargetReserve={onUpdateTargetReserve}
            />
          </section>

          {/* Optional Modular Savings Module ("Opsparingsmodul") */}
          <section className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden">
            <div className="h-[3px] w-full bg-[#1A6B62]" />
            <div className="px-6 sm:px-8 py-5 border-b border-[#EDF1F5] dark:border-[#1E293B] flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11.5px] font-medium text-[#1A6B62] dark:text-[#34D399]">
                  {da ? 'Valgfrit budgetmodul · Opsparingsmodul' : 'Optional module · Savings module'}
                </div>
                <h2 className="mt-0.5 text-[16px] font-semibold tracking-[-0.015em] text-[#0F172A] dark:text-[#F1F5F9]">
                  {da ? 'Vil du også tilføje et opsparingsmodul?' : 'Want to add a savings module too?'}
                </h2>
                <p className="mt-1 text-[13px] text-[#475569] dark:text-[#94A3B8]">
                  {da
                    ? 'Læg et fast beløb til side hver måned mod f.eks. nødopsparing eller ferie — eller spring det over nu.'
                    : 'Set a fixed amount aside each month for an emergency buffer or holiday — or skip for now.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowSavingsBlock((prev) => !prev)}
                className="h-8 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap shrink-0"
              >
                {showSavingsBlock
                  ? da
                    ? 'Skjul opsparingsmodul'
                    : 'Hide savings module'
                  : da
                  ? '+ Tilføj opsparingsmodul'
                  : '+ Add savings module'}
              </button>
            </div>

            {showSavingsBlock && (
              <div className="px-6 sm:px-8 py-5">
                {workspace.savingsGoals.length === 0 && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    {QUICK_SAVINGS_PRESETS.map((goal) => {
                      const name = da ? goal.nameDa : goal.nameEn;
                      return (
                        <button
                          key={goal.nameDa}
                          type="button"
                          onClick={() =>
                            onAddGoal({
                              name,
                              accountType: da ? 'Opsparingskonto' : 'Savings account',
                              currentDkk: 0,
                              targetDkk: goal.targetDkk,
                              monthlyContributionDkk: goal.monthlyDkk,
                            })
                          }
                          className="h-8 px-3 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:border-[#172A3A] dark:hover:border-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3 text-[#157A5B] dark:text-[#34D399]" />
                          <span>{name}</span>
                          <span className="text-[#64748B] dark:text-[#94A3B8] tabular">
                            ({fmt(goal.targetDkk, { decimals: 0 })})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <SavingsGoalsWidget
                  workspace={workspace}
                  language={language}
                  currency={currency}
                  eurRate={eurRate}
                  onUpdateGoalField={onUpdateGoalField}
                  onAddGoal={onAddGoal}
                  onDeleteGoal={onDeleteGoal}
                />
              </div>
            )}

            {/* Step 3 Footer with clear Back + quick edit jumps */}
            <div className="px-6 sm:px-8 py-4 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeStep(2)}
                  className="h-10 px-4 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>{t(language, 'builderBack')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeStep(1)}
                  className="h-9 px-3 rounded-md text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#EDF1F5] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
                >
                  {da ? 'Ret indtægter' : 'Edit income'}
                </button>
              </div>

              <button
                type="button"
                onClick={onFinishToFullWorkspace}
                className="h-10 px-5 inline-flex items-center gap-2 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[13px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{t(language, 'builderFinishBtn')}</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
