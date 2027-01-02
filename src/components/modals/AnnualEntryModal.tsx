import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarRange, Check, RotateCcw, X } from 'lucide-react';
import {
  AmountInputMode,
  AnnualBudgetLineItem,
  BudgetItemFrequency,
  CurrencyCode,
  LanguageCode,
  PaymentTiming,
  TaxTag,
  VatRateCode,
  WorkspaceDataset,
} from '../../types/budget';
import { resolveItemPaymentTiming } from '../../utils/annualCalculations';
import { computeVatBreakdown, isVatAndTaxEnabled, round2 } from '../../utils/calculations';
import { convertFromDkk, convertToDkk, formatMoney } from '../../utils/format';
import {
  ALL_PAYMENT_TIMINGS,
  ALL_TAX_TAGS,
  ALL_VAT_RATES,
  getAmountModeLabel,
  getMonthFullNames,
  getMonthShortNames,
  getPaymentTimingLabel,
  getTaxTagLabel,
  getVatRateLabel,
  t,
} from '../../utils/i18n';

export type EntryEditorKind = 'income' | 'expense' | 'savings';

interface AnnualEntryModalProps {
  isOpen: boolean;
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  initialType: EntryEditorKind;
  editingItem?: AnnualBudgetLineItem | null;
  onClose: () => void;
  onSave: (item: Omit<AnnualBudgetLineItem, 'id'>, editingId?: string) => void;
}

const DEFAULT_INCOME_CATEGORIES_DA = [
  'Lønindkomst',
  'Omsætning / Fakturering',
  'Abonnementsindtægt',
  'Rådgivning',
  'Udbytte & Renter',
  'Øvrige indtægter',
];

const DEFAULT_INCOME_CATEGORIES_EN = [
  'Salary',
  'Revenue / Consulting',
  'Recurring Revenue',
  'Dividends & Interest',
  'Other Income',
];

const DEFAULT_SAVINGS_CATEGORIES_DA = [
  'Opsparing',
  'Månedsopsparing',
  'Nødfond / Buffer',
  'Aktiesparekonto',
  'Pension',
  'Ferieopsparing',
];

const DEFAULT_SAVINGS_CATEGORIES_EN = [
  'Savings',
  'Monthly Savings',
  'Emergency Fund',
  'Investment Account',
  'Pension',
  'Holiday Savings',
];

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

function detectIsSavingsItem(
  item: AnnualBudgetLineItem,
  workspace: WorkspaceDataset
): boolean {
  if (item.type === 'income') return false;
  if (typeof item.isSavings === 'boolean') return item.isSavings;
  const normCat = item.category.trim().toLowerCase();
  const savingsCatNames = new Set(
    workspace.budgets
      .filter((b) => b.group === 'savings')
      .map((b) => b.name.trim().toLowerCase())
  );
  if (normCat && savingsCatNames.has(normCat)) return true;
  const combined = `${normCat} ${item.title.trim().toLowerCase()}`;
  return SAVINGS_KEYWORDS.some((kw) => combined.includes(kw));
}

function getDefaultTaxTag(
  kind: EntryEditorKind,
  workspace: WorkspaceDataset
): TaxTag {
  if (!isVatAndTaxEnabled(workspace)) {
    return kind === 'income' ? 'personal_income' : 'private_non_deductible';
  }
  if (kind === 'income') return 'taxable_revenue';
  if (kind === 'savings') return 'tax_reserve';
  return 'operating_expense';
}

function getDefaultVatRate(
  kind: EntryEditorKind,
  workspace: WorkspaceDataset
): VatRateCode {
  if (kind === 'savings') return '0';
  return isVatAndTaxEnabled(workspace) ? '25' : '0';
}

function getDefaultAmountMode(workspace: WorkspaceDataset): AmountInputMode {
  return isVatAndTaxEnabled(workspace) ? 'net' : 'gross';
}

/**
 * Parses Danish & English numeric input cleanly:
 * - "2.500" -> 2500
 * - "12.500,75" -> 12500.75
 * - "2500,50" -> 2500.5
 * - "2500.50" -> 2500.5
 * - "" -> null
 */
