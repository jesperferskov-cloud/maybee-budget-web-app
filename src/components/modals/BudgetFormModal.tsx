import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FileSpreadsheet, Layers, Lock, X } from 'lucide-react';
import {
  BudgetMode,
  BusinessSubType,
  CurrencyCode,
  InitialBusinessFundingInput,
  LanguageCode,
  LoanAmortizationType,
  LoanRepaymentCadence,
} from '../../types/budget';
import { DOMAIN_THEME } from '../../utils/domainTheme';
import { getBusinessSubTypeLabel, t } from '../../utils/i18n';
import { LearningProgressStatus } from '../../utils/learningProgress';
import { BusinessUnlockPanel } from '../BusinessUnlockPanel';
import { SignedBalanceInput } from '../SignedBalanceInput';
import { parseBudgetYearOrNull } from '../../data/seedData';
import { computeStartupLoanSchedule, round2 } from '../../utils/calculations';
import { convertToDkk, formatMoney } from '../../utils/format';

interface BudgetFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'rename';
  isFirstBudget?: boolean;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  learningProgress: LearningProgressStatus;
  initialName?: string;
  initialSubtitle?: string;
  initialPeriod?: string;
  initialBudgetMode?: BudgetMode;
  onUnlockBusinessByBypass: () => void;
  onClose: () => void;
  onSubmit: (values: {
    workspaceName: string;
    entitySubtitle: string;
    periodLabel: string;
    budgetMode: BudgetMode;
    businessSubType?: BusinessSubType;
    startWithCsvImport?: boolean;
    initialOpeningBalanceDkk?: number;
    initialCreditLimitDkk?: number;
    initialBusinessFunding?: InitialBusinessFundingInput;
  }) => void;
}

