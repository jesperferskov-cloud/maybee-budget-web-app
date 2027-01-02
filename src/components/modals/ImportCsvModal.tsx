import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  BudgetItemFrequency,
  CurrencyCode,
  LanguageCode,
  PaymentTiming,
  VatRateCode,
  WorkspaceDataset,
} from '../../types/budget';
import { computeVatBreakdown, isVatAndTaxEnabled } from '../../utils/calculations';
import {
  applyFrequencyToReviewRow,
  buildIsoDateForMonth,
  buildReviewTransactions,
  ColumnMapping,
  CsvAmountBasis,
  CsvPaymentFrequency,
  detectColumnMapping,
  formatCsvFrequencyNote,
  getDefaultBillingMonths,
  ImportedCsvLineItem,
  ParsedRawCsv,
  parseRawCsv,
  QUARTERLY_MONTH_PRESETS,
  ReviewCsvTransaction,
  SEMI_ANNUAL_MONTH_PRESETS,
  SingleMonthPlacementMode,
  tryParseCsvDate,
} from '../../utils/csv';
import { formatMoney, formatShortDate } from '../../utils/format';
import { downloadDemoBudgetCsv } from '../../data/demoBudget';
import {
  ALL_PAYMENT_TIMINGS,
  ALL_VAT_RATES,
  getMonthShortNames,
  getPaymentTimingShortLabel,
  getVatRateShortLabel,
} from '../../utils/i18n';

const ADD_CUSTOM_CATEGORY_VALUE = '__ADD_CUSTOM_CATEGORY__';
const MONTHLY_COLUMNS_SELECT_VALUE = '__MONTHLY_COLUMNS__';
const CUSTOM_MONTHS_OPTION_VALUE = '__CUSTOM_MONTHS__';

const STANDARD_FREQUENCIES: readonly Exclude<CsvPaymentFrequency, 'custom'>[] = [
  'monthly',
  'quarterly',
  'semi_annual',
  'annual',
];

interface CsvSelectOption {
  value: string;
  label: string;
}