function parseFlexibleNumber(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\u00A0/g, '')
    .replace(/\s+/g, '')
    .replace(/(kr\.?|dkk|eur|€)$/i, '')
    .replace(/[^0-9,.-]/g, '');

  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized = cleaned;
  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    if (lastComma > lastDot) {
      // Danish style: 12.500,50
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // English style: 12,500.50
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    if (commaCount > 1) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(',', '.');
    }
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    if (dotCount > 1 || /^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      // Danish thousands grouping: 2.500 or 1.250.000
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number.parseFloat(normalized);
  if (Number.isNaN(parsed) || !Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return round2(parsed);
}

function formatEditableNumber(value: number, language: LanguageCode): string {
  if (!value || Math.abs(value) < 0.005) return '';
  const hasDecimals = Math.abs(value - Math.round(value)) > 0.004;
  return new Intl.NumberFormat(language === 'da' ? 'da-DK' : 'en-GB', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
    useGrouping: true,
  }).format(value);
}

function inferFrequencyFromMonthly(monthlyAmountsDkk: number[]): BudgetItemFrequency {
  const active = monthlyAmountsDkk.filter((v) => v > 0.005);
  if (active.length === 1) return 'one_time';
  if (active.length === 12) {
    const first = active[0];
    const allEqual = active.every((v) => Math.abs(v - first) <= 0.01);
    return allEqual ? 'monthly' : 'custom_months';
  }
  return 'custom_months';
}