export const BudgetFormModal: React.FC<BudgetFormModalProps> = ({
  isOpen,
  mode,
  isFirstBudget = false,
  language,
  currency,
  eurRate,
  learningProgress,
  initialName = '',
  initialSubtitle = '',
  initialPeriod = String(new Date().getFullYear()),
  initialBudgetMode = 'personal',
  onUnlockBusinessByBypass,
  onClose,
  onSubmit,
}) => {
  const defaultCurrentYear = String(new Date().getFullYear());
  const da = language === 'da';
  const businessUnlocked = learningProgress.isBusinessUnlocked;
  const [name, setName] = useState(initialName);
  const [subtitle, setSubtitle] = useState(initialSubtitle);
  const [period, setPeriod] = useState(initialPeriod);
  const [periodTouched, setPeriodTouched] = useState(false);
  const [budgetMode, setBudgetMode] = useState<BudgetMode>(
    initialBudgetMode === 'smb' && businessUnlocked ? 'smb' : 'personal'
  );
  const [businessSubType, setBusinessSubType] = useState<BusinessSubType>('operating');
  const [startMethod, setStartMethod] = useState<'zero' | 'csv'>('zero');
  const [openingBalanceDkk, setOpeningBalanceDkk] = useState<number>(0);
  const [creditLimitDkk, setCreditLimitDkk] = useState<number>(0);
  const [showBusinessGate, setShowBusinessGate] = useState(false);

  // Business structured funding state (stored as display currency strings for clean typing)
  const [equityInput, setEquityInput] = useState('');
  const [grantsOrInvestorInput, setGrantsOrInvestorInput] = useState('');
  const [bankLoanInput, setBankLoanInput] = useState('');
  const [loanTermMonthsInput, setLoanTermMonthsInput] = useState('36');
  const [loanInterestPctInput, setLoanInterestPctInput] = useState('5.5');
  const [loanCadence, setLoanCadence] = useState<LoanRepaymentCadence>('monthly');
  const [loanType, setLoanType] = useState<LoanAmortizationType>('annuity');
  const [loanGraceMonthsInput, setLoanGraceMonthsInput] = useState('0');
  const [loanOriginationFeeInput, setLoanOriginationFeeInput] = useState('');
  const [creditLineInput, setCreditLineInput] = useState('');
  const [liquidityReserveInput, setLiquidityReserveInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setSubtitle(initialSubtitle);
      setPeriod(initialPeriod || defaultCurrentYear);
      setPeriodTouched(false);
      const wantsBusiness = initialBudgetMode === 'smb';
      if (wantsBusiness && !businessUnlocked) {
        setBudgetMode('personal');
        setShowBusinessGate(true);
      } else {
        setBudgetMode(wantsBusiness ? 'smb' : 'personal');
        setShowBusinessGate(false);
      }
      setBusinessSubType('operating');
      setStartMethod('zero');
      setOpeningBalanceDkk(0);
      setCreditLimitDkk(0);
      setEquityInput('');
      setGrantsOrInvestorInput('');
      setBankLoanInput('');
      setLoanTermMonthsInput('36');
      setLoanInterestPctInput('5.5');
      setLoanCadence('monthly');
      setLoanType('annuity');
      setLoanGraceMonthsInput('0');
      setLoanOriginationFeeInput('');
      setCreditLineInput('');
      setLiquidityReserveInput('');
    }
  }, [
    isOpen,
    initialName,
    initialSubtitle,
    initialPeriod,
    initialBudgetMode,
    businessUnlocked,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const parseNonNegDisplayToDkk = (raw: string): number => {
    const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
    if (!cleaned) return 0;
    const num = parseFloat(cleaned);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return round2(convertToDkk(num, currency, eurRate));
  };

  const parsedEquityDkk = parseNonNegDisplayToDkk(equityInput);
  const parsedGrantsOrInvestorDkk = parseNonNegDisplayToDkk(grantsOrInvestorInput);
  const parsedBankLoanDkk = parseNonNegDisplayToDkk(bankLoanInput);
  const parsedCreditLineDkk = parseNonNegDisplayToDkk(creditLineInput);
  const parsedLiquidityReserveDkk = parseNonNegDisplayToDkk(liquidityReserveInput);
  const parsedLoanOriginationFeeDkk = parseNonNegDisplayToDkk(loanOriginationFeeInput);
  const parsedLoanTermMonths = (() => {
    const n = Math.round(parseFloat(loanTermMonthsInput.replace(',', '.')));
    return Number.isFinite(n) && n >= 1 ? Math.min(360, n) : 36;
  })();
  const parsedLoanInterestPct = (() => {
    const n = parseFloat(loanInterestPctInput.replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? Math.min(50, n) : 0;
  })();
  const parsedLoanGraceMonths = (() => {
    const n = Math.round(parseFloat(loanGraceMonthsInput.replace(',', '.')));
    return Number.isFinite(n) && n > 0
      ? Math.min(n, Math.max(0, parsedLoanTermMonths - 1))
      : 0;
  })();

  const totalCashEquityAndLoanDkk = round2(
    parsedEquityDkk + parsedGrantsOrInvestorDkk + parsedBankLoanDkk
  );
  const totalBusinessFundingDkk = round2(
    totalCashEquityAndLoanDkk + parsedCreditLineDkk
  );

  const loanPreviewSchedule = useMemo(
    () =>
      computeStartupLoanSchedule({
        startingCapitalDkk: parsedEquityDkk,
        externalFinancingDkk: round2(
          parsedBankLoanDkk + parsedCreditLineDkk + parsedGrantsOrInvestorDkk
        ),
        bankLoanDkk: parsedBankLoanDkk,
        bankLoanTermMonths: parsedLoanTermMonths,
        bankLoanInterestRatePct: parsedLoanInterestPct,
        bankLoanCadence: loanCadence,
        bankLoanType: loanType,
        bankLoanGraceMonths: parsedLoanGraceMonths,
        bankLoanOriginationFeeDkk: parsedLoanOriginationFeeDkk,
        creditLineDkk: parsedCreditLineDkk,
        grantsOrInvestorDkk: parsedGrantsOrInvestorDkk,
        items: [],
      }),
    [
      parsedEquityDkk,
      parsedGrantsOrInvestorDkk,
      parsedBankLoanDkk,
      parsedLoanTermMonths,
      parsedLoanInterestPct,
      loanCadence,
      loanType,
      parsedLoanGraceMonths,
      parsedLoanOriginationFeeDkk,
      parsedCreditLineDkk,
    ]
  );

  if (!isOpen) return null;

  const activePeriodText = period.trim() || defaultCurrentYear;
  const defaultNameSuggestion =
    budgetMode === 'personal'
      ? da
        ? `Privatbudget ${activePeriodText}`
        : `Personal Budget ${activePeriodText}`
      : da
      ? `Virksomhedsbudget ${activePeriodText}`
      : `Business Budget ${activePeriodText}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName = name.trim() || defaultNameSuggestion;
    const isBusinessCreate = mode === 'create' && budgetMode === 'smb';
    const initialBusinessFunding: InitialBusinessFundingInput | undefined = isBusinessCreate
      ? {
          equityDkk: parsedEquityDkk,
          grantsOrInvestorDkk: parsedGrantsOrInvestorDkk,
          bankLoanDkk: parsedBankLoanDkk,
          bankLoanTermMonths: parsedBankLoanDkk > 0 ? parsedLoanTermMonths : undefined,
          bankLoanInterestRatePct: parsedBankLoanDkk > 0 ? parsedLoanInterestPct : undefined,
          bankLoanCadence: parsedBankLoanDkk > 0 ? loanCadence : undefined,
          bankLoanType: parsedBankLoanDkk > 0 ? loanType : undefined,
          bankLoanGraceMonths: parsedBankLoanDkk > 0 ? parsedLoanGraceMonths : undefined,
          bankLoanOriginationFeeDkk:
            parsedBankLoanDkk > 0 ? parsedLoanOriginationFeeDkk : undefined,
          creditLineDkk: parsedCreditLineDkk,
          initialLiquidityReserveDkk: parsedLiquidityReserveDkk,
        }
      : undefined;

    onSubmit({
      workspaceName: resolvedName,
      entitySubtitle: subtitle.trim(),
      periodLabel: activePeriodText,
      budgetMode,
      businessSubType: budgetMode === 'smb' ? businessSubType : undefined,
      startWithCsvImport: mode === 'create' ? startMethod === 'csv' : false,
      initialOpeningBalanceDkk:
        mode === 'create' && budgetMode === 'personal' ? openingBalanceDkk : 0,
      initialCreditLimitDkk:
        mode === 'create'
          ? budgetMode === 'smb'
            ? parsedCreditLineDkk
            : creditLimitDkk
          : undefined,
      initialBusinessFunding,
    });
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#0F172A]/40 dark:bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-form-title"
    >
      <div className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg w-full max-w-lg flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-3">
          <div>
            <h2 id="budget-form-title" className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {mode === 'create'
                ? isFirstBudget
                  ? da
                    ? 'Opret dit første budget'
                    : 'Create your first budget'
                  : t(language, 'createBudgetTitle')
                : t(language, 'renameBudgetTitle')}
            </h2>
            {mode === 'create' && (
              <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {da
                  ? 'Privat og Virksomhed holdes helt adskilt i lokal lagring.'
                  : 'Personal and Business are kept strictly separated in local storage.'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(language, 'cancel')}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4 overflow-y-auto">
          {mode === 'create' && (
            <div className="px-3.5 py-2.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              {da
                ? 'maybee budget er skabt til at lære, øve og afprøve "hvad nu hvis"-scenarier i dit budget. Alle data gemmes lokalt og sikkert på din egen enhed.'
                : 'maybee budget is built for learning, practicing, and testing "what if" scenarios in budget planning. All data stays stored locally and safely on your device.'}
            </div>
          )}

          {mode === 'create' && (
            <div className="flex flex-col gap-3">
              <div>
                <div className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1.5">
                  {da ? 'Vælg budgettype' : 'Choose budget domain'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Card 1: Privat (Primary / Default) */}
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetMode('personal');
                      setShowBusinessGate(false);
                    }}
                    className={`p-3.5 rounded-md border text-left transition-colors ${
                      budgetMode === 'personal'
                        ? `${DOMAIN_THEME.personal.activeBorder} ${DOMAIN_THEME.personal.surfaceTint}`
                        : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-[2px] ${DOMAIN_THEME.personal.swatch}`}
                        />
                        <span>{t(language, 'modePersonal')}</span>
                      </div>
                      <span className="text-[10.5px] font-medium text-[#6B5E4F] dark:text-[#D6C7B5] whitespace-nowrap">
                        {!businessUnlocked
                          ? da
                            ? 'Anbefalet'
                            : 'Default'
                          : da
                          ? 'Primær'
                          : 'Primary'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1.5 leading-relaxed">
                      {t(language, 'budgetModePersonalDesc')}
                    </div>
                  </button>

                  {/* Card 2: Virksomhed (Secondary) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (businessUnlocked) {
                        setBudgetMode('smb');
                        setShowBusinessGate(false);
                      } else {
                        setShowBusinessGate((prev) => !prev);
                      }
                    }}
                    className={`p-3.5 rounded-md border text-left transition-colors ${
                      budgetMode === 'smb'
                        ? `${DOMAIN_THEME.smb.activeBorder} ${DOMAIN_THEME.smb.surfaceTint}`
                        : !businessUnlocked
                        ? 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {businessUnlocked ? (
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-[2px] ${DOMAIN_THEME.smb.swatch}`}
                          />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                        )}
                        <span>{t(language, 'modeSmb')}</span>
                      </div>
                      {!businessUnlocked ? (
                        <span className="text-[10.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8] whitespace-nowrap">
                          {da ? 'Lås op' : 'Unlock'}
                        </span>
                      ) : learningProgress.unlockedReason === 'practice' ? (
                        <span className="text-[10.5px] font-medium text-[#157A5B] dark:text-[#34D399] whitespace-nowrap">
                          {da ? 'Låst op' : 'Unlocked'}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1.5 leading-relaxed">
                      {t(language, 'budgetModeSmbDesc')}
                    </div>
                  </button>
                </div>
              </div>

              {!businessUnlocked && showBusinessGate && (
                <BusinessUnlockPanel
                  language={language}
                  progress={learningProgress}
                  compact
                  onUnlockByBypass={() => {
                    onUnlockBusinessByBypass();
                    setBudgetMode('smb');
                    setShowBusinessGate(false);
                  }}
                />
              )}

              {budgetMode === 'smb' && businessUnlocked && (
                <div className="p-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] mb-2">
                    {da
                      ? 'Startvisning for virksomhedsbudget (begge kobles sammen)'
                      : 'Initial business budget view (both stay linked)'}
                  </div>
                  <div
                    role="group"
                    aria-label={da ? 'Virksomhedsbudget-type' : 'Business budget view'}
                    className="grid grid-cols-2 gap-1.5 p-1 bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-lg"
                  >
                    {(['operating', 'startup'] as const).map((sub) => {
                      const active = businessSubType === sub;
                      return (
                        <button
                          key={sub}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setBusinessSubType(sub)}
                          className={`p-2.5 rounded-md text-left transition-all ${
                            active
                              ? 'bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] shadow-sm ring-1 ring-[#0F172A]/15 dark:ring-[#F1F5F9]/20'
                              : 'bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#334155]/70'
                          }`}
                        >
                          <div
                            className={`text-[12px] ${
                              active ? 'font-semibold text-[#FFFFFF]' : 'font-medium text-[#0F172A] dark:text-[#F1F5F9]'
                            }`}
                          >
                            {getBusinessSubTypeLabel(sub, language)}
                          </div>
                          <div
                            className={`text-[10.5px] mt-0.5 leading-snug ${
                              active ? 'text-[#CBD5E1] dark:text-[#334155]' : 'text-[#64748B] dark:text-[#94A3B8]'
                            }`}
                          >
                            {sub === 'operating'
                              ? da
                                ? 'Løbende OPEX, løn, 25% moms & skattereserve'
                                : 'Recurring OPEX, payroll, 25% VAT & tax reserve'
                              : da
                              ? 'Debet (anvendelse) & Kredit (finansiering) ved opstart'
                              : 'Debit (uses) & Credit (financing) at startup'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="budget-name-input"
              className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
            >
              {t(language, 'budgetNameLabel')}
            </label>
            <input
              id="budget-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                const nextVal = e.target.value;
                setName(nextVal);
                if (!periodTouched) {
                  const detectedYear = parseBudgetYearOrNull(nextVal);
                  if (detectedYear !== null) {
                    setPeriod(String(detectedYear));
                  }
                }
              }}
              placeholder={defaultNameSuggestion}
              autoFocus
              required={mode === 'rename'}
              className="w-full h-9 px-3 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="budget-subtitle-input"
                className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
              >
                {t(language, 'budgetSubtitleLabel')}
              </label>
              <input
                id="budget-subtitle-input"
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={
                  budgetMode === 'personal'
                    ? da
                      ? 'f.eks. Husstand · Fælles budgetkonto'
                      : 'e.g. Household · Shared budget'
                    : t(language, 'budgetSubtitlePlaceholder')
                }
                className="w-full h-9 px-3 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
              />
            </div>

            <div>
              <label
                htmlFor="budget-period-input"
                className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
              >
                {t(language, 'budgetPeriodLabel')}
              </label>
              <input
                id="budget-period-input"
                type="text"
                value={period}
                onChange={(e) => {
                  setPeriodTouched(true);
                  setPeriod(e.target.value);
                }}
                placeholder={defaultCurrentYear}
                className="w-full h-9 px-3 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          {mode === 'create' && budgetMode === 'personal' && (
            <div className="p-3.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-2.5">
              <div>
                <label
                  htmlFor="budget-modal-opening-balance"
                  className="block text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                >
                  {da
                    ? 'Nuværende saldo på budgetkonto (valgfri)'
                    : 'Current budget account balance (optional)'}
                </label>
                <p className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {da
                    ? 'Angiv faktisk saldo som overskud (+) eller underskud (−). Tilføj evt. en aftalt kreditramme nedenfor for at beregne disponibel buffer.'
                    : 'Enter actual account balance as surplus (+) or deficit (−). Optionally add an agreed credit limit below to calculate your available buffer.'}
                </p>
              </div>
              <SignedBalanceInput
                id="budget-modal-opening-balance"
                valueDkk={openingBalanceDkk}
                currency={currency}
                eurRate={eurRate}
                language={language}
                onDraftChangeDkk={setOpeningBalanceDkk}
                onCommitDkk={setOpeningBalanceDkk}
                showCreditLimit
                creditLimitDkk={creditLimitDkk}
                onCreditLimitDraftChangeDkk={setCreditLimitDkk}
                onCreditLimitCommitDkk={setCreditLimitDkk}
                showResultSummary
              />
            </div>
          )}

          {mode === 'create' && budgetMode === 'smb' && (
            <div className="p-3.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-3">
              <div>
                <div className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {da
                    ? 'Opstartskapital & finansiering (valgfrit)'
                    : 'Startup capital & financing (optional)'}
                </div>
                <p className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {da
                    ? 'Angiv hvor virksomhedens opstartslikviditet kommer fra. Afdrag, renter og likviditetsreserve synkroniseres automatisk fra Etableringsbudget til Driftsbudget uden dobbeltregning.'
                    : 'Capture where startup liquidity comes from. Principal, interest, and liquidity reserve sync automatically from Startup Budget to Operating Budget with zero double-counting.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="biz-equity-input"
                    className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                  >
                    {da
                      ? `Egenkapital / egen opsparing (${currency})`
                      : `Equity / own savings (${currency})`}
                  </label>
                  <input
                    id="biz-equity-input"
                    type="number"
                    min="0"
                    step="any"
                    value={equityInput}
                    onChange={(e) => setEquityInput(e.target.value)}
                    placeholder="0"
                    className="w-full h-8 px-2.5 text-[12.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="biz-grants-input"
                    className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                  >
                    {da
                      ? `Tilskud / investorindskud (${currency}, valgfri)`
                      : `Grants / investor equity (${currency}, optional)`}
                  </label>
                  <input
                    id="biz-grants-input"
                    type="number"
                    min="0"
                    step="any"
                    value={grantsOrInvestorInput}
                    onChange={(e) => setGrantsOrInvestorInput(e.target.value)}
                    placeholder="0"
                    className="w-full h-8 px-2.5 text-[12.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                </div>
              </div>

              {/* Virksomhedslån i banken + full amortization terms */}
              <div className="p-2.5 rounded-md bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label
                      htmlFor="biz-loan-input"
                      className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                    >
                      {da
                        ? `Virksomhedslån i banken (${currency})`
                        : `Business bank loan (${currency})`}
                    </label>
                    <input
                      id="biz-loan-input"
                      type="number"
                      min="0"
                      step="any"
                      value={bankLoanInput}
                      onChange={(e) => setBankLoanInput(e.target.value)}
                      placeholder="0"
                      className="w-full h-8 px-2.5 text-[12.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="biz-loan-type"
                      className="block text-[11.5px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                    >
                      {da ? 'Lånetype' : 'Loan type'}
                    </label>
                    <select
                      id="biz-loan-type"
                      value={loanType}
                      onChange={(e) =>
                        setLoanType(e.target.value as LoanAmortizationType)
                      }
                      className="w-full h-8 px-2 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      <option value="annuity">
                        {da ? 'Annuitet (fast ydelse)' : 'Annuity (fixed payment)'}
                      </option>
                      <option value="serial">
                        {da ? 'Serielån (fast afdrag)' : 'Serial loan (fixed principal)'}
                      </option>
                    </select>
                  </div>
                </div>

                {parsedBankLoanDkk > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                    <div>
                      <label
                        htmlFor="biz-loan-term"
                        className="block text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1"
                      >
                        {da ? 'Løbetid (md.)' : 'Term (mo)'}
                      </label>
                      <input
                        id="biz-loan-term"
                        type="number"
                        min="1"
                        max="360"
                        step="1"
                        value={loanTermMonthsInput}
                        onChange={(e) => setLoanTermMonthsInput(e.target.value)}
                        className="w-full h-7 px-2 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="biz-loan-rate"
                        className="block text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1"
                      >
                        {da ? 'Rente (% p.a.)' : 'Interest (%)'}
                      </label>
                      <input
                        id="biz-loan-rate"
                        type="number"
                        min="0"
                        max="50"
                        step="0.1"
                        value={loanInterestPctInput}
                        onChange={(e) => setLoanInterestPctInput(e.target.value)}
                        className="w-full h-7 px-2 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="biz-loan-cadence"
                        className="block text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1"
                      >
                        {da ? 'Terminsrytme' : 'Cadence'}
                      </label>
                      <select
                        id="biz-loan-cadence"
                        value={loanCadence}
                        onChange={(e) =>
                          setLoanCadence(e.target.value as LoanRepaymentCadence)
                        }
                        className="w-full h-7 px-1.5 text-[11.5px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9]"
                      >
                        <option value="monthly">{da ? 'Månedlig' : 'Monthly'}</option>
                        <option value="quarterly">{da ? 'Kvartalsvis' : 'Quarterly'}</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="biz-loan-grace"
                        className="block text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1"
                      >
                        {da ? 'Afdragsfri (md.)' : 'Grace (mo)'}
                      </label>
                      <input
                        id="biz-loan-grace"
                        type="number"
                        min="0"
                        max="120"
                        step="1"
                        value={loanGraceMonthsInput}
                        onChange={(e) => setLoanGraceMonthsInput(e.target.value)}
                        className="w-full h-7 px-2 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-4">
                      <label
                        htmlFor="biz-loan-fee"
                        className="block text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1"
                      >
                        {da
                          ? `Stiftelsesomkostning / gebyr (${currency}, valgfri — kobles til Debet)`
                          : `Loan origination fee (${currency}, optional — linked to Debit)`}
                      </label>
                      <input
                        id="biz-loan-fee"
                        type="number"
                        min="0"
                        step="any"
                        value={loanOriginationFeeInput}
                        onChange={(e) => setLoanOriginationFeeInput(e.target.value)}
                        placeholder="0"
                        className="w-full h-7 px-2 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded text-[#0F172A] dark:text-[#F1F5F9] tabular placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-4 text-[11px] text-[#334155] dark:text-[#CBD5E1] flex flex-wrap items-center justify-between gap-1 bg-[#F8FAFC] dark:bg-[#0F172A] px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#1E293B]">
                      <span>
                        {da
                          ? 'Afdrag & Renter synkroniseres til Driftsbudget (0% moms):'
                          : 'Principal & Interest sync to Operating Budget (0% VAT):'}
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                        {formatMoney(loanPreviewSchedule.firstPeriodPaymentDkk, currency, {
                          eurRate,
                          decimals: 0,
                        })}
                        /{loanCadence === 'quarterly' ? (da ? 'kv.' : 'qtr') : da ? 'md.' : 'mo'}
                        {loanType === 'serial' &&
                          loanPreviewSchedule.lastPeriodPaymentDkk <
                            loanPreviewSchedule.firstPeriodPaymentDkk && (
                            <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">
                              {' → '}
                              {formatMoney(
                                loanPreviewSchedule.lastPeriodPaymentDkk,
                                currency,
                                { eurRate, decimals: 0 }
                              )}
                            </span>
                          )}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Kassekredit (Credit facility — available buffer, NOT equity) + Initial Reserve */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="biz-creditline-input"
                    className="block text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] mb-1"
                  >
                    {da
                      ? `Kassekredit / aftalt kreditramme (${currency})`
                      : `Overdraft / agreed credit line (${currency})`}
                  </label>
                  <input
                    id="biz-creditline-input"
                    type="number"
                    min="0"
                    step="any"
                    value={creditLineInput}
                    onChange={(e) => setCreditLineInput(e.target.value)}
                    placeholder="0"
                    className="w-full h-8 px-2.5 text-[12.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                  <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                    {da
                      ? 'Vises som disponibel buffer (ikke egenkapital)'
                      : 'Tracked as available buffer (not equity)'}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="biz-reserve-input"
                      className="text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1]"
                    >
                      {da
                        ? `Likviditetsreserve (${currency}, valgfri)`
                        : `Liquidity reserve (${currency}, optional)`}
                    </label>
                    {parsedEquityDkk > 0 && (
                      <button
                        type="button"
                        onClick={() => setLiquidityReserveInput(equityInput)}
                        className="text-[10.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] underline underline-offset-2 whitespace-nowrap"
                      >
                        {da ? '= egenkapital' : '= equity'}
                      </button>
                    )}
                  </div>
                  <input
                    id="biz-reserve-input"
                    type="number"
                    min="0"
                    step="any"
                    value={liquidityReserveInput}
                    onChange={(e) => setLiquidityReserveInput(e.target.value)}
                    placeholder="0"
                    className="w-full h-8 px-2.5 text-[12.5px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] tabular placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B]"
                  />
                  <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                    {da
                      ? 'Flow til Driftsbudget som Startsaldo (Primo)'
                      : 'Flows to Operating Budget as Opening balance'}
                  </div>
                </div>
              </div>

              {totalBusinessFundingDkk > 0 && (
                <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  <span>
                    {da ? 'Kontant opstartskapital:' : 'Cash startup capital:'}{' '}
                    <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                      {formatMoney(totalCashEquityAndLoanDkk, currency, {
                        eurRate,
                        decimals: 0,
                      })}
                    </strong>
                    {parsedCreditLineDkk > 0 && (
                      <>
                        {' · '}
                        {da ? 'Kreditbuffer:' : 'Credit buffer:'}{' '}
                        <strong className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular">
                          {formatMoney(parsedCreditLineDkk, currency, {
                            eurRate,
                            decimals: 0,
                          })}
                        </strong>
                      </>
                    )}
                  </span>
                  <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] tabular whitespace-nowrap">
                    {da ? 'Samlet finansiering (Kredit):' : 'Total financing (Credit):'}{' '}
                    {formatMoney(totalBusinessFundingDkk, currency, {
                      eurRate,
                      decimals: 0,
                    })}
                  </span>
                </div>
              )}
            </div>
          )}

          {mode === 'create' && (
            <div>
              <div className="text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1.5">
                {da ? 'Hvordan vil du starte?' : 'How would you like to start?'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setStartMethod('zero')}
                  className={`p-3 rounded-md border text-left transition-colors ${
                    startMethod === 'zero'
                      ? 'border-[#172A3A] dark:border-[#94A3B8] bg-[#F7F9FB] dark:bg-[#0F172A]'
                      : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111C28] dark:text-[#F1F5F9]">
                    <Layers className="w-3.5 h-3.5 text-[#172A3A] dark:text-[#F1F5F9]" />
                    <span>
                      {da
                        ? `Manuel opstart (${formatMoney(0, currency, { eurRate })})`
                        : `Manual setup (${formatMoney(0, currency, { eurRate })})`}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-snug">
                    {da
                      ? 'Start fra nul og vælg mellem trinvis opsætning eller fuldt overblik.'
                      : 'Start from zero and choose guided setup or full workspace.'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setStartMethod('csv')}
                  className={`p-3 rounded-md border text-left transition-colors ${
                    startMethod === 'csv'
                      ? 'border-[#172A3A] dark:border-[#94A3B8] bg-[#F7F9FB] dark:bg-[#0F172A]'
                      : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111C28] dark:text-[#F1F5F9]">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399]" />
                    <span>{da ? 'Importér CSV' : 'Import CSV'}</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-snug">
                    {da
                      ? 'Indlæs bankudtog eller 12-mdr. budgetark direkte.'
                      : 'Upload a bank statement or 12-month budget CSV directly.'}
                  </div>
                </button>
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
              <span>{t(language, 'builderBack')}</span>
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]"
            >
              {mode === 'create'
                ? startMethod === 'csv'
                  ? da
                    ? 'Opret & importér CSV'
                    : 'Create & import CSV'
                  : t(language, 'createBudgetSubmit')
                : t(language, 'renameBudgetSubmit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