interface CsvMappingSelectProps {
  id: string;
  value: string;
  options: CsvSelectOption[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

const CsvMappingSelect: React.FC<CsvMappingSelectProps> = ({
  id,
  value,
  options,
  isOpen,
  onToggle,
  onClose,
  onChange,
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selectedOption = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, onClose]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={onToggle}
        className={`w-full h-8 px-2.5 inline-flex items-center justify-between gap-2 rounded-md border text-[12px] text-left bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] transition-colors ${
          isOpen
            ? 'border-[#0F172A] dark:border-[#94A3B8] ring-1 ring-[#0F172A]/10 dark:ring-[#F1F5F9]/15'
            : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569]'
        }`}
      >
        <span className="truncate">{selectedOption?.label ?? ''}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0 transition-transform duration-150 motion-reduce:transition-none ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <ul
          role="listbox"
          aria-labelledby={id}
          className="absolute left-0 right-0 top-full mt-1 z-20 max-h-44 overflow-y-auto rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] py-1 shadow-md"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    onClose();
                  }}
                  className={`w-full px-2.5 py-1.5 text-left text-[12px] flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-[#F1F5F9] dark:bg-[#1E293B] font-medium text-[#0F172A] dark:text-[#F1F5F9]'
                      : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && <Check className="w-3.5 h-3.5 text-[#0F172A] dark:text-[#F1F5F9] shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

interface ImportCsvModalProps {
  isOpen: boolean;
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onClose: () => void;
  onLoadDemoBudget?: () => void;
  onImport: (
    items: ImportedCsvLineItem[],
    options: { syncToAnnualMatrix: boolean }
  ) => void;
}

export const ImportCsvModal: React.FC<ImportCsvModalProps> = ({
  isOpen,
  workspace,
  language,
  currency,
  eurRate,
  onClose,
  onLoadDemoBudget,
  onImport,
}) => {
  const da = language === 'da';
  const monthShort = getMonthShortNames(language);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<1 | 2>(1);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const [fileName, setFileName] = useState('');
  const [parsedCsv, setParsedCsv] = useState<ParsedRawCsv | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    dateIndex: -1,
    descriptionIndex: 0,
    amountMode: 'single',
    amountIndex: 1,
    monthlyColumnIndices: new Array<number | null>(12).fill(null),
    typeIndex: -1,
    vatRateIndex: -1,
    categoryIndex: -1,
    paymentDayIndex: -1,
    defaultPaymentTiming: 'first_banking_day',
  });

  // Single-month / undated placement controls
  const [placementMode, setPlacementMode] =
    useState<SingleMonthPlacementMode>('repeat_all');
  const [selectedMonths, setSelectedMonths] = useState<number[]>([
    new Date().getMonth(),
  ]);

  const [defaultVatApplicable, setDefaultVatApplicable] = useState(
    isVatAndTaxEnabled(workspace)
  );
  const [sourceCurrency, setSourceCurrency] = useState<CurrencyCode>(currency);
  const [syncToAnnualMatrix, setSyncToAnnualMatrix] = useState(true);
  const [reviewRows, setReviewRows] = useState<ReviewCsvTransaction[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  // Inline custom category/type creator in Step 2
  const [customCategories, setCustomCategories] = useState<
    { name: string; defaultType: 'income' | 'expense' }[]
  >([]);
  const [customCatFormOpen, setCustomCatFormOpen] = useState(false);
  const [customCatTargetRowId, setCustomCatTargetRowId] = useState<string | null>(null);
  const [customCatName, setCustomCatName] = useState('');
  const [customCatType, setCustomCatType] = useState<'income' | 'expense'>('expense');
  const [customMonthRowId, setCustomMonthRowId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [manualDateSelectOpen, setManualDateSelectOpen] = useState(false);

  const showVatCol = isVatAndTaxEnabled(workspace);

  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setIsDraggingFile(false);
      setShowPasteBox(false);
      setPasteText('');
      setFileName('');
      setParsedCsv(null);
      setReviewRows([]);
      setErrorMsg('');
      setDefaultVatApplicable(isVatAndTaxEnabled(workspace));
      setSourceCurrency(currency);
      setSyncToAnnualMatrix(true);
      setPlacementMode('repeat_all');
      setSelectedMonths([new Date().getMonth()]);
      setCustomCatFormOpen(false);
      setCustomCatTargetRowId(null);
      setCustomCatName('');
      setCustomCatType('expense');
      setCustomMonthRowId(null);
      setOpenDropdownId(null);
      setManualDateSelectOpen(false);
    }
  }, [isOpen, workspace, currency]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(workspace.budgets.map((b) => b.name));
    for (const item of workspace.annualPlan.items) {
      if (item.category.trim()) set.add(item.category.trim());
    }
    for (const custom of customCategories) {
      if (custom.name.trim()) set.add(custom.name.trim());
    }
    set.add(da ? 'Indkomst' : 'Income');
    if (workspace.mode === 'personal') {
      const defaults = da
        ? [
            'Bolig & Forbrug',
            'Dagligvarer',
            'Transport',
            'Forsikring & A-kasse',
            'Abonnementer & Medier',
            'Børn & Institution',
            'Skat & Afgifter',
            'Fritid & Øvrigt',
            'Opsparing',
          ]
        : [
            'Housing & Utilities',
            'Groceries',
            'Transport',
            'Insurance & Union',
            'Subscriptions & Media',
            'Family & Childcare',
            'Taxes & Fees',
            'Leisure & Other',
            'Savings',
          ];
      defaults.forEach((c) => set.add(c));
    } else {
      const defaults = da
        ? [
            'Omsætning & Salg',
            'Lønninger',
            'Cloud & Infrastruktur',
            'Software & Licenser',
            'Kontorleje & Drift',
            'Marketing & Salg',
            'Revision & Jura',
            'Drift',
          ]
        : [
            'Revenue & Sales',
            'Payroll',
            'Cloud & Infrastructure',
            'Software & Licenses',
            'Office & Operations',
            'Marketing & Sales',
            'Audit & Legal',
            'Operations',
          ];
      defaults.forEach((c) => set.add(c));
    }
    return Array.from(set);
  }, [workspace, customCategories, da]);

  const detectedMonthlyCount = useMemo(
    () => mapping.monthlyColumnIndices.filter((idx) => idx !== null).length,
    [mapping.monthlyColumnIndices]
  );

  const isMonthlyOverview =
    mapping.amountMode === 'monthly_columns' && detectedMonthlyCount >= 2;

  const hasActualDateColumn = useMemo(() => {
    if (!parsedCsv || isMonthlyOverview) return false;
    const monthIdxSet = new Set(
      mapping.monthlyColumnIndices.filter((idx): idx is number => idx !== null)
    );
    if (mapping.dateIndex >= 0 && !monthIdxSet.has(mapping.dateIndex)) {
      const hasValidDates = parsedCsv.rows
        .slice(0, 15)
        .some((cols) => tryParseCsvDate(cols[mapping.dateIndex]) !== null);
      if (hasValidDates) return true;
    }
    return parsedCsv.headers.some((header, idx) => {
      if (monthIdxSet.has(idx)) return false;
      const lower = header.trim().toLowerCase();
      const headerLooksDate = /\b(dato|date|bogf|valør|transaktionsdato|posting)\b/.test(lower);
      const colHasDates = parsedCsv.rows
        .slice(0, 15)
        .some((cols) => tryParseCsvDate(cols[idx]) !== null);
      return colHasDates || (headerLooksDate && colHasDates);
    });
  }, [parsedCsv, isMonthlyOverview, mapping.dateIndex, mapping.monthlyColumnIndices]);

  const step1Preview = useMemo(() => {
    if (!parsedCsv) {
      return {
        rows: [] as ReviewCsvTransaction[],
        summaryCount: 0,
        summaryLabels: [] as string[],
        activeCount: 0,
        detectedCategories: [] as string[],
        mappedMonthIndices: [] as number[],
      };
    }
    const effectiveMapping = showVatCol ? mapping : { ...mapping, vatRateIndex: -1 };
    const built = buildReviewTransactions(parsedCsv, effectiveMapping, {
      mode: workspace.mode,
      year: workspace.annualPlan.year,
      defaultVatApplicable: showVatCol ? defaultVatApplicable : false,
      placementMode,
      selectedMonths,
      sourceCurrency,
      eurRate,
    });
    const activeRows = built.filter((r) => !r.isSummaryRow);
    const summaryRows = built.filter((r) => r.isSummaryRow);
    const categorySet = new Set<string>();
    const monthSet = new Set<number>();
    for (const row of activeRows) {
      if (row.category.trim()) categorySet.add(row.category.trim());
      row.monthlyAmountsDkk.forEach((val, idx) => {
        if (val > 0) monthSet.add(idx);
      });
    }
    return {
      rows: (activeRows.length > 0 ? activeRows : built).slice(0, 4),
      summaryCount: summaryRows.length,
      summaryLabels: summaryRows.map((r) => r.description).filter(Boolean),
      activeCount: activeRows.length,
      detectedCategories: Array.from(categorySet),
      mappedMonthIndices: Array.from(monthSet).sort((a, b) => a - b),
    };
  }, [
    parsedCsv,
    mapping,
    showVatCol,
    workspace.mode,
    workspace.annualPlan.year,
    defaultVatApplicable,
    placementMode,
    selectedMonths,
    sourceCurrency,
    eurRate,
  ]);

  const loadCsvContent = (text: string, sourceLabel: string) => {
    const parsed = parseRawCsv(text);
    if (!parsed) {
      setParsedCsv(null);
      setErrorMsg(
        da
          ? 'Kunne ikke læse CSV-filen. Sørg for at filen indeholder en overskriftsrække og mindst én postering.'
          : 'Could not parse CSV. Ensure the file contains a header row and at least one transaction row.'
      );
      return;
    }
    setErrorMsg('');
    setFileName(sourceLabel);
    setParsedCsv(parsed);
    setSourceCurrency(parsed.detectedCurrency ?? currency);
    setOpenDropdownId(null);
    setManualDateSelectOpen(false);
    const detected = detectColumnMapping(parsed.headers, parsed.rows);
    setMapping(detected);

    // Smart default for single-month placement: use file dates if a valid date column exists, otherwise repeat monthly (Jan-Dec)
    if (detected.dateIndex >= 0) {
      const hasAnyDate = parsed.rows
        .slice(0, 10)
        .some((cols) => tryParseCsvDate(cols[detected.dateIndex]) !== null);
      setPlacementMode(hasAnyDate ? 'from_date' : 'repeat_all');
    } else {
      setPlacementMode('repeat_all');
    }
  };

  const handleFileObject = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      loadCsvContent(String(reader.result ?? ''), file.name);
    };
    reader.onerror = () => {
      setErrorMsg(
        da
          ? 'Kunne ikke læse den valgte fil lokalt.'
          : 'Failed to read the selected file locally.'
      );
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileObject(file);
    e.target.value = '';
  };

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileObject(file);
  };

  const toggleSelectedMonth = (monthIdx: number) => {
    setSelectedMonths((prev) => {
      if (prev.includes(monthIdx)) {
        if (prev.length === 1) return prev; // keep at least one month selected
        return prev.filter((m) => m !== monthIdx);
      }
      return [...prev, monthIdx].sort((a, b) => a - b);
    });
  };

  const handleProceedToReview = () => {
    if (!parsedCsv) return;
    const effectiveMapping = showVatCol ? mapping : { ...mapping, vatRateIndex: -1 };
    const built = buildReviewTransactions(parsedCsv, effectiveMapping, {
      mode: workspace.mode,
      year: workspace.annualPlan.year,
      defaultVatApplicable: showVatCol ? defaultVatApplicable : false,
      placementMode,
      selectedMonths,
      sourceCurrency,
      eurRate,
    });
    if (built.length === 0) {
      setErrorMsg(
        da
          ? 'Ingen gyldige beløb blev fundet i den valgte beløbskolonne. Tjek din kolonnemapning.'
          : 'No valid numeric amounts were found in the mapped Amount column. Check your column mapping.'
      );
      return;
    }
    setErrorMsg('');
    setReviewRows(built);
    setStep(2);
  };

  const toggleRowSelected = (rowId: string) => {
    setReviewRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, selected: !r.selected } : r))
    );
  };

  const toggleAllSelected = (selectAll: boolean) => {
    setReviewRows((prev) =>
      prev.map((r) => ({
        ...r,
        // Never auto-select detected summary/total rows when clicking Select All
        selected: selectAll ? !r.isSummaryRow : false,
      }))
    );
  };

  const updateRowType = (rowId: string, nextType: 'income' | 'expense') => {
    setReviewRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? { ...r, type: nextType, autoMatchedRule: da ? 'Manuel' : 'Manual' }
          : r
      )
    );
  };

  const updateRowCategory = (rowId: string, category: string) => {
    if (category === ADD_CUSTOM_CATEGORY_VALUE) {
      const targetRow = reviewRows.find((r) => r.rowId === rowId);
      setCustomCatTargetRowId(rowId);
      setCustomCatType(targetRow?.type ?? 'expense');
      setCustomCatName('');
      setCustomCatFormOpen(true);
      return;
    }

    const customMeta = customCategories.find((c) => c.name === category);
    setReviewRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        let nextType = r.type;
        if (customMeta) {
          nextType = customMeta.defaultType;
        }
        return {
          ...r,
          category,
          type: nextType,
          autoMatchedRule: da ? 'Manuel' : 'Manual',
        };
      })
    );
  };

  const handleSaveCustomCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customCatName.trim();
    if (!trimmed) return;

    setCustomCategories((prev) => {
      if (prev.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return [...prev, { name: trimmed, defaultType: customCatType }];
    });

    if (customCatTargetRowId) {
      setReviewRows((prev) =>
        prev.map((r) =>
          r.rowId === customCatTargetRowId
            ? {
                ...r,
                category: trimmed,
                type: customCatType,
                autoMatchedRule: da ? 'Egen kategori' : 'Custom category',
              }
            : r
        )
      );
    }

    setCustomCatName('');
    setCustomCatTargetRowId(null);
    setCustomCatFormOpen(false);
  };

  const updateRowVatRate = (rowId: string, vatRateCode: VatRateCode) => {
    setReviewRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? { ...r, vatRateCode, vatApplicable: vatRateCode === '25' }
          : r
      )
    );
  };

  const updateRowPaymentTiming = (rowId: string, paymentTiming: PaymentTiming) => {
    setReviewRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const firstMonth = r.billingMonths[0] ?? 0;
        const nextDate = r.hasExplicitDate
          ? r.date
          : buildIsoDateForMonth(workspace.annualPlan.year, firstMonth, paymentTiming);
        return { ...r, paymentTiming, date: nextDate };
      })
    );
  };

  const updateRowFrequency = (
    rowId: string,
    nextFrequency: Exclude<CsvPaymentFrequency, 'custom'>
  ) => {
    setReviewRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const nextMonths = getDefaultBillingMonths(
          nextFrequency,
          r.billingMonths,
          r.description
        );
        // When converting a multi-month matrix row (e.g. 12x 379 kr. = 4.548 kr./år) into quarterly/semi-annual/annual,
        // default to splitting the annual total so the user keeps their annual budget figure intact.
        const nextBasis: CsvAmountBasis =
          r.fromMonthlyColumns && r.frequency === 'monthly' && nextFrequency !== 'monthly'
            ? 'annual_split'
            : r.amountBasis;
        return applyFrequencyToReviewRow(
          r,
          nextFrequency,
          nextMonths,
          nextBasis,
          workspace.annualPlan.year
        );
      })
    );
    if (nextFrequency === 'monthly' && customMonthRowId === rowId) {
      setCustomMonthRowId(null);
    }
  };

  const updateRowBillingMonths = (rowId: string, nextMonths: number[]) => {
    setReviewRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        return applyFrequencyToReviewRow(
          r,
          r.frequency,
          nextMonths,
          r.amountBasis,
          workspace.annualPlan.year
        );
      })
    );
  };

  const toggleCustomBillingMonth = (rowId: string, monthIdx: number) => {
    setReviewRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const exists = r.billingMonths.includes(monthIdx);
        if (exists && r.billingMonths.length <= 1) return r;
        const nextMonths = exists
          ? r.billingMonths.filter((m) => m !== monthIdx)
          : [...r.billingMonths, monthIdx].sort((a, b) => a - b);

        let nextFreq: CsvPaymentFrequency = 'custom';
        if (nextMonths.length === 12) nextFreq = 'monthly';
        else if (nextMonths.length === 4) nextFreq = 'quarterly';
        else if (nextMonths.length === 2) nextFreq = 'semi_annual';
        else if (nextMonths.length === 1) nextFreq = 'annual';

        return applyFrequencyToReviewRow(
          r,
          nextFreq,
          nextMonths,
          r.amountBasis,
          workspace.annualPlan.year
        );
      })
    );
  };

  const updateRowAmountBasis = (rowId: string, nextBasis: CsvAmountBasis) => {
    setReviewRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        return applyFrequencyToReviewRow(
          r,
          r.frequency,
          r.billingMonths,
          nextBasis,
          workspace.annualPlan.year
        );
      })
    );
  };

  const bulkSetExpenseFrequency = (
    nextFrequency: Exclude<CsvPaymentFrequency, 'custom'>
  ) => {
    setReviewRows((prev) =>
      prev.map((r) => {
        if (!r.selected || r.type !== 'expense') return r;
        const nextMonths = getDefaultBillingMonths(
          nextFrequency,
          r.billingMonths,
          r.description
        );
        const nextBasis: CsvAmountBasis =
          r.fromMonthlyColumns && r.frequency === 'monthly' && nextFrequency !== 'monthly'
            ? 'annual_split'
            : r.amountBasis;
        return applyFrequencyToReviewRow(
          r,
          nextFrequency,
          nextMonths,
          nextBasis,
          workspace.annualPlan.year
        );
      })
    );
  };

  const bulkSetPaymentTiming = (nextTiming: PaymentTiming) => {
    setMapping((m) => ({ ...m, defaultPaymentTiming: nextTiming }));
    setReviewRows((prev) =>
      prev.map((r) => {
        if (!r.selected) return r;
        const firstMonth = r.billingMonths[0] ?? 0;
        const nextDate = r.hasExplicitDate
          ? r.date
          : buildIsoDateForMonth(workspace.annualPlan.year, firstMonth, nextTiming);
        return { ...r, paymentTiming: nextTiming, date: nextDate };
      })
    );
  };

  const handleStep2CategoryColumnChange = (nextCategoryIndex: number) => {
    const nextMapping = { ...mapping, categoryIndex: nextCategoryIndex };
    setMapping(nextMapping);
    if (!parsedCsv) return;
    const effectiveMapping = showVatCol ? nextMapping : { ...nextMapping, vatRateIndex: -1 };
    const rebuilt = buildReviewTransactions(parsedCsv, effectiveMapping, {
      mode: workspace.mode,
      year: workspace.annualPlan.year,
      defaultVatApplicable: showVatCol ? defaultVatApplicable : false,
      placementMode,
      selectedMonths,
      sourceCurrency,
      eurRate,
    });
    const rebuiltById = new Map(rebuilt.map((r) => [r.rowId, r]));
    setReviewRows((prev) =>
      prev.map((row) => {
        const fresh = rebuiltById.get(row.rowId);
        if (!fresh) return row;
        return {
          ...row,
          category: fresh.category,
          autoMatchedRule: fresh.autoMatchedRule,
        };
      })
    );
  };

  const getFrequencyLabel = (freq: CsvPaymentFrequency): string => {
    if (freq === 'monthly') return da ? 'Hver måned' : 'Monthly';
    if (freq === 'quarterly') return da ? 'Kvartalsvis' : 'Quarterly';
    if (freq === 'semi_annual') return da ? 'Halvårligt' : 'Semi-annually';
    if (freq === 'annual') return da ? 'Årligt' : 'Annually';
    return da ? 'Udvalgte mdr.' : 'Custom months';
  };

  const getUnitSuffix = (freq: CsvPaymentFrequency): string => {
    if (freq === 'monthly') return da ? '/md.' : '/mo';
    if (freq === 'quarterly') return da ? '/kvt.' : '/qtr';
    if (freq === 'semi_annual') return da ? '/halvår' : '/6 mo';
    if (freq === 'annual') return da ? '/år' : '/yr';
    return da ? '/gang' : '/due';
  };

  const selectedRows = reviewRows.filter((r) => r.selected);
  const selectedExpenseRows = selectedRows.filter((r) => r.type === 'expense');
  const summaryRowsCount = reviewRows.filter((r) => r.isSummaryRow).length;
  const nonSummaryRowsCount = reviewRows.length - summaryRowsCount;

  const summaryInflowDkk = selectedRows
    .filter((r) => r.type === 'income')
    .reduce((s, r) => s + r.annualTotalDkk, 0);
  const summaryOutflowDkk = selectedRows
    .filter((r) => r.type !== 'income')
    .reduce((s, r) => s + r.annualTotalDkk, 0);
  const autoMatchedCount = reviewRows.filter(
    (r) =>
      !r.isSummaryRow &&
      r.autoMatchedRule &&
      r.autoMatchedRule !== 'Manual' &&
      r.autoMatchedRule !== 'Manuel'
  ).length;

  const formatRowMonthSummary = (row: ReviewCsvTransaction): string => {
    if (row.activeMonthCount === 12) {
      return da ? 'Jan–Dec (12 mdr.)' : 'Jan–Dec (12 mo)';
    }
    if (row.activeMonthCount > 1) {
      const activeIndices = row.monthlyAmountsDkk
        .map((v, i) => (v > 0 ? i : -1))
        .filter((i) => i >= 0);
      if (activeIndices.length <= 4) {
        return activeIndices.map((i) => monthShort[i]).join(', ');
      }
      return `${monthShort[activeIndices[0]]}–${
        monthShort[activeIndices[activeIndices.length - 1]]
      } (${activeIndices.length} ${da ? 'mdr.' : 'mo'})`;
    }
    if (row.billingMonths.length === 1 && !row.hasExplicitDate) {
      return `${monthShort[row.billingMonths[0]]} (${workspace.annualPlan.year})`;
    }
    return formatShortDate(row.date, language);
  };

  const handleConfirmImport = () => {
    if (selectedRows.length === 0) return;

    const importedItems: ImportedCsvLineItem[] = selectedRows.map((row) => {
      const effectiveVat: VatRateCode = showVatCol ? row.vatRateCode : '0';
      const inputMode = 'gross' as const;
      const taxTag =
        row.type === 'income'
          ? showVatCol
            ? 'taxable_revenue'
            : 'personal_income'
          : showVatCol
          ? 'operating_expense'
          : 'private_non_deductible';

      // Determine accurate BudgetItemFrequency from monthlyAmountsDkk
      const activeVals = row.monthlyAmountsDkk.filter((v) => v > 0);
      let frequency: BudgetItemFrequency = 'custom_months';
      if (activeVals.length === 1) {
        frequency = 'one_time';
      } else if (
        activeVals.length === 12 &&
        activeVals.every((v) => Math.abs(v - activeVals[0]) < 0.01)
      ) {
        frequency = 'monthly';
      }

      const breakdown = computeVatBreakdown(row.amountDkk, inputMode, effectiveVat);
      void breakdown;

      return {
        description: row.description,
        category: row.category,
        type: row.type,
        monthlyAmountsDkk: [...row.monthlyAmountsDkk],
        ledgerAmountDkk: row.amountDkk,
        ledgerDate: row.date,
        frequency,
        csvFrequency: row.frequency,
        billingMonths: [...row.billingMonths],
        frequencyNote: formatCsvFrequencyNote(
          row.frequency,
          row.billingMonths,
          monthShort,
          language
        ),
        amountInputMode: inputMode,
        vatRateCode: effectiveVat,
        taxTag,
        paymentTiming: row.paymentTiming,
      };
    });

    onImport(importedItems, { syncToAnnualMatrix });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#0F172A]/40 dark:bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-csv-title"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg w-full max-w-6xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header (z-30 so body dropdowns never obscure modal chrome) */}
        <div className="relative z-30 shrink-0 px-5 py-4 bg-[#FFFFFF] dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#1E293B] rounded-t-lg flex items-start justify-between gap-4">
          <div>
            <h2 id="import-csv-title" className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {da ? 'Importér CSV-fil' : 'Import CSV File'}
            </h2>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-[#059669] dark:text-[#34D399] shrink-0" />
              <span>
                {da
                  ? 'Behandles lokalt · Danske talformater (34.500,00) og Jan–Dec kolonner'
                  : 'Processed locally · Danish number formats (34.500,00) and Jan–Dec columns'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={da ? 'Luk' : 'Close modal'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper (z-30 sticky above scrolling modal body) */}
        <div className="relative z-30 shrink-0 px-5 py-2.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-4 text-[12px]">
          <div
            className={`flex items-center gap-2 font-medium whitespace-nowrap ${
              step === 1 ? 'text-[#0F172A] dark:text-[#F1F5F9]' : 'text-[#059669] dark:text-[#34D399]'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] tabular shrink-0 ${
                step === 1 ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF]' : 'bg-[#059669] text-[#FFFFFF]'
              }`}
            >
              {step === 2 ? <Check className="w-3 h-3" /> : '1'}
            </span>
            <span>{da ? 'Upload & Kolonnemapning' : 'Upload & Column Mapping'}</span>
          </div>

          <span className="text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
            /
          </span>

          <div
            className={`flex items-center gap-2 font-medium whitespace-nowrap ${
              step === 2 ? 'text-[#0F172A] dark:text-[#F1F5F9]' : 'text-[#94A3B8] dark:text-[#64748B]'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] tabular shrink-0 ${
                step === 2 ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF]' : 'bg-[#E2E8F0] dark:bg-[#1E293B] text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              2
            </span>
            <span>
              {showVatCol
                ? da
                  ? 'Kategorisering, Moms & Gennemse'
                  : 'Categorize, VAT & Review'
                : da
                ? 'Kategorisering & Gennemse'
                : 'Categorize & Review'}
            </span>
          </div>
        </div>

        {/* Body (z-10 keeps all dropdown menus strictly below header & stepper) */}
        <div className="relative z-10 p-5 overflow-y-auto flex-1 flex flex-col gap-4">
          {step === 1 ? (
            <>
              {/* Streamlined Single-Action Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleDropFile}
                className={`rounded-lg border-2 border-dashed px-5 py-5 text-center transition-colors ${
                  isDraggingFile
                    ? 'border-[#0F172A] dark:border-[#94A3B8] bg-[#F1F5F9] dark:bg-[#1E293B]'
                    : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,text/csv"
                  onChange={handleFileInputChange}
                  className="hidden"
                />

                <FileSpreadsheet className="w-6 h-6 text-[#475569] dark:text-[#94A3B8] mx-auto" />

                {fileName && (
                  <div className="mt-2 text-[12px] font-medium text-[#059669] dark:text-[#34D399]">
                    {da ? 'Indlæst fil:' : 'Loaded file:'}{' '}
                    <span className="text-[#0F172A] dark:text-[#F1F5F9]">{fileName}</span>
                  </div>
                )}

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-4 inline-flex items-center gap-2 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {da
                        ? 'Vælg CSV-fil (eller træk filen hertil)'
                        : 'Choose CSV file (or drag file here)'}
                    </span>
                  </button>
                </div>

                {/* Subtle Secondary Text Link */}
                <div className="mt-2.5 flex items-center justify-center gap-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                  <button
                    type="button"
                    onClick={() => setShowPasteBox((v) => !v)}
                    className="hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline transition-colors"
                  >
                    {showPasteBox
                      ? da
                        ? 'Skjul CSV-tekstfelt'
                        : 'Hide paste box'
                      : da
                      ? 'Indsæt CSV-tekst manuelt'
                      : 'Paste CSV text manually'}
                  </button>
                </div>
              </div>

              {/* Non-Destructive Demo Budget (CSV) Strip */}
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    <Sparkles className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                    <span>
                      {da
                        ? 'Afprøv uden egne data (Demo)'
                        : 'Explore without personal data (Demo)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Opretter et separat demobudget uden at overskrive dine egne budgetter, eller hent eksempel-CSV (UTF-8).'
                      : 'Creates a separate demo budget without overwriting your own budgets, or download the sample CSV (UTF-8).'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onLoadDemoBudget && (
                    <button
                      type="button"
                      onClick={() => {
                        onLoadDemoBudget();
                        onClose();
                      }}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1]" />
                      <span>
                        {da
                          ? 'Indlæs eksempelbudget (Demo)'
                          : 'Load sample budget (Demo)'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => downloadDemoBudgetCsv(language, currency, eurRate)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8]" />
                    <span>{da ? 'Hent eksempel-CSV' : 'Download sample CSV'}</span>
                  </button>
                </div>
              </div>

              {showPasteBox && (
                <div>
                  <label
                    htmlFor="raw-csv-paste"
                    className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                  >
                    {da
                      ? 'Indsæt CSV-tekst (overskrifter på linje 1)'
                      : 'Paste CSV text (headers on line 1)'}
                  </label>
                  <textarea
                    id="raw-csv-paste"
                    rows={4}
                    value={pasteText}
                    onChange={(e) => {
                      setPasteText(e.target.value);
                      if (e.target.value.trim()) {
                        loadCsvContent(e.target.value, da ? 'Indsat CSV' : 'Pasted CSV');
                      }
                    }}
                    placeholder={
                      da
                        ? 'Kategori;Jan;Feb;Mar\nLøn;0,00;0,00;0,00\nHusleje;0,00;0,00;0,00'
                        : 'Category;Jan;Feb;Mar\nSalary;0.00;0.00;0.00\nRent;0.00;0.00;0.00'
                    }
                    className="w-full p-2.5 text-[12px] font-mono bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                  />
                </div>
              )}

              {errorMsg && (
                <div className="text-[12px] text-[#BE123C] dark:text-[#FB7185] bg-[#FFF1F2] dark:bg-[#3B111C]/55 border border-[#FECDD3] dark:border-[#6B1D30] rounded-md px-3 py-2">
                  {errorMsg}
                </div>
              )}

              {/* Column Mapping Panel */}
              {parsedCsv && (
                <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg p-4 flex flex-col gap-4 bg-[#FFFFFF] dark:bg-[#111827]">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                    <div>
                      <h3 className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {da ? 'Map CSV-kolonner' : 'Map CSV Columns'}
                      </h3>
                      <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 tabular">
                        {parsedCsv.detectedFormat === 'matrix_12m' ? (
                          <>
                            <span className="text-[#059669] dark:text-[#34D399] font-medium">
                              {da
                                ? `12-måneders oversigt genkendt (${detectedMonthlyCount} mdr.)`
                                : `12-month overview detected (${detectedMonthlyCount} mo)`}
                            </span>
                            {parsedCsv.skippedPreambleLines > 0 && (
                              <>
                                <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]">·</span>
                                <span>
                                  {da
                                    ? `Sprang ${parsedCsv.skippedPreambleLines} top-/KPI-linjer over`
                                    : `Skipped ${parsedCsv.skippedPreambleLines} top/KPI lines`}
                                </span>
                              </>
                            )}
                            <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]">·</span>
                            <span>
                              {da
                                ? `${step1Preview.activeCount} budgetposter`
                                : `${step1Preview.activeCount} budget lines`}
                            </span>
                            {step1Preview.summaryCount > 0 && (
                              <>
                                <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]">·</span>
                                <span>
                                  {da
                                    ? `${step1Preview.summaryCount} sumrækker fravælges`
                                    : `${step1Preview.summaryCount} summary rows excluded`}
                                </span>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            {da
                              ? `Fandt ${parsedCsv.headers.length} kolonner · ${parsedCsv.rows.length} rækker · Skilletegn: `
                              : `Detected ${parsedCsv.headers.length} columns · ${parsedCsv.rows.length} rows · Delimiter: `}
                            <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                              {parsedCsv.delimiter === ';'
                                ? da
                                  ? 'Semikolon (;)'
                                  : 'Semicolon (;)'
                                : parsedCsv.delimiter === ','
                                ? da
                                  ? 'Komma (,)'
                                  : 'Comma (,)'
                                : 'Tab'}
                            </strong>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Compact Pre-Import Summary Strip (categories, months mapped, skipped summary rows, currency) */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] dark:divide-[#1E293B] rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11.5px]">
                    <div className="px-3 py-2 min-w-0">
                      <div className="text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Kategorier fundet' : 'Detected categories'}
                      </div>
                      <div className="mt-0.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {step1Preview.detectedCategories.length}{' '}
                        {da ? 'kategorier' : 'categories'}{' '}
                        <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">
                          · {step1Preview.activeCount} {da ? 'poster' : 'lines'}
                        </span>
                      </div>
                      {step1Preview.detectedCategories.length > 0 && (
                        <div className="mt-0.5 text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {step1Preview.detectedCategories.slice(0, 3).join(', ')}
                          {step1Preview.detectedCategories.length > 3 ? '…' : ''}
                        </div>
                      )}
                    </div>

                    <div className="px-3 py-2 min-w-0">
                      <div className="text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Måneder mappet' : 'Months mapped'}
                      </div>
                      <div className="mt-0.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {isMonthlyOverview
                          ? da
                            ? `${detectedMonthlyCount} mdr. (12-mdr. matrix)`
                            : `${detectedMonthlyCount} mo (12-mo matrix)`
                          : da
                          ? `${step1Preview.mappedMonthIndices.length} mdr. (flad liste)`
                          : `${step1Preview.mappedMonthIndices.length} mo (flat list)`}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {step1Preview.mappedMonthIndices.length === 12
                          ? `${monthShort[0]}–${monthShort[11]} (${workspace.annualPlan.year})`
                          : step1Preview.mappedMonthIndices.length > 0
                          ? step1Preview.mappedMonthIndices
                              .map((idx) => monthShort[idx])
                              .join(', ')
                          : '—'}
                      </div>
                    </div>

                    <div className="px-3 py-2 min-w-0">
                      <div className="text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {da ? 'Sumrækker sprunget over' : 'Summary rows skipped'}
                      </div>
                      <div className="mt-0.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {step1Preview.summaryCount > 0 ? (
                          <span className="text-[#059669] dark:text-[#34D399]">
                            {step1Preview.summaryCount}{' '}
                            {da ? 'fravalgt automatisk' : 'auto-skipped'}
                          </span>
                        ) : (
                          <span>{da ? '0 fundet' : '0 detected'}</span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {step1Preview.summaryLabels.length > 0
                          ? step1Preview.summaryLabels.slice(0, 2).join(', ') +
                            (step1Preview.summaryLabels.length > 2 ? '…' : '')
                          : da
                          ? 'Ingen dobbelttælling'
                          : 'Zero double-counting'}
                      </div>
                    </div>

                    <div className="px-3 py-2 min-w-0">
                      <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        <span>{da ? 'Valuta i filen' : 'File currency'}</span>
                        {parsedCsv.detectedCurrency && (
                          <span className="text-[#059669] dark:text-[#34D399]">
                            {da ? 'Auto' : 'Auto'}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1">
                        {(['DKK', 'EUR'] as const).map((code) => {
                          const active = sourceCurrency === code;
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => setSourceCurrency(code)}
                              className={`h-6 px-2 rounded text-[11px] font-medium border transition-colors ${
                                active
                                  ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#0F172A] dark:border-[#94A3B8] text-[#FFFFFF]'
                                  : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                              }`}
                            >
                              {code}
                            </button>
                          );
                        })}
                        <span className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate ml-1">
                          {sourceCurrency === 'EUR'
                            ? `1 EUR = ${eurRate.toFixed(2)}`
                            : da
                            ? 'Danske kr.'
                            : 'Danish kr.'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Decluttered 2x2 Column Mapping Grid — strictly 1 short helper line per field */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5">
                    {/* Titel / Beskrivelse */}
                    <div>
                      <label
                        htmlFor="map-desc"
                        className="block text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] mb-1"
                      >
                        {da ? 'Titel / Beskrivelse' : 'Title / Description'}
                      </label>
                      <CsvMappingSelect
                        id="map-desc"
                        value={String(mapping.descriptionIndex)}
                        isOpen={openDropdownId === 'desc'}
                        onToggle={() =>
                          setOpenDropdownId((prev) => (prev === 'desc' ? null : 'desc'))
                        }
                        onClose={() => setOpenDropdownId(null)}
                        onChange={(val) =>
                          setMapping((m) => ({
                            ...m,
                            descriptionIndex: Number(val),
                          }))
                        }
                        options={parsedCsv.headers.map((h, i) => ({
                          value: String(i),
                          label: h,
                        }))}
                      />
                      <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {da
                          ? 'Navn på postering eller budgetlinje.'
                          : 'Transaction or budget line name.'}
                      </p>
                    </div>

                    {/* Beløb (single OR monthly columns) */}
                    <div>
                      <label
                        htmlFor="map-amount"
                        className="block text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] mb-1"
                      >
                        {da ? 'Beløb' : 'Amount'}
                      </label>
                      <CsvMappingSelect
                        id="map-amount"
                        value={
                          mapping.amountMode === 'monthly_columns'
                            ? MONTHLY_COLUMNS_SELECT_VALUE
                            : String(mapping.amountIndex)
                        }
                        isOpen={openDropdownId === 'amount'}
                        onToggle={() =>
                          setOpenDropdownId((prev) => (prev === 'amount' ? null : 'amount'))
                        }
                        onClose={() => setOpenDropdownId(null)}
                        onChange={(val) => {
                          if (val === MONTHLY_COLUMNS_SELECT_VALUE) {
                            setMapping((m) => ({ ...m, amountMode: 'monthly_columns' }));
                            setManualDateSelectOpen(false);
                          } else {
                            setMapping((m) => ({
                              ...m,
                              amountMode: 'single',
                              amountIndex: Number(val),
                            }));
                          }
                        }}
                        options={[
                          ...(detectedMonthlyCount >= 2
                            ? [
                                {
                                  value: MONTHLY_COLUMNS_SELECT_VALUE,
                                  label: da
                                    ? `Månedskolonner (${detectedMonthlyCount} mdr.: Jan–Dec)`
                                    : `Monthly columns (${detectedMonthlyCount} mo: Jan–Dec)`,
                                },
                              ]
                            : []),
                          ...parsedCsv.headers.map((h, i) => ({
                            value: String(i),
                            label: h,
                          })),
                        ]}
                      />
                      <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {da
                          ? 'Enkelt beløbskolonne eller 12-mdr. kolonner.'
                          : 'Single amount column or Jan–Dec columns.'}
                      </p>
                    </div>

                    {/* Dato / Periode — auto-collapsed to status badge for 12-month tables or undated CSVs */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="map-date"
                          className="block text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9]"
                        >
                          {da ? 'Dato' : 'Date'}
                        </label>
                        {!isMonthlyOverview && !hasActualDateColumn && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdownId(null);
                              setManualDateSelectOpen((v) => !v);
                            }}
                            className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline"
                          >
                            {manualDateSelectOpen
                              ? da
                                ? 'Skjul valg'
                                : 'Hide'
                              : da
                              ? 'Vælg manuelt'
                              : 'Pick manually'}
                          </button>
                        )}
                      </div>

                      {isMonthlyOverview ? (
                        <div className="h-8 px-2.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] flex items-center gap-2 text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]">
                          <Calendar className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                          <span className="truncate">
                            {da
                              ? 'Periode fra 12-mdr. kolonner'
                              : 'Period from 12-mo. columns'}
                          </span>
                        </div>
                      ) : hasActualDateColumn || manualDateSelectOpen ? (
                        <CsvMappingSelect
                          id="map-date"
                          value={String(mapping.dateIndex)}
                          isOpen={openDropdownId === 'date'}
                          onToggle={() =>
                            setOpenDropdownId((prev) => (prev === 'date' ? null : 'date'))
                          }
                          onClose={() => setOpenDropdownId(null)}
                          onChange={(val) => {
                            const nextIdx = Number(val);
                            setMapping((m) => ({ ...m, dateIndex: nextIdx }));
                            if (nextIdx === -1 && placementMode === 'from_date') {
                              setPlacementMode('repeat_all');
                            }
                          }}
                          options={[
                            {
                              value: '-1',
                              label: da
                                ? 'Ingen datokolonne (brug placering)'
                                : 'No date column (use placement)',
                            },
                            ...parsedCsv.headers.map((h, i) => ({
                              value: String(i),
                              label: h,
                            })),
                          ]}
                        />
                      ) : (
                        <div className="h-8 px-2.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] flex items-center gap-2 text-[12px] text-[#475569] dark:text-[#94A3B8]">
                          <Calendar className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                          <span className="truncate">
                            {da ? 'Ingen datokolonne i filen' : 'No date column in file'}
                          </span>
                        </div>
                      )}

                      <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {isMonthlyOverview
                          ? da
                            ? 'Måneder indlæses automatisk fra Jan–Dec kolonner.'
                            : 'Months are read automatically from Jan–Dec columns.'
                          : hasActualDateColumn || manualDateSelectOpen
                          ? da
                            ? 'Bogføringsdato fra CSV-filen.'
                            : 'Posting date from the CSV file.'
                          : da
                          ? 'Vælg placering herunder (standard: Jan–Dec).'
                          : 'Choose matrix placement below (default: Jan–Dec).'}
                      </p>
                    </div>

                    {/* Type */}
                    <div>
                      <label
                        htmlFor="map-type"
                        className="block text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] mb-1"
                      >
                        {da ? 'Type' : 'Type'}
                      </label>
                      <CsvMappingSelect
                        id="map-type"
                        value={String(mapping.typeIndex)}
                        isOpen={openDropdownId === 'type'}
                        onToggle={() =>
                          setOpenDropdownId((prev) => (prev === 'type' ? null : 'type'))
                        }
                        onClose={() => setOpenDropdownId(null)}
                        onChange={(val) =>
                          setMapping((m) => ({ ...m, typeIndex: Number(val) }))
                        }
                        options={[
                          {
                            value: '-1',
                            label: da
                              ? 'Automatisk (Indtægt / Udgift)'
                              : 'Auto (Income / Expense)',
                          },
                          ...parsedCsv.headers.map((h, i) => ({
                            value: String(i),
                            label: h,
                          })),
                        ]}
                      />
                      <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {da
                          ? 'Indtægt eller udgift (justeres pr. række i trin 2).'
                          : 'Income or expense (editable per row in step 2).'}
                      </p>
                    </div>
                  </div>

                  {/* Single-Month / Undated Placement Selector (when single Amount column is used) */}
                  {mapping.amountMode === 'single' && (
                    <div className="p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {da
                            ? 'Placering i 12-måneders budgetmatrix'
                            : 'Placement in 12-Month Budget Matrix'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {mapping.dateIndex >= 0 && (
                            <button
                              type="button"
                              onClick={() => setPlacementMode('from_date')}
                              className={`h-7 px-2.5 rounded border font-medium transition-colors whitespace-nowrap ${
                                placementMode === 'from_date'
                                  ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#0F172A] dark:border-[#94A3B8] text-[#FFFFFF]'
                                  : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                              }`}
                            >
                              {da ? 'Brug datokolonne' : 'Use date column'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPlacementMode('repeat_all')}
                            className={`h-7 px-2.5 rounded border font-medium transition-colors whitespace-nowrap ${
                              placementMode === 'repeat_all'
                                ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#0F172A] dark:border-[#94A3B8] text-[#FFFFFF]'
                                : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                            }`}
                          >
                            {da
                              ? 'Gentag månedligt (Jan–Dec)'
                              : 'Repeat monthly (Jan–Dec)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPlacementMode('selected_months')}
                            className={`h-7 px-2.5 rounded border font-medium transition-colors whitespace-nowrap ${
                              placementMode === 'selected_months'
                                ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#0F172A] dark:border-[#94A3B8] text-[#FFFFFF]'
                                : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                            }`}
                          >
                            {da ? 'Vælg specifikke måneder' : 'Choose specific months'}
                          </button>
                        </div>
                      </div>

                      {placementMode === 'selected_months' && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {monthShort.map((mLabel, idx) => {
                            const active = selectedMonths.includes(idx);
                            return (
                              <button
                                key={mLabel}
                                type="button"
                                onClick={() => toggleSelectedMonth(idx)}
                                className={`h-7 px-2.5 rounded text-[11px] font-medium border transition-colors ${
                                  active
                                    ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#0F172A] dark:border-[#94A3B8] text-[#FFFFFF]'
                                    : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                                }`}
                              >
                                {mLabel}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Optional Business VAT Column */}
                  {showVatCol && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="map-vat"
                          className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] whitespace-nowrap"
                        >
                          {da ? 'Momskolonne (valgfri):' : 'VAT column (optional):'}
                        </label>
                        <select
                          id="map-vat"
                          value={mapping.vatRateIndex}
                          onChange={(e) =>
                            setMapping((m) => ({
                              ...m,
                              vatRateIndex: Number(e.target.value),
                            }))
                          }
                          className="h-7 px-2 text-[11px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9]"
                        >
                          <option value={-1}>
                            {da ? 'Standard / Automatisk' : 'Default / Auto'}
                          </option>
                          {parsedCsv.headers.map((h, i) => (
                            <option key={`${h}-${i}`} value={i}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>

                      <label className="inline-flex items-center gap-2 text-[11.5px] text-[#475569] dark:text-[#94A3B8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={defaultVatApplicable}
                          onChange={(e) => setDefaultVatApplicable(e.target.checked)}
                          className="rounded border-[#CBD5E1] dark:border-[#334155] accent-[#0F172A] dark:accent-[#93A8E8]"
                        />
                        <span>
                          {da
                            ? 'Brug 25% moms som standard (kan rettes i trin 2)'
                            : 'Default unmapped rows to 25% VAT (adjustable in Step 2)'}
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Live Parsed Sample Preview (first 4 active budget rows) */}
                  <div className="border-t border-[#F1F5F9] dark:border-[#1E293B] pt-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8] mb-2">
                      <span className="font-medium">
                        {da
                          ? 'Forhåndsvisning af tolkede budgetposter'
                          : 'Preview of parsed budget lines'}
                      </span>
                      {step1Preview.summaryCount > 0 && (
                        <span>
                          {da
                            ? `${step1Preview.summaryCount} total-/sumrækker ekskluderes automatisk`
                            : `${step1Preview.summaryCount} total/summary rows auto-excluded`}
                        </span>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] dark:border-[#1E293B] text-[#64748B] dark:text-[#94A3B8]">
                            <th className="py-1.5 pr-3">
                              {da ? 'Titel / Beskrivelse' : 'Title / Description'}
                            </th>
                            <th className="py-1.5 px-3">{da ? 'Type' : 'Type'}</th>
                            <th className="py-1.5 px-3">{da ? 'Periode' : 'Period'}</th>
                            <th className="py-1.5 pl-3 text-right">
                              {da ? 'Tolket beløb' : 'Parsed Amount'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9]">
                          {step1Preview.rows.map((row) => {
                            const signedPreview =
                              row.type === 'income' ? row.amountDkk : -row.amountDkk;
                            return (
                              <tr
                                key={row.rowId}
                                className={row.isSummaryRow ? 'opacity-50' : ''}
                              >
                                <td className="py-1.5 pr-3 truncate max-w-[240px] font-medium">
                                  {row.description}
                                </td>
                                <td className="py-1.5 px-3 whitespace-nowrap">
                                  {row.isSummaryRow ? (
                                    <span className="text-[#B45309] dark:text-[#FBBF24]">
                                      {da ? 'Sumrække (fravælges)' : 'Summary (unchecked)'}
                                    </span>
                                  ) : row.type === 'income' ? (
                                    <span className="text-[#059669] dark:text-[#34D399] font-medium">
                                      {da ? 'Indtægt' : 'Income'}
                                    </span>
                                  ) : (
                                    <span className="text-[#475569] dark:text-[#94A3B8] font-medium">
                                      {da ? 'Udgift' : 'Expense'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-1.5 px-3 text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                                  {formatRowMonthSummary(row)}
                                </td>
                                <td
                                  className={`py-1.5 pl-3 text-right tabular font-medium whitespace-nowrap ${
                                    row.type === 'income'
                                      ? 'text-[#059669] dark:text-[#34D399]'
                                      : 'text-[#0F172A] dark:text-[#F1F5F9]'
                                  }`}
                                >
                                  {formatMoney(signedPreview, currency, {
                                    eurRate,
                                    signed: true,
                                  })}
                                  {row.activeMonthCount > 1 && (
                                    <span className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                                      /{da ? 'md.' : 'mo'}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Step 2: Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] dark:divide-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg bg-[#F8FAFC] dark:bg-[#0F172A] text-[12px]">
                <div className="px-4 py-2.5">
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Valgte rækker' : 'Selected Rows'}
                  </div>
                  <div className="mt-0.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                    {selectedRows.length} / {reviewRows.length}
                  </div>
                </div>
                <div className="px-4 py-2.5">
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Auto-klassificeret' : 'Auto-Classified'}
                  </div>
                  <div className="mt-0.5 font-semibold text-[#4338CA] dark:text-[#93A8E8] tabular">
                    {autoMatchedCount} {da ? 'matchet' : 'matched'}
                  </div>
                </div>
                <div className="px-4 py-2.5">
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Samlede indtægter (år)' : 'Total Income (year)'}
                  </div>
                  <div className="mt-0.5 font-semibold text-[#059669] dark:text-[#34D399] tabular">
                    {formatMoney(summaryInflowDkk, currency, { eurRate, signed: true })}
                  </div>
                </div>
                <div className="px-4 py-2.5">
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Samlede udgifter (år)' : 'Total Expenses (year)'}
                  </div>
                  <div className="mt-0.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                    {formatMoney(-summaryOutflowDkk, currency, { eurRate })}
                  </div>
                </div>
              </div>

              {/* Notice for auto-unchecked summary rows */}
              {summaryRowsCount > 0 && (
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#FFFBEB] dark:bg-[#38230A]/55 border border-[#FDE68A] dark:border-[#6B4214] text-[12px] text-[#B45309] dark:text-[#FBBF24]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {da
                      ? `${summaryRowsCount} sum-/totalrække(r) blev automatisk fravalgt for at undgå dobbelttælling.`
                      : `${summaryRowsCount} summary/total row(s) were automatically unchecked to prevent double-counting.`}
                  </span>
                </div>
              )}

              {/* Controls Bar: Sync to 12-Month Matrix + Inline Add Custom Category */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[12px] text-[#0F172A] dark:text-[#F1F5F9] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md px-3 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToAnnualMatrix}
                    onChange={(e) => setSyncToAnnualMatrix(e.target.checked)}
                    className="rounded border-[#CBD5E1] dark:border-[#334155] accent-[#0F172A] dark:accent-[#93A8E8]"
                  />
                  <span>
                    {da
                      ? 'Synkronisér direkte til 12-måneders budgetmatrix & saldooverførsel'
                      : 'Sync directly to 12-Month Budget Matrix & Balance Advisor'}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setCustomCatTargetRowId(null);
                    setCustomCatName('');
                    setCustomCatType('expense');
                    setCustomCatFormOpen((v) => !v);
                  }}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-[#4338CA] dark:text-[#93A8E8]" />
                  <span>
                    {da ? 'Tilføj egen kategori/type' : 'Add custom category/type'}
                  </span>
                </button>
              </div>

              {/* Inline Custom Category / Type Creator */}
              {customCatFormOpen && (
                <form
                  onSubmit={handleSaveCustomCategory}
                  className="p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={customCatName}
                    onChange={(e) => setCustomCatName(e.target.value)}
                    placeholder={
                      da
                        ? 'Navn på ny kategori (f.eks. Biludgifter, Fritid, B-indkomst)...'
                        : 'New category name (e.g. Car Costs, Side Income)...'
                    }
                    autoFocus
                    className="flex-1 min-w-[200px] h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                    required
                  />
                  <select
                    value={customCatType}
                    onChange={(e) =>
                      setCustomCatType(e.target.value as 'income' | 'expense')
                    }
                    aria-label={da ? 'Standardtype for kategori' : 'Default type'}
                    className="h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                  >
                    <option value="expense">{da ? 'Udgift' : 'Expense'}</option>
                    <option value="income">{da ? 'Indtægt' : 'Income'}</option>
                  </select>
                  <button
                    type="submit"
                    className="h-8 px-3 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] whitespace-nowrap"
                  >
                    {da ? 'Opret kategori' : 'Add category'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomCatFormOpen(false);
                      setCustomCatTargetRowId(null);
                    }}
                    className="h-8 px-2.5 text-[12px] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                  >
                    {da ? 'Annullér' : 'Cancel'}
                  </button>
                </form>
              )}

              {/* Step 2 Rules Bar: Categorization Source, Payment-Day & Due-Date Rules */}
              <div className="px-3.5 py-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-[11.5px] text-[#475569] dark:text-[#94A3B8] tabular">
                    <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                      {da ? 'Forfald / Frekvens' : 'Due Schedule / Frequency'}
                    </span>
                    <span aria-hidden="true" className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]">
                      ·
                    </span>
                    <span>
                      {da
                        ? `Anvend på ${selectedExpenseRows.length} valgte udgifter:`
                        : `Apply to ${selectedExpenseRows.length} selected expenses:`}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label={
                      da
                        ? 'Sæt frekvens for valgte udgifter'
                        : 'Set frequency for selected expenses'
                    }
                    className="inline-flex flex-wrap items-center gap-1"
                  >
                    {STANDARD_FREQUENCIES.map((freq) => (
                      <button
                        key={freq}
                        type="button"
                        disabled={selectedExpenseRows.length === 0}
                        onClick={() => bulkSetExpenseFrequency(freq)}
                        className="h-7 px-2.5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EDF1F5] dark:hover:bg-[#1E293B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:border-[#94A3B8] dark:hover:border-[#475569] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
                      >
                        {getFrequencyLabel(freq)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
                  {/* Default Payment Day Rule */}
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="step2-default-payment-day"
                      className="text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap"
                    >
                      {da ? 'Betalingsdag (valgte):' : 'Payment day (selected):'}
                    </label>
                    <select
                      id="step2-default-payment-day"
                      value={mapping.defaultPaymentTiming}
                      onChange={(e) =>
                        bulkSetPaymentTiming(e.target.value as PaymentTiming)
                      }
                      className="h-7 px-2 text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      <option value="first_banking_day">
                        {da ? '1. bankdag (Primo)' : '1st banking day (Primo)'}
                      </option>
                      <option value="mid_month">
                        {da ? '15. i måneden' : '15th of month'}
                      </option>
                      <option value="last_banking_day">
                        {da ? 'Sidste bankdag (Ultimo)' : 'Last banking day (Ultimo)'}
                      </option>
                    </select>
                  </div>

                  {/* Category Column Rule */}
                  {parsedCsv && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="step2-category-col"
                        className="text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap"
                      >
                        {da ? 'Kategorikilde:' : 'Category source:'}
                      </label>
                      <select
                        id="step2-category-col"
                        value={mapping.categoryIndex}
                        onChange={(e) =>
                          handleStep2CategoryColumnChange(Number(e.target.value))
                        }
                        className="h-7 px-2 text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] max-w-[190px]"
                      >
                        <option value={-1}>
                          {da ? 'Auto-kategorisér efter titel' : 'Auto-categorize by title'}
                        </option>
                        {parsedCsv.headers.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Review Table */}
              <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden">
                <div className="max-h-[380px] overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead className="sticky top-0 bg-[#F8FAFC] dark:bg-[#0F172A] z-10 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                      <tr className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        <th className="py-2.5 pl-3 pr-2 w-8">
                          <input
                            type="checkbox"
                            aria-label={da ? 'Vælg alle posteringer' : 'Select all rows'}
                            checked={
                              nonSummaryRowsCount > 0 &&
                              selectedRows.filter((r) => !r.isSummaryRow).length ===
                                nonSummaryRowsCount
                            }
                            onChange={(e) => toggleAllSelected(e.target.checked)}
                            className="rounded border-[#CBD5E1] dark:border-[#334155] accent-[#0F172A] dark:accent-[#93A8E8]"
                          />
                        </th>
                        <th className="py-2.5 px-2 whitespace-nowrap">
                          {da ? 'Periode / Dato' : 'Period / Date'}
                        </th>
                        <th className="py-2.5 px-2">
                          {da ? 'Titel / Beskrivelse' : 'Title / Description'}
                        </th>
                        <th className="py-2.5 px-2 whitespace-nowrap">
                          {da ? 'Type' : 'Type'}
                        </th>
                        <th className="py-2.5 px-2 whitespace-nowrap">
                          {da ? 'Forfald / Frekvens' : 'Frequency / Due'}
                        </th>
                        <th className="py-2.5 px-2 whitespace-nowrap">
                          {da ? 'Kategori' : 'Category'}
                        </th>
                        <th className="py-2.5 px-2 whitespace-nowrap">
                          {da ? 'Betalingsdag' : 'Payment Day'}
                        </th>
                        {showVatCol && (
                          <th className="py-2.5 px-2 whitespace-nowrap">
                            {da ? 'Momssats' : 'VAT Rate'}
                          </th>
                        )}
                        <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                          {da ? 'Beløb & Årseffekt' : 'Amount & Annual'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {reviewRows.map((row) => {
                        const signedPayment =
                          row.type === 'income' ? row.amountDkk : -row.amountDkk;
                        const signedAnnual =
                          row.type === 'income'
                            ? row.annualTotalDkk
                            : -row.annualTotalDkk;
                        const categoryOptions = availableCategories.includes(row.category)
                          ? availableCategories
                          : [row.category, ...availableCategories];
                        const isExpense = row.type === 'expense';
                        const isCustomPickerOpen = customMonthRowId === row.rowId;
                        const billingMonthsKey = row.billingMonths.join(',');

                        const quarterlyPresetKeys = QUARTERLY_MONTH_PRESETS.map((p) =>
                          p.join(',')
                        );
                        const semiAnnualPresetKeys = SEMI_ANNUAL_MONTH_PRESETS.map((p) =>
                          p.join(',')
                        );
                        const hasCustomMonthSelection =
                          (row.frequency === 'quarterly' &&
                            !quarterlyPresetKeys.includes(billingMonthsKey)) ||
                          (row.frequency === 'semi_annual' &&
                            !semiAnnualPresetKeys.includes(billingMonthsKey)) ||
                          row.frequency === 'custom';

                        const showAmountBasisToggle =
                          isExpense &&
                          (row.frequency === 'quarterly' ||
                            row.frequency === 'semi_annual' ||
                            row.frequency === 'custom' ||
                            row.amountBasis === 'annual_split' ||
                            (row.fromMonthlyColumns &&
                              row.frequency === 'annual' &&
                              Math.abs(row.baseAnnualTotalDkk - row.baseUnitAmountDkk) > 0.01));

                        const colCount = showVatCol ? 9 : 8;

                        return (
                          <React.Fragment key={row.rowId}>
                            <tr
                              className={`hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors align-top ${
                                row.selected ? '' : 'opacity-50 bg-[#F8FAFC]/50 dark:bg-[#0F172A]/50'
                              }`}
                            >
                              <td className="py-2.5 pl-3 pr-2">
                                <input
                                  type="checkbox"
                                  aria-label={row.description}
                                  checked={row.selected}
                                  onChange={() => toggleRowSelected(row.rowId)}
                                  className="mt-1 rounded border-[#CBD5E1] dark:border-[#334155] accent-[#0F172A] dark:accent-[#93A8E8]"
                                />
                              </td>
                              <td className="py-2.5 px-2 tabular text-[11px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                                <div className="pt-1">{formatRowMonthSummary(row)}</div>
                              </td>
                              <td className="py-2.5 px-2 max-w-[195px]">
                                <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate pt-0.5">
                                  {row.description}
                                </div>
                                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                  {row.isSummaryRow ? (
                                    <span className="text-[#B45309] dark:text-[#FBBF24] font-medium">
                                      {da
                                        ? 'Sumrække (fravalgt automatisk)'
                                        : 'Summary row (auto-unchecked)'}
                                    </span>
                                  ) : row.autoMatchedRule ? (
                                    row.autoMatchedRule
                                  ) : da ? (
                                    'Standardkategori'
                                  ) : (
                                    'Default category'
                                  )}
                                </div>
                              </td>
                              {/* Explicit Income / Expense Dropdown */}
                              <td className="py-2.5 px-2 whitespace-nowrap">
                                <select
                                  value={row.type}
                                  onChange={(e) =>
                                    updateRowType(
                                      row.rowId,
                                      e.target.value as 'income' | 'expense'
                                    )
                                  }
                                  aria-label={`${da ? 'Type for' : 'Type for'} ${row.description}`}
                                  className={`h-7 px-2 text-[11.5px] font-medium bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded ${
                                    row.type === 'income'
                                      ? 'text-[#059669] dark:text-[#34D399]'
                                      : 'text-[#0F172A] dark:text-[#F1F5F9]'
                                  }`}
                                >
                                  <option value="income">{da ? 'Indtægt' : 'Income'}</option>
                                  <option value="expense">{da ? 'Udgift' : 'Expense'}</option>
                                </select>
                              </td>
                              {/* Expense Frequency & Billing Months Control */}
                              <td className="py-2.5 px-2 whitespace-nowrap">
                                {isExpense ? (
                                  <div className="flex flex-col gap-1 min-w-[144px]">
                                    <select
                                      value={row.frequency}
                                      onChange={(e) => {
                                        const val = e.target.value as CsvPaymentFrequency;
                                        if (val !== 'custom') {
                                          updateRowFrequency(row.rowId, val);
                                        }
                                      }}
                                      aria-label={`${
                                        da ? 'Frekvens for' : 'Frequency for'
                                      } ${row.description}`}
                                      className="h-7 px-2 text-[11.5px] font-medium bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9]"
                                    >
                                      <option value="monthly">
                                        {da ? 'Hver måned (12×)' : 'Monthly (12×)'}
                                      </option>
                                      <option value="quarterly">
                                        {da ? 'Kvartalsvis (4×)' : 'Quarterly (4×)'}
                                      </option>
                                      <option value="semi_annual">
                                        {da ? 'Halvårligt (2×)' : 'Semi-annually (2×)'}
                                      </option>
                                      <option value="annual">
                                        {da ? 'Årligt (1×)' : 'Annually (1×)'}
                                      </option>
                                      {row.frequency === 'custom' && (
                                        <option value="custom">
                                          {da
                                            ? `Udvalgte (${row.activeMonthCount} mdr.)`
                                            : `Custom (${row.activeMonthCount} mo)`}
                                        </option>
                                      )}
                                    </select>

                                    {/* Quarterly billing cycle selector */}
                                    {row.frequency === 'quarterly' && (
                                      <div className="flex items-center gap-1">
                                        <select
                                          value={
                                            hasCustomMonthSelection
                                              ? CUSTOM_MONTHS_OPTION_VALUE
                                              : billingMonthsKey
                                          }
                                          onChange={(e) => {
                                            if (e.target.value === CUSTOM_MONTHS_OPTION_VALUE) {
                                              setCustomMonthRowId(row.rowId);
                                              return;
                                            }
                                            const months = e.target.value
                                              .split(',')
                                              .map((n) => parseInt(n, 10));
                                            updateRowBillingMonths(row.rowId, months);
                                            if (isCustomPickerOpen) setCustomMonthRowId(null);
                                          }}
                                          aria-label={`${
                                            da ? 'Forfaldsmåneder for' : 'Billing months for'
                                          } ${row.description}`}
                                          className="h-6 px-1.5 text-[10.5px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#475569] dark:text-[#94A3B8] flex-1"
                                        >
                                          {QUARTERLY_MONTH_PRESETS.map((preset) => {
                                            const key = preset.join(',');
                                            const label = preset
                                              .map((m) => monthShort[m])
                                              .join('/');
                                            return (
                                              <option key={key} value={key}>
                                                {label}
                                              </option>
                                            );
                                          })}
                                          <option value={CUSTOM_MONTHS_OPTION_VALUE}>
                                            {hasCustomMonthSelection
                                              ? row.billingMonths
                                                  .map((m) => monthShort[m])
                                                  .join('/')
                                              : da
                                              ? 'Vælg andre måneder...'
                                              : 'Choose custom months...'}
                                          </option>
                                        </select>
                                        {hasCustomMonthSelection && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setCustomMonthRowId(
                                                isCustomPickerOpen ? null : row.rowId
                                              )
                                            }
                                            className="h-6 px-1.5 text-[10px] font-medium text-[#3A4C86] dark:text-[#93A8E8] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70"
                                          >
                                            {da ? 'Ret' : 'Edit'}
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {/* Semi-annual billing cycle selector */}
                                    {row.frequency === 'semi_annual' && (
                                      <div className="flex items-center gap-1">
                                        <select
                                          value={
                                            hasCustomMonthSelection
                                              ? CUSTOM_MONTHS_OPTION_VALUE
                                              : billingMonthsKey
                                          }
                                          onChange={(e) => {
                                            if (e.target.value === CUSTOM_MONTHS_OPTION_VALUE) {
                                              setCustomMonthRowId(row.rowId);
                                              return;
                                            }
                                            const months = e.target.value
                                              .split(',')
                                              .map((n) => parseInt(n, 10));
                                            updateRowBillingMonths(row.rowId, months);
                                            if (isCustomPickerOpen) setCustomMonthRowId(null);
                                          }}
                                          aria-label={`${
                                            da ? 'Forfaldsmåneder for' : 'Billing months for'
                                          } ${row.description}`}
                                          className="h-6 px-1.5 text-[10.5px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#475569] dark:text-[#94A3B8] flex-1"
                                        >
                                          {SEMI_ANNUAL_MONTH_PRESETS.map((preset) => {
                                            const key = preset.join(',');
                                            const label = `${monthShort[preset[0]]} & ${
                                              monthShort[preset[1]]
                                            }`;
                                            return (
                                              <option key={key} value={key}>
                                                {label}
                                              </option>
                                            );
                                          })}
                                          <option value={CUSTOM_MONTHS_OPTION_VALUE}>
                                            {hasCustomMonthSelection
                                              ? row.billingMonths
                                                  .map((m) => monthShort[m])
                                                  .join(' & ')
                                              : da
                                              ? 'Vælg andre måneder...'
                                              : 'Choose custom months...'}
                                          </option>
                                        </select>
                                        {hasCustomMonthSelection && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setCustomMonthRowId(
                                                isCustomPickerOpen ? null : row.rowId
                                              )
                                            }
                                            className="h-6 px-1.5 text-[10px] font-medium text-[#3A4C86] dark:text-[#93A8E8] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70"
                                          >
                                            {da ? 'Ret' : 'Edit'}
                                          </button>
                                        )}
                                      </div>
                                    )}

                                    {/* Annual single billing month selector */}
                                    {row.frequency === 'annual' && (
                                      <select
                                        value={row.billingMonths[0] ?? 0}
                                        onChange={(e) =>
                                          updateRowBillingMonths(row.rowId, [
                                            parseInt(e.target.value, 10),
                                          ])
                                        }
                                        aria-label={`${
                                          da ? 'Forfaldsmåned for' : 'Billing month for'
                                        } ${row.description}`}
                                        className="h-6 px-1.5 text-[10.5px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#475569] dark:text-[#94A3B8]"
                                      >
                                        {monthShort.map((mLabel, mIdx) => (
                                          <option key={mLabel} value={mIdx}>
                                            {da ? `Forfalder i ${mLabel}` : `Due in ${mLabel}`}
                                          </option>
                                        ))}
                                      </select>
                                    )}

                                    {/* Custom months edit trigger */}
                                    {row.frequency === 'custom' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCustomMonthRowId(
                                            isCustomPickerOpen ? null : row.rowId
                                          )
                                        }
                                        className="h-6 px-1.5 text-left text-[10.5px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[#3A4C86] dark:text-[#93A8E8] hover:bg-[#EDF1F5] dark:hover:bg-[#1E293B] transition-colors"
                                      >
                                        {da ? 'Redigér måneder' : 'Edit months'}
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="pt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                    <span>{getFrequencyLabel(row.frequency)}</span>
                                    <span className="block text-[10px] text-[#94A3B8] dark:text-[#64748B]">
                                      {da ? 'Skift til Udgift for forfald' : 'Switch to Expense to edit'}
                                    </span>
                                  </div>
                                )}
                              </td>
                              {/* Category Dropdown + Inline Add Custom */}
                              <td className="py-2.5 px-2 whitespace-nowrap">
                                <select
                                  value={row.category}
                                  onChange={(e) =>
                                    updateRowCategory(row.rowId, e.target.value)
                                  }
                                  aria-label={`${da ? 'Kategori for' : 'Category for'} ${row.description}`}
                                  className="h-7 px-2 text-[11.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] max-w-[155px]"
                                >
                                  {categoryOptions.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                  <option value={ADD_CUSTOM_CATEGORY_VALUE}>
                                    {da
                                      ? '+ Tilføj egen kategori/type...'
                                      : '+ Add custom category/type...'}
                                  </option>
                                </select>
                              </td>
                              <td className="py-2.5 px-2 whitespace-nowrap">
                                <select
                                  value={row.paymentTiming}
                                  onChange={(e) =>
                                    updateRowPaymentTiming(
                                      row.rowId,
                                      e.target.value as PaymentTiming
                                    )
                                  }
                                  aria-label={`${da ? 'Betalingsdag for' : 'Payment day for'} ${row.description}`}
                                  className="h-7 px-2 text-[11px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9]"
                                >
                                  {ALL_PAYMENT_TIMINGS.map((timing) => (
                                    <option key={timing} value={timing}>
                                      {getPaymentTimingShortLabel(timing, language)}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              {showVatCol && (
                                <td className="py-2.5 px-2 whitespace-nowrap">
                                  <select
                                    value={row.vatRateCode}
                                    onChange={(e) =>
                                      updateRowVatRate(
                                        row.rowId,
                                        e.target.value as VatRateCode
                                      )
                                    }
                                    aria-label={`${da ? 'Momssats for' : 'VAT rate for'} ${row.description}`}
                                    className="h-7 px-2 text-[11px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9]"
                                  >
                                    {ALL_VAT_RATES.map((rate) => (
                                      <option key={rate} value={rate}>
                                        {getVatRateShortLabel(rate, language)}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              )}
                              <td className="py-2.5 pl-2 pr-4 text-right tabular whitespace-nowrap">
                                <div
                                  className={`font-semibold ${
                                    row.type === 'income'
                                      ? 'text-[#059669] dark:text-[#34D399]'
                                      : 'text-[#0F172A] dark:text-[#F1F5F9]'
                                  }`}
                                >
                                  {formatMoney(signedPayment, currency, {
                                    eurRate,
                                    signed: true,
                                  })}
                                  <span className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                                    {getUnitSuffix(row.frequency)}
                                  </span>
                                </div>

                                <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                                  {row.activeMonthCount > 1 ? (
                                    <>
                                      <span>= </span>
                                      <span className="font-medium text-[#475569] dark:text-[#94A3B8]">
                                        {formatMoney(signedAnnual, currency, {
                                          eurRate,
                                          signed: true,
                                        })}
                                      </span>
                                      <span>/{da ? 'år' : 'yr'}</span>
                                    </>
                                  ) : (
                                    <span>
                                      {da ? '1× årligt' : '1× yearly'} ·{' '}
                                      {monthShort[row.billingMonths[0] ?? 0]}
                                    </span>
                                  )}
                                </div>

                                {showAmountBasisToggle && (
                                  <div
                                    role="group"
                                    aria-label={
                                      da
                                        ? 'Fortolkning af beløb'
                                        : 'Amount interpretation'
                                    }
                                    className="mt-1 inline-flex items-center p-0.5 rounded bg-[#EDF1F5] dark:bg-[#0F172A] border border-[#DFE5EC] dark:border-[#1E293B] text-[10px]"
                                  >
                                    <button
                                      type="button"
                                      aria-pressed={row.amountBasis === 'per_payment'}
                                      title={
                                        da
                                          ? 'CSV-beløbet betales hver gang ved forfald'
                                          : 'CSV amount is charged on each due date'
                                      }
                                      onClick={() =>
                                        updateRowAmountBasis(row.rowId, 'per_payment')
                                      }
                                      className={`px-1.5 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                                        row.amountBasis === 'per_payment'
                                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                                      }`}
                                    >
                                      {da ? 'Pr. gang' : 'Per due'}
                                    </button>
                                    <button
                                      type="button"
                                      aria-pressed={row.amountBasis === 'annual_split'}
                                      title={
                                        da
                                          ? 'Del CSV-beløbet som et årsbeløb på tværs af forfaldsmånederne'
                                          : 'Split CSV amount as an annual total across billing months'
                                      }
                                      onClick={() =>
                                        updateRowAmountBasis(row.rowId, 'annual_split')
                                      }
                                      className={`px-1.5 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                                        row.amountBasis === 'annual_split'
                                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                                      }`}
                                    >
                                      {da ? 'Del år' : 'Split yr'}
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>

                            {/* Optional expandable custom billing-month selector row */}
                            {isCustomPickerOpen && isExpense && (
                              <tr className="bg-[#F8FAFC] dark:bg-[#0F172A]">
                                <td colSpan={colCount} className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mr-1">
                                        {da
                                          ? `Vælg forfaldsmåneder for "${row.description}":`
                                          : `Select billing months for "${row.description}":`}
                                      </span>
                                      {monthShort.map((mLabel, mIdx) => {
                                        const active = row.billingMonths.includes(mIdx);
                                        return (
                                          <button
                                            key={mLabel}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() =>
                                              toggleCustomBillingMonth(row.rowId, mIdx)
                                            }
                                            className={`h-6 px-2 rounded text-[11px] font-medium border transition-colors ${
                                              active
                                                ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] border-[#0F172A] dark:border-[#94A3B8] text-[#FFFFFF]'
                                                : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                                            }`}
                                          >
                                            {mLabel}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setCustomMonthRowId(null)}
                                      className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline-offset-2 hover:underline"
                                    >
                                      {da ? 'Færdig' : 'Done'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] flex items-center justify-between gap-3">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => {
                setCustomMonthRowId(null);
                setStep(1);
              }}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{da ? 'Tilbage til mapning' : 'Back to Mapping'}</span>
            </button>
          ) : (
            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {da ? 'Aktivt budget:' : 'Target budget:'}{' '}
              <strong className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                {workspace.workspaceName}
              </strong>
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70"
            >
              {da ? 'Annullér' : 'Cancel'}
            </button>

            {step === 1 ? (
              <button
                type="button"
                disabled={!parsedCsv}
                onClick={handleProceedToReview}
                className="h-8 px-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
              >
                <span>
                  {showVatCol
                    ? da
                      ? 'Næste: Kategorisér & Moms'
                      : 'Next: Categorize & VAT'
                    : da
                    ? 'Næste: Kategorisér & Gennemse'
                    : 'Next: Categorize & Review'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedRows.length === 0}
                onClick={handleConfirmImport}
                className="h-8 px-4 rounded-md bg-[#059669] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#047857] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
              >
                {da
                  ? `Importér ${selectedRows.length} posteringer`
                  : `Import ${selectedRows.length} rows`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