export const AnnualEntryModal: React.FC<AnnualEntryModalProps> = ({
  isOpen,
  workspace,
  language,
  currency,
  eurRate,
  initialType,
  editingItem,
  onClose,
  onSave,
}) => {
  const da = language === 'da';
  const showVatTax = isVatAndTaxEnabled(workspace);
  const monthShorts = getMonthShortNames(language);
  const monthFulls = getMonthFullNames(language);

  const [entryKind, setEntryKind] = useState<EntryEditorKind>(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [amountInputMode, setAmountInputMode] = useState<AmountInputMode>('gross');
  const [vatRateCode, setVatRateCode] = useState<VatRateCode>('0');
  const [taxTag, setTaxTag] = useState<TaxTag>('private_non_deductible');
  const [paymentTiming, setPaymentTiming] = useState<PaymentTiming>('first_banking_day');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Range applicator controls (months 0..11 => displayed as 1..12 / Jan..Dec)
  const [rangeStart, setRangeStart] = useState<number>(0);
  const [rangeEnd, setRangeEnd] = useState<number>(11);
  const [rangeAmountInput, setRangeAmountInput] = useState<string>('');
  const [appliedNote, setAppliedNote] = useState<string | null>(null);

  // 12-month inline editable strings (in active display currency)
  const [monthlyInputs, setMonthlyInputs] = useState<string[]>(
    () => new Array<string>(12).fill('')
  );

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const categorySuggestions = useMemo(() => {
    const set = new Set<string>();
    if (entryKind === 'income') {
      for (const item of workspace.annualPlan.items) {
        if (item.type === 'income' && item.category.trim()) {
          set.add(item.category.trim());
        }
      }
      const defaults = da
        ? DEFAULT_INCOME_CATEGORIES_DA
        : DEFAULT_INCOME_CATEGORIES_EN;
      for (const d of defaults) set.add(d);
    } else if (entryKind === 'savings') {
      for (const b of workspace.budgets) {
        if (b.group === 'savings' && b.name.trim()) set.add(b.name.trim());
      }
      for (const item of workspace.annualPlan.items) {
        if (detectIsSavingsItem(item, workspace) && item.category.trim()) {
          set.add(item.category.trim());
        }
      }
      const defaults = da
        ? DEFAULT_SAVINGS_CATEGORIES_DA
        : DEFAULT_SAVINGS_CATEGORIES_EN;
      for (const d of defaults) set.add(d);
    } else {
      for (const item of workspace.annualPlan.items) {
        if (
          item.type === 'expense' &&
          !detectIsSavingsItem(item, workspace) &&
          item.category.trim()
        ) {
          set.add(item.category.trim());
        }
      }
      for (const b of workspace.budgets) {
        if (b.group !== 'savings' && b.name.trim()) set.add(b.name.trim());
      }
    }
    return Array.from(set);
  }, [workspace, entryKind, da]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setAppliedNote(null);

    if (editingItem) {
      const detectedKind: EntryEditorKind =
        editingItem.type === 'income'
          ? 'income'
          : detectIsSavingsItem(editingItem, workspace)
            ? 'savings'
            : 'expense';

      setEntryKind(detectedKind);
      setTitle(editingItem.title);
      setCategory(editingItem.category);
      setAmountInputMode(editingItem.amountInputMode);
      setVatRateCode(editingItem.vatRateCode);
      setTaxTag(editingItem.taxTag);
      setPaymentTiming(resolveItemPaymentTiming(editingItem));
      setNotes(editingItem.notes);

      const displayStrings = Array.from({ length: 12 }, (_, mIdx) => {
        const dkk = editingItem.monthlyAmountsDkk[mIdx] ?? 0;
        const converted = round2(convertFromDkk(dkk, currency, eurRate));
        return formatEditableNumber(converted, language);
      });
      setMonthlyInputs(displayStrings);

      // Initialize range selector to active span (or 1..12) and prefill range amount with first non-zero value
      const activeIndices = editingItem.monthlyAmountsDkk
        .map((v, idx) => (v > 0.005 ? idx : -1))
        .filter((idx) => idx >= 0);

      if (activeIndices.length > 0) {
        setRangeStart(activeIndices[0]);
        setRangeEnd(activeIndices[activeIndices.length - 1]);
        const firstVal = round2(
          convertFromDkk(
            editingItem.monthlyAmountsDkk[activeIndices[0]],
            currency,
            eurRate
          )
        );
        setRangeAmountInput(formatEditableNumber(firstVal, language));
      } else {
        setRangeStart(0);
        setRangeEnd(11);
        setRangeAmountInput('');
      }
    } else {
      setEntryKind(initialType);
      setTitle('');
      const defaultCat =
        initialType === 'income'
          ? da
            ? DEFAULT_INCOME_CATEGORIES_DA[0]
            : DEFAULT_INCOME_CATEGORIES_EN[0]
          : initialType === 'savings'
            ? workspace.budgets.find((b) => b.group === 'savings')?.name ??
              (da ? DEFAULT_SAVINGS_CATEGORIES_DA[0] : DEFAULT_SAVINGS_CATEGORIES_EN[0])
            : workspace.budgets.find((b) => b.group !== 'savings')?.name ??
              workspace.budgets[0]?.name ??
              (da ? 'Faste udgifter' : 'Fixed Expenses');
      setCategory(defaultCat);
      setAmountInputMode(getDefaultAmountMode(workspace));
      setVatRateCode(getDefaultVatRate(initialType, workspace));
      setTaxTag(getDefaultTaxTag(initialType, workspace));
      setPaymentTiming(
        initialType === 'income' ? 'last_banking_day' : 'first_banking_day'
      );
      setNotes('');
      setRangeStart(0);
      setRangeEnd(11);
      setRangeAmountInput('');
      setMonthlyInputs(new Array<string>(12).fill(''));
    }
  }, [isOpen, editingItem, initialType, workspace, currency, eurRate, language, da]);

  if (!isOpen) return null;

  const effectiveVatCode: VatRateCode =
    showVatTax && entryKind !== 'savings' ? vatRateCode : '0';
  const effectiveInputMode: AmountInputMode =
    showVatTax && entryKind !== 'savings' ? amountInputMode : 'gross';

  // Live parsed DKK array for all 12 months
  const monthlyDkk: number[] = monthlyInputs.map((raw) => {
    const val = parseFlexibleNumber(raw);
    if (val === null || val <= 0) return 0;
    return round2(convertToDkk(val, currency, eurRate));
  });

  const activeMonthCount = monthlyDkk.filter((v) => v > 0.005).length;
  const annualEnteredDkk = round2(monthlyDkk.reduce((sum, v) => sum + v, 0));
  const annualBreakdown = computeVatBreakdown(
    annualEnteredDkk,
    effectiveInputMode,
    effectiveVatCode
  );
  const annualDisplayDkk = showVatTax
    ? annualBreakdown.netDkk
    : annualBreakdown.grossDkk;
  const avgMonthlyDisplayDkk = round2(annualDisplayDkk / 12);

  const normalizedRangeStart = Math.min(rangeStart, rangeEnd);
  const normalizedRangeEnd = Math.max(rangeStart, rangeEnd);
  const rangeMonthCount = normalizedRangeEnd - normalizedRangeStart + 1;

  const handleKindChange = (nextKind: EntryEditorKind) => {
    setEntryKind(nextKind);
    setErrorMsg(null);
    if (nextKind === 'savings') {
      setVatRateCode('0');
    } else if (showVatTax && vatRateCode === '0' && !editingItem) {
      setVatRateCode('25');
    }
    if (!editingItem) {
      setTaxTag(getDefaultTaxTag(nextKind, workspace));
      setPaymentTiming(
        nextKind === 'income' ? 'last_banking_day' : 'first_banking_day'
      );
      const nextDefaultCat =
        nextKind === 'income'
          ? da
            ? DEFAULT_INCOME_CATEGORIES_DA[0]
            : DEFAULT_INCOME_CATEGORIES_EN[0]
          : nextKind === 'savings'
            ? workspace.budgets.find((b) => b.group === 'savings')?.name ??
              (da ? DEFAULT_SAVINGS_CATEGORIES_DA[0] : DEFAULT_SAVINGS_CATEGORIES_EN[0])
            : workspace.budgets.find((b) => b.group !== 'savings')?.name ??
              workspace.budgets[0]?.name ??
              (da ? 'Faste udgifter' : 'Fixed Expenses');
      setCategory(nextDefaultCat);
    } else if (
      nextKind === 'savings' &&
      !SAVINGS_KEYWORDS.some((kw) => category.toLowerCase().includes(kw))
    ) {
      // Keep user's category, as isSavings: true handles classification cleanly
    }
  };

  const applyAmountToIndices = (indices: number[], feedbackLabel: string) => {
    setErrorMsg(null);
    const trimmed = rangeAmountInput.trim();
    const parsed = trimmed === '' ? null : parseFlexibleNumber(trimmed);
    if (parsed === null) {
      setErrorMsg(
        da
          ? 'Indtast et gyldigt beløb i feltet ovenfor (f.eks. 2.500 eller 0 for at nulstille).'
          : 'Enter a valid amount above (e.g. 2,500 or 0 to clear).'
      );
      return;
    }

    const formatted = formatEditableNumber(parsed, language);
    const indexSet = new Set(indices);
    setMonthlyInputs((prev) =>
      prev.map((val, idx) => (indexSet.has(idx) ? formatted : val))
    );
    setRangeAmountInput(parsed > 0 ? formatted : '0');
    setAppliedNote(feedbackLabel);
  };

  const handleApplyToRange = () => {
    const indices: number[] = [];
    for (let m = normalizedRangeStart; m <= normalizedRangeEnd; m++) {
      indices.push(m);
    }
    const label =
      normalizedRangeStart === normalizedRangeEnd
        ? da
          ? `Opdaterede ${normalizedRangeStart + 1}. ${monthShorts[normalizedRangeStart]}`
          : `Updated ${normalizedRangeStart + 1} · ${monthShorts[normalizedRangeStart]}`
        : da
          ? `Opdaterede ${rangeMonthCount} mdr. (${normalizedRangeStart + 1}. ${monthShorts[normalizedRangeStart]}–${normalizedRangeEnd + 1}. ${monthShorts[normalizedRangeEnd]})`
          : `Updated ${rangeMonthCount} mo (${normalizedRangeStart + 1} ${monthShorts[normalizedRangeStart]}–${normalizedRangeEnd + 1} ${monthShorts[normalizedRangeEnd]})`;

    applyAmountToIndices(indices, label);
  };

  const handleApplyToAll12 = () => {
    setRangeStart(0);
    setRangeEnd(11);
    const allIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    applyAmountToIndices(
      allIndices,
      da ? 'Sat for alle 12 mdr. (1–12)' : 'Applied to all 12 mo (1–12)'
    );
  };

  const handleApplyPreset = (
    indices: number[],
    presetLabel: string,
    timingOverride?: PaymentTiming
  ) => {
    setErrorMsg(null);
    const parsed = parseFlexibleNumber(rangeAmountInput);
    const fallbackFromGrid =
      parsed !== null && parsed > 0
        ? parsed
        : (() => {
            for (const raw of monthlyInputs) {
              const v = parseFlexibleNumber(raw);
              if (v !== null && v > 0) return v;
            }
            return null;
          })();

    if (fallbackFromGrid === null || fallbackFromGrid <= 0) {
      setErrorMsg(
        da
          ? 'Angiv et beløb før du anvender en hurtig fordeling.'
          : 'Enter an amount before applying a quick schedule.'
      );
      return;
    }

    const formatted = formatEditableNumber(fallbackFromGrid, language);
    const idxSet = new Set(indices);
    setMonthlyInputs(
      Array.from({ length: 12 }, (_, idx) => (idxSet.has(idx) ? formatted : ''))
    );
    setRangeAmountInput(formatted);
    if (timingOverride) setPaymentTiming(timingOverride);
    setAppliedNote(presetLabel);
  };

  const handleClearAllMonths = () => {
    setMonthlyInputs(new Array<string>(12).fill(''));
    setAppliedNote(da ? 'Alle 12 måneder nulstillet' : 'All 12 months cleared');
    setErrorMsg(null);
  };

  const handleMonthCellChange = (monthIdx: number, value: string) => {
    setMonthlyInputs((prev) =>
      prev.map((v, idx) => (idx === monthIdx ? value : v))
    );
    if (appliedNote) setAppliedNote(null);
    if (errorMsg) setErrorMsg(null);
  };

  const handleMonthCellBlur = (monthIdx: number) => {
    setMonthlyInputs((prev) =>
      prev.map((v, idx) => {
        if (idx !== monthIdx) return v;
        const parsed = parseFlexibleNumber(v);
        if (parsed === null || parsed <= 0) return '';
        return formatEditableNumber(parsed, language);
      })
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMsg(
        da
          ? 'Angiv venligst en titel på budgetposten.'
          : 'Please enter a line item title.'
      );
      return;
    }

    // Convenience: if user typed an amount in the range box without clicking "Anvend" and grid is still empty, apply it to the selected range automatically
    let finalMonthlyDkk = [...monthlyDkk];
    if (finalMonthlyDkk.every((v) => v <= 0.005)) {
      const rangeVal = parseFlexibleNumber(rangeAmountInput);
      if (rangeVal !== null && rangeVal > 0) {
        const rangeDkk = round2(convertToDkk(rangeVal, currency, eurRate));
        finalMonthlyDkk = finalMonthlyDkk.map((_, idx) =>
          idx >= normalizedRangeStart && idx <= normalizedRangeEnd ? rangeDkk : 0
        );
      }
    }

    const totalSum = finalMonthlyDkk.reduce((sum, v) => sum + v, 0);
    if (totalSum <= 0.005) {
      setErrorMsg(
        da
          ? 'Angiv mindst én måned med et beløb større end 0 (brug månedsintervallet eller de 12 felter).'
          : 'Set at least one month with an amount greater than 0 (use the range bar or the 12-month grid).'
      );
      return;
    }

    const resolvedType: 'income' | 'expense' =
      entryKind === 'income' ? 'income' : 'expense';
    const resolvedFrequency = inferFrequencyFromMonthly(finalMonthlyDkk);
    const defaultCatFallback =
      entryKind === 'income'
        ? da
          ? 'Indtægt'
          : 'Income'
        : entryKind === 'savings'
          ? da
            ? 'Opsparing'
            : 'Savings'
          : da
            ? 'Øvrige'
            : 'Other';

    onSave(
      {
        title: trimmedTitle,
        category: category.trim() || defaultCatFallback,
        type: resolvedType,
        isSavings: entryKind === 'savings',
        amountInputMode: effectiveInputMode,
        vatRateCode: effectiveVatCode,
        taxTag: showVatTax ? taxTag : getDefaultTaxTag(entryKind, workspace),
        frequency: resolvedFrequency,
        paymentTiming,
        notes: notes.trim(),
        monthlyAmountsDkk: finalMonthlyDkk,
      },
      editingItem?.id
    );
    onClose();
  };

  const summaryToneClass =
    entryKind === 'income'
      ? 'text-[#059669] dark:text-[#34D399]'
      : entryKind === 'savings'
        ? 'text-[#3A4C86] dark:text-[#93A8E8]'
        : 'text-[#0F172A] dark:text-[#F1F5F9]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 dark:bg-black/60 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="annual-entry-modal-title"
        className="w-full max-w-[680px] max-h-[92vh] flex flex-col bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between shrink-0 bg-[#FFFFFF] dark:bg-[#111827]">
          <div className="min-w-0">
            <h2
              id="annual-entry-modal-title"
              className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate"
            >
              {editingItem
                ? t(language, 'entryModalEditTitle')
                : t(language, 'entryModalAddTitle')}
            </h2>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
              {workspace.workspaceName} · {workspace.annualPlan.year} ·{' '}
              {da ? '12-måneders budgetpost' : '12-month budget line item'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(language, 'dismiss')}
            className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {errorMsg && (
              <div
                role="alert"
                className="px-3 py-2 rounded-md border border-[#FECDD3] dark:border-[#6B1D30] bg-[#FFF1F2] dark:bg-[#3B111C]/55 text-[12px] text-[#BE123C] dark:text-[#FB7185]"
              >
                {errorMsg}
              </div>
            )}

            {/* 1. Entry Type: Income / Expense / Savings */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleKindChange('income')}
                className={`h-9 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap ${
                  entryKind === 'income'
                    ? 'border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399]'
                    : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                }`}
              >
                {t(language, 'txIncome')}
              </button>
              <button
                type="button"
                onClick={() => handleKindChange('expense')}
                className={`h-9 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap ${
                  entryKind === 'expense'
                    ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                }`}
              >
                {t(language, 'txExpense')}
              </button>
              <button
                type="button"
                onClick={() => handleKindChange('savings')}
                className={`h-9 rounded-md border text-[12px] font-medium transition-colors whitespace-nowrap ${
                  entryKind === 'savings'
                    ? 'border-[#C7D2FE] dark:border-[#26355C] bg-[#EEF2FF] dark:bg-[#141D33] text-[#3730A3] dark:text-[#93A8E8]'
                    : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[#475569] dark:text-[#94A3B8] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                }`}
              >
                {t(language, 'txSavings')}
              </button>
            </div>

            {/* 2. Title & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="annual-entry-title"
                  className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                >
                  {t(language, 'entryTitleLabel')}
                </label>
                <input
                  id="annual-entry-title"
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t(language, 'entryTitlePlaceholder')}
                  className="w-full h-9 px-2.5 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                />
              </div>

              <div>
                <label
                  htmlFor="annual-entry-category"
                  className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                >
                  {t(language, 'entryCategoryLabel')}
                </label>
                <input
                  id="annual-entry-category"
                  list="annual-category-suggestions"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-9 px-2.5 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                />
                <datalist id="annual-category-suggestions">
                  {categorySuggestions.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* 3. Range & 12-Month Amount Applicator */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <CalendarRange className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8]" />
                  <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {da ? 'Anvend på månedsinterval' : 'Apply to month range'}
                  </span>
                </div>
                {appliedNote ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#059669] dark:text-[#34D399] tabular">
                    <Check className="w-3 h-3" />
                    {appliedNote}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                    {da
                      ? `Valgt interval: ${normalizedRangeStart + 1}. ${monthShorts[normalizedRangeStart]} – ${normalizedRangeEnd + 1}. ${monthShorts[normalizedRangeEnd]} (${rangeMonthCount} mdr.)`
                      : `Selected range: ${normalizedRangeStart + 1} ${monthShorts[normalizedRangeStart]} – ${normalizedRangeEnd + 1} ${monthShorts[normalizedRangeEnd]} (${rangeMonthCount} mo)`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="range-start-month"
                    className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da ? 'Fra måned' : 'Start month'}
                  </label>
                  <select
                    id="range-start-month"
                    value={rangeStart}
                    onChange={(e) => {
                      const nextStart = Number(e.target.value);
                      setRangeStart(nextStart);
                      if (nextStart > rangeEnd) {
                        setRangeEnd(nextStart);
                      }
                    }}
                    className="w-full h-9 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                  >
                    {monthShorts.map((short, idx) => (
                      <option key={short} value={idx}>
                        {idx + 1} · {monthFulls[idx]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="range-end-month"
                    className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da ? 'Til måned' : 'End month'}
                  </label>
                  <select
                    id="range-end-month"
                    value={rangeEnd}
                    onChange={(e) => {
                      const nextEnd = Number(e.target.value);
                      setRangeEnd(nextEnd);
                      if (nextEnd < rangeStart) {
                        setRangeStart(nextEnd);
                      }
                    }}
                    className="w-full h-9 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                  >
                    {monthShorts.map((short, idx) => (
                      <option key={short} value={idx}>
                        {idx + 1} · {monthFulls[idx]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-6">
                  <label
                    htmlFor="range-amount-input"
                    className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da ? `Beløb pr. måned (${currency})` : `Amount per month (${currency})`}
                  </label>
                  <input
                    id="range-amount-input"
                    type="text"
                    inputMode="decimal"
                    value={rangeAmountInput}
                    onChange={(e) => {
                      setRangeAmountInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyToRange();
                      }
                    }}
                    placeholder={currency === 'DKK' ? 'f.eks. 2.500' : 'e.g. 335'}
                    className="w-full h-9 px-2.5 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                  />
                </div>
              </div>

              {/* Action buttons for range & 12-month quick apply */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleApplyToRange}
                    className="h-8 px-3 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                  >
                    {da ? 'Anvend på interval' : 'Apply to range'}
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyToAll12}
                    className="h-8 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
                  >
                    {da ? 'Sæt for alle 12 mdr. (1–12)' : 'Set for all 12 mo (1–12)'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyPreset(
                        [2, 5, 8, 11],
                        da ? 'Sat som termin (Mar/Jun/Sep/Dec)' : 'Set to Termin (Mar/Jun/Sep/Dec)',
                        'last_banking_day'
                      )
                    }
                    className="h-7 px-2 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:border-[#CBD5E1] dark:hover:border-[#475569] whitespace-nowrap"
                  >
                    {t(language, 'presetTermin')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyPreset(
                        [0, 3, 6, 9],
                        da ? 'Sat kvartalsvis (Jan/Apr/Jul/Okt)' : 'Set quarterly (Jan/Apr/Jul/Oct)'
                      )
                    }
                    className="h-7 px-2 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:border-[#CBD5E1] dark:hover:border-[#475569] whitespace-nowrap"
                  >
                    {t(language, 'presetQuarterly')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyPreset(
                        [0, 6],
                        da ? 'Sat halvårligt (Jan/Jul)' : 'Set bi-annually (Jan/Jul)'
                      )
                    }
                    className="h-7 px-2 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:border-[#CBD5E1] dark:hover:border-[#475569] whitespace-nowrap"
                  >
                    {t(language, 'presetBiannual')}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAllMonths}
                    title={da ? 'Nulstil alle 12 måneder' : 'Clear all 12 months'}
                    className="h-7 px-2 inline-flex items-center gap-1 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#BE123C] dark:hover:text-[#FDA4AF] hover:border-[#FECDD3] dark:hover:border-[#88243D] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{da ? 'Nulstil' : 'Clear'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Compact 12-Month Inline Grid (1–12 / Jan–Dec) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {da ? 'Månedsbeløb (1–12)' : 'Monthly amounts (1–12)'}
                </span>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                  {da
                    ? `${activeMonthCount}/12 mdr. aktive · Justér enkelte måneder direkte`
                    : `${activeMonthCount}/12 mo active · Adjust individual months inline`}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {monthShorts.map((shortLabel, mIdx) => {
                  const isActive = monthlyDkk[mIdx] > 0.005;
                  const inSelectedRange =
                    mIdx >= normalizedRangeStart && mIdx <= normalizedRangeEnd;
                  return (
                    <div
                      key={shortLabel}
                      className={`rounded-md border px-2.5 py-1.5 transition-colors ${
                        isActive
                          ? 'border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827]'
                          : inSelectedRange
                            ? 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A]'
                            : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FAFBFD] dark:bg-[#0F172A]'
                      }`}
                    >
                      <label
                        htmlFor={`month-cell-${mIdx}`}
                        className="flex items-center justify-between text-[10.5px] mb-1"
                      >
                        <span
                          className={`font-medium tabular ${
                            isActive ? 'text-[#0F172A] dark:text-[#F1F5F9]' : 'text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        >
                          {mIdx + 1} · {shortLabel}
                        </span>
                        {inSelectedRange && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#94A3B8] dark:bg-[#475569]"
                            title={da ? 'Inden for valgt interval' : 'Within selected range'}
                          />
                        )}
                      </label>
                      <input
                        id={`month-cell-${mIdx}`}
                        type="text"
                        inputMode="decimal"
                        value={monthlyInputs[mIdx]}
                        onChange={(e) => handleMonthCellChange(mIdx, e.target.value)}
                        onBlur={() => handleMonthCellBlur(mIdx)}
                        placeholder="0"
                        aria-label={`${monthFulls[mIdx]} (${currency})`}
                        className={`w-full h-7 px-1.5 text-right text-[12.5px] tabular rounded border border-transparent bg-transparent focus:bg-[#FFFFFF] dark:focus:bg-[#111827] focus:border-[#0F172A] dark:focus:border-[#93A8E8] focus:outline-none ${
                          isActive
                            ? 'font-medium text-[#0F172A] dark:text-[#F1F5F9]'
                            : 'text-[#94A3B8] dark:text-[#64748B]'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. Danish VAT & Tax Settings (Business modes only, hidden for savings) */}
            {showVatTax && entryKind !== 'savings' && (
              <div className="pt-1 space-y-2.5 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <span className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1">
                      {t(language, 'txAmountInputMode')}
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-0.5 h-9 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md">
                      {(['net', 'gross'] as const).map((m) => {
                        const active = amountInputMode === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setAmountInputMode(m)}
                            className={`text-[11px] font-medium rounded transition-colors ${
                              active
                                ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                            }`}
                          >
                            {getAmountModeLabel(m, language)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="annual-entry-vat"
                      className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                    >
                      {t(language, 'txVatRate')}
                    </label>
                    <select
                      id="annual-entry-vat"
                      value={vatRateCode}
                      onChange={(e) => setVatRateCode(e.target.value as VatRateCode)}
                      className="w-full h-9 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      {ALL_VAT_RATES.map((rate) => (
                        <option key={rate} value={rate}>
                          {getVatRateLabel(rate, language)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="annual-entry-tax"
                      className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                    >
                      {t(language, 'txTaxTag')}
                    </label>
                    <select
                      id="annual-entry-tax"
                      value={taxTag}
                      onChange={(e) => setTaxTag(e.target.value as TaxTag)}
                      className="w-full h-9 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      {ALL_TAX_TAGS.map((tag) => (
                        <option key={tag} value={tag}>
                          {getTaxTagLabel(tag, language)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {annualEnteredDkk > 0 && (
                  <div className="px-3 py-2 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular">
                      <span>
                        {t(language, 'txPreviewNet')}:{' '}
                        <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                          {formatMoney(annualBreakdown.netDkk, currency, { eurRate })}
                        </strong>
                      </span>
                      <span>
                        {t(language, 'txPreviewVat')}:{' '}
                        <strong className="text-[#4338CA] dark:text-[#93A8E8]">
                          {formatMoney(annualBreakdown.vatDkk, currency, { eurRate })}
                        </strong>
                      </span>
                      <span>
                        {t(language, 'txPreviewGross')}:{' '}
                        <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                          {formatMoney(annualBreakdown.grossDkk, currency, { eurRate })}
                        </strong>
                      </span>
                    </div>
                    {vatRateCode === 'reverse_charge' && (
                      <span className="text-[#4338CA] dark:text-[#93A8E8] font-medium">
                        {t(language, 'txPreviewReverseNote')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 6. Payment Timing & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label
                  htmlFor="annual-entry-payment-timing"
                  className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                >
                  {t(language, 'entryPaymentTimingLabel')}
                </label>
                <select
                  id="annual-entry-payment-timing"
                  value={paymentTiming}
                  onChange={(e) => setPaymentTiming(e.target.value as PaymentTiming)}
                  className="w-full h-9 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                >
                  {ALL_PAYMENT_TIMINGS.map((timing) => (
                    <option key={timing} value={timing}>
                      {getPaymentTimingLabel(timing, language)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="annual-entry-notes"
                  className="block text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                >
                  {t(language, 'entryNotesLabel')}
                </label>
                <input
                  id="annual-entry-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t(language, 'entryNotesPlaceholder')}
                  className="w-full h-9 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                />
              </div>
            </div>
          </div>

          {/* Sticky Live Summary Bar + Footer Actions */}
          <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] shrink-0 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <div>
                <div className="text-[10.5px] uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8] font-medium">
                  {da ? 'Årligt beløb' : 'Annual total'}
                  {showVatTax && entryKind !== 'savings'
                    ? ` (${t(language, 'basisNet')})`
                    : ''}
                </div>
                <div className={`text-[15px] font-semibold tabular ${summaryToneClass}`}>
                  {entryKind === 'income' ? '+' : '−'}
                  {formatMoney(annualDisplayDkk, currency, { eurRate })}
                </div>
              </div>

              <div className="h-7 w-px bg-[#E2E8F0] dark:bg-[#1E293B] hidden sm:block" />

              <div>
                <div className="text-[10.5px] uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8] font-medium">
                  {da ? 'Gns./md.' : 'Avg./mo'}
                </div>
                <div className="text-[14px] font-semibold tabular text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatMoney(avgMonthlyDisplayDkk, currency, { eurRate })}
                  <span className="text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8] ml-0.5">
                    /{da ? 'md.' : 'mo'}
                  </span>
                </div>
              </div>

              <div className="h-7 w-px bg-[#E2E8F0] dark:bg-[#1E293B] hidden sm:block" />

              <div>
                <div className="text-[10.5px] uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8] font-medium">
                  {da ? 'Aktive mdr.' : 'Active mo'}
                </div>
                <div className="text-[14px] font-semibold tabular text-[#0F172A] dark:text-[#F1F5F9]">
                  {activeMonthCount}
                  <span className="text-[11px] font-normal text-[#64748B] dark:text-[#94A3B8]">/12</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <span>{t(language, 'builderBack')}</span>
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
              >
                {editingItem
                  ? t(language, 'entryUpdateBtn')
                  : t(language, 'entrySaveBtn')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
