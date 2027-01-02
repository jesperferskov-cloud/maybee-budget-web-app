import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  ShieldCheck,
  Table2,
  Unlock,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../../types/budget';
import {
  buildBudgetReportModel,
  buildGoogleSheetsTsv,
  copyTextToClipboard,
  exportBudgetToDanishCsv,
  exportBudgetToExcel,
} from '../../utils/budgetExport';
import { formatMoney } from '../../utils/format';
import { getModeLabel } from '../../utils/i18n';
import { isBudgetLocked, unlockBudgetWithPassword } from '../../utils/vault';

interface ExportBudgetModalProps {
  isOpen: boolean;
  budgets: WorkspaceDataset[];
  defaultBudgetId?: string;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onClose: () => void;
  onPrintPdf: (workspace: WorkspaceDataset, includeTransactions: boolean) => void;
  onToast: (message: string) => void;
}

export const ExportBudgetModal: React.FC<ExportBudgetModalProps> = ({
  isOpen,
  budgets,
  defaultBudgetId,
  language,
  currency,
  eurRate,
  onClose,
  onPrintPdf,
  onToast,
}) => {
  const da = language === 'da';

  const [selectedId, setSelectedId] = useState<string>(defaultBudgetId ?? budgets[0]?.id ?? '');
  const [includeTransactions, setIncludeTransactions] = useState(false);

  // Ephemeral in-memory decrypted copies for password-protected budgets (never persisted)
  const [tempUnlockedMap, setTempUnlockedMap] = useState<Record<string, WorkspaceDataset>>({});
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);

  const [recentAction, setRecentAction] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const targetId =
        defaultBudgetId && budgets.some((b) => b.id === defaultBudgetId)
          ? defaultBudgetId
          : budgets[0]?.id ?? '';
      setSelectedId(targetId);
      setIncludeTransactions(false);
      setUnlockPassphrase('');
      setUnlockError('');
      setRecentAction(null);
    } else {
      // Clear ephemeral decrypted budgets from memory whenever modal closes
      setTempUnlockedMap({});
      setUnlockPassphrase('');
      setUnlockError('');
      setRecentAction(null);
    }
  }, [isOpen, defaultBudgetId, budgets]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeBudgets = useMemo(
    () => budgets.filter((b) => !b.archived),
    [budgets]
  );
  const archivedBudgets = useMemo(
    () => budgets.filter((b) => Boolean(b.archived)),
    [budgets]
  );

  const rawSelected = useMemo(
    () => budgets.find((b) => b.id === selectedId) ?? budgets[0],
    [budgets, selectedId]
  );

  const lockedOnDisk = isBudgetLocked(rawSelected);
  const effectiveWorkspace: WorkspaceDataset | undefined = rawSelected
    ? lockedOnDisk
      ? tempUnlockedMap[rawSelected.id]
      : rawSelected
    : undefined;

  const reportModel = useMemo(() => {
    if (!effectiveWorkspace) return null;
    return buildBudgetReportModel(effectiveWorkspace, language, currency, eurRate);
  }, [effectiveWorkspace, language, currency, eurRate]);

  if (!isOpen) return null;

  const handleUnlockForExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawSelected || !unlockPassphrase) return;
    setIsUnlocking(true);
    setUnlockError('');
    try {
      const decrypted = await unlockBudgetWithPassword(
        rawSelected,
        unlockPassphrase,
        language
      );
      setTempUnlockedMap((prev) => ({ ...prev, [rawSelected.id]: decrypted }));
      setUnlockPassphrase('');
    } catch (err) {
      setUnlockError(
        err instanceof Error
          ? err.message
          : da
          ? 'Forkert adgangskode.'
          : 'Incorrect password.'
      );
    } finally {
      setIsUnlocking(false);
    }
  };

  const handlePdfClick = () => {
    if (!effectiveWorkspace) return;
    onPrintPdf(effectiveWorkspace, includeTransactions);
  };

  const handleExcelClick = () => {
    if (!reportModel) return;
    const filename = exportBudgetToExcel(reportModel, { includeTransactions });
    setRecentAction(
      da ? `Excel-fil gemt (${filename})` : `Excel workbook saved (${filename})`
    );
    onToast(
      da
        ? `Excel-budget eksporteret lokalt (${filename}).`
        : `Excel budget exported locally (${filename}).`
    );
  };

  const handleCsvClick = () => {
    if (!reportModel) return;
    const filename = exportBudgetToDanishCsv(reportModel);
    setRecentAction(
      da ? `CSV-fil gemt (${filename})` : `CSV file saved (${filename})`
    );
    onToast(
      da
        ? `CSV eksporteret i dansk format (${filename}).`
        : `CSV exported with Danish formatting (${filename}).`
    );
  };

  const handleGoogleSheetsClick = async () => {
    if (!reportModel) return;
    const tsv = buildGoogleSheetsTsv(reportModel);
    await copyTextToClipboard(tsv);
    const toastText = da
      ? 'Kopieret — tryk Cmd+V (eller Ctrl+V) i Google Sheets'
      : 'Copied — press Cmd+V (or Ctrl+V) in Google Sheets';
    setRecentAction(toastText);
    onToast(toastText);
  };

  const txCount = effectiveWorkspace?.transactions.length ?? 0;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#0F172A]/40 dark:bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-budget-modal-title"
    >
      <div className="bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg w-full max-w-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-start justify-between gap-4">
          <div>
            <h2
              id="export-budget-modal-title"
              className="text-[16px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.015em]"
            >
              {da ? 'Eksportér budget' : 'Export budget'}
            </h2>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              {da
                ? 'Generér en kortfattet, bankklar rapport eller eksporter til Excel, CSV og Google Sheets — 100% lokalt.'
                : 'Generate a concise, bank-advisor-ready report or export to Excel, CSV, and Google Sheets — 100% locally.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={da ? 'Luk eksport' : 'Close export'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-5 bg-[#F8FAFC] dark:bg-[#0F172A]">
          {/* Step 1: Select Budget (Active or Archived) */}
          <section className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="export-budget-select"
                className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
              >
                {da ? 'Vælg budget til eksport' : 'Select budget to export'}
              </label>
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                {da
                  ? `${activeBudgets.length} aktive · ${archivedBudgets.length} arkiverede`
                  : `${activeBudgets.length} active · ${archivedBudgets.length} archived`}
              </span>
            </div>

            <select
              id="export-budget-select"
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setUnlockPassphrase('');
                setUnlockError('');
                setRecentAction(null);
              }}
              className="w-full h-9 px-3 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[13px] font-medium text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#172A3A] dark:focus:border-[#93A8E8]"
            >
              {activeBudgets.length > 0 && (
                <optgroup label={da ? 'Aktive budgetter' : 'Active budgets'}>
                  {activeBudgets.map((b) => {
                    const yr = b.lockedYear ?? b.annualPlan.year;
                    const lockedTag = isBudgetLocked(b)
                      ? da
                        ? ' · Beskyttet'
                        : ' · Locked'
                      : '';
                    return (
                      <option key={b.id} value={b.id}>
                        {b.workspaceName} ({getModeLabel(b.mode, language)} · {yr}
                        {lockedTag})
                      </option>
                    );
                  })}
                </optgroup>
              )}

              {archivedBudgets.length > 0 && (
                <optgroup label={da ? 'Arkiverede / ældre budgetter' : 'Archived / older budgets'}>
                  {archivedBudgets.map((b) => {
                    const yr = b.lockedYear ?? b.annualPlan.year;
                    const lockedTag = isBudgetLocked(b)
                      ? da
                        ? ' · Beskyttet'
                        : ' · Locked'
                      : '';
                    return (
                      <option key={b.id} value={b.id}>
                        {b.workspaceName} ({getModeLabel(b.mode, language)} · {yr} ·{' '}
                        {da ? 'Arkiveret' : 'Archived'}
                        {lockedTag})
                      </option>
                    );
                  })}
                </optgroup>
              )}
            </select>

            {/* Quick numeric preview when unlocked */}
            {reportModel && (
              <div className="pt-2.5 border-t border-[#F1F5F9] dark:border-[#1E293B] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11.5px] tabular">
                <div>
                  <div className="text-[#64748B] dark:text-[#94A3B8]">{da ? 'Budget år' : 'Budget year'}</div>
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                    {reportModel.year} · {currency}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] dark:text-[#94A3B8]">{da ? 'Indtægter/år' : 'Income/yr'}</div>
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                    {formatMoney(reportModel.annualSummary.totalIncomeDkk, currency, {
                      eurRate,
                      decimals: 0,
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] dark:text-[#94A3B8]">{da ? 'Udgifter/år' : 'Expenses/yr'}</div>
                  <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                    {formatMoney(reportModel.annualSummary.totalBudgetExpenseDkk, currency, {
                      eurRate,
                      decimals: 0,
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B] dark:text-[#94A3B8]">{da ? 'Fast overførsel' : 'Fixed transfer'}</div>
                  <div className="font-semibold text-[#157A5B] dark:text-[#34D399] mt-0.5">
                    {formatMoney(reportModel.effectiveFixedTransferMonthlyDkk, currency, {
                      eurRate,
                      decimals: 0,
                    })}
                    {da ? '/md.' : '/mo'}
                  </div>
                </div>
              </div>
            )}

            {/* Inline Password Unlock for Protected Budgets */}
            {rawSelected && lockedOnDisk && !effectiveWorkspace && (
              <form
                onSubmit={handleUnlockForExport}
                className="p-3.5 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] space-y-2.5"
              >
                <div className="flex items-start gap-2 text-[12px] text-[#0F172A] dark:text-[#F1F5F9]">
                  <Lock className="w-4 h-4 text-[#3A4C86] dark:text-[#93A8E8] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      {da
                        ? 'Dette budget er adgangskodebeskyttet'
                        : 'This budget is password-protected'}
                    </div>
                    <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      {da
                        ? 'Indtast adgangskoden for at dekryptere midlertidigt til eksport. Budgettet forbliver låst i din browser.'
                        : 'Enter the password to decrypt temporarily for export. The budget stays locked in local storage.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={unlockPassphrase}
                    onChange={(e) => setUnlockPassphrase(e.target.value)}
                    placeholder={da ? 'Indtast adgangskode' : 'Enter password'}
                    autoFocus
                    className="flex-1 h-8 px-2.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] text-[#0F172A] dark:text-[#F1F5F9]"
                    required
                  />
                  <button
                    type="submit"
                    disabled={isUnlocking}
                    className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>
                      {isUnlocking
                        ? da
                          ? 'Dekrypterer...'
                          : 'Decrypting...'
                        : da
                        ? 'Lås op til eksport'
                        : 'Unlock for export'}
                    </span>
                  </button>
                </div>

                {unlockError && (
                  <div className="text-[11.5px] text-[#B42840] dark:text-[#FB7185] font-medium">
                    {unlockError}
                  </div>
                )}
              </form>
            )}

            {rawSelected && lockedOnDisk && effectiveWorkspace && (
              <div className="text-[11.5px] text-[#157A5B] dark:text-[#34D399] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {da
                    ? 'Midlertidigt låst op til eksport — forbliver krypteret lokalt, når du lukker.'
                    : 'Temporarily unlocked for export — remains encrypted locally when you close.'}
                </span>
              </div>
            )}
          </section>

          {/* Step 2: PDF / Report Scope Toggle */}
          <section className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
            <div>
              <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {da ? 'Rapportomfang (PDF & Excel)' : 'Report Scope (PDF & Excel)'}
              </h3>
              <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {da
                  ? 'Standardrapporten holder sig på 2–3 overskuelige A4-sider uden app-menuer og rå transaktionslister.'
                  : 'The standard report stays within 2–3 concise A4 pages without app chrome or raw transaction dumps.'}
              </p>
            </div>

            <div className="space-y-2">
              <div
                className={`p-3 rounded-md border transition-colors ${
                  !includeTransactions
                    ? 'border-[#172A3A] dark:border-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0F172A]'
                    : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? 'Bankrådgiver-standard (Overblik + 12-mdr. matrix — 2–3 sider)'
                      : 'Bank advisor standard (Overview + 12-mo matrix — 2–3 pages)'}
                  </span>
                  <span className="text-[11px] font-medium text-[#157A5B] dark:text-[#34D399] whitespace-nowrap">
                    {da ? 'Anbefalet' : 'Recommended'}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                  {da
                    ? 'Side 1: 4 nøgletal, Lønkonto → Fast overførsel → Budgetkonto og månedlige slutsaldi. Side 2: 12-måneders budgetmatrix grupperet pr. kategori.'
                    : 'Page 1: 4 key KPIs, Salary → Fixed Transfer → Budget Account flow, and monthly closing balances. Page 2: 12-month budget matrix grouped by category.'}
                </p>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={includeTransactions}
                  onChange={(e) => setIncludeTransactions(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] dark:border-[#334155] accent-[#172A3A] dark:accent-[#93A8E8]"
                />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                    {da
                      ? 'Udvidet rapport (inkl. alle enkeltposteringer)'
                      : 'Extended report (include all individual transactions)'}
                    <span className="text-[11.5px] font-normal text-[#64748B] dark:text-[#94A3B8] ml-1.5 tabular">
                      · {txCount} {da ? 'posteringer' : 'entries'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {da
                      ? 'Tilføjer et separat bilag sidst i PDF-rapporten samt en ekstra fane i Excel.'
                      : 'Appends a separate transaction appendix to the PDF report and an extra sheet in Excel.'}
                  </p>
                </div>
              </label>
            </div>
          </section>

          {/* Step 3: Four Client-Side Export Formats */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {da ? 'Vælg eksportformat' : 'Choose export format'}
              </h3>
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {da ? '100% lokalt i din browser' : '100% local in your browser'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 1. PDF (Bankklar rapport) */}
              <div className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    <Printer className="w-4 h-4 text-[#172A3A] dark:text-[#F1F5F9] shrink-0" />
                    <span>{da ? 'PDF (Bankklar rapport)' : 'PDF (Bank-ready report)'}</span>
                  </div>
                  <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    {da
                      ? 'Rent A4-landskabslayout uden web-navigation — klar til bankrådgiver eller udskrift.'
                      : 'Crisp A4 landscape layout with zero web chrome — ready for a bank advisor or printing.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!reportModel}
                  onClick={handlePdfClick}
                  className="w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>{da ? 'Print / Gem som PDF' : 'Print / Save as PDF'}</span>
                </button>
              </div>

              {/* 2. Excel (.xlsx) */}
              <div className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    <FileSpreadsheet className="w-4 h-4 text-[#157A5B] dark:text-[#34D399] shrink-0" />
                    <span>Excel (.xlsx)</span>
                  </div>
                  <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    {da
                      ? 'To faner ("Overblik & Overførsel" + "12-Måneders Matrix") med rigtige talceller klar til formler.'
                      : 'Two tabs ("Overview & Transfer" + "12-Month Matrix") with real numeric cells ready for formulas.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!reportModel}
                  onClick={handleExcelClick}
                  className="w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0" />
                  <span>{da ? 'Download Excel (.xlsx)' : 'Download Excel (.xlsx)'}</span>
                </button>
              </div>

              {/* 3. CSV (.csv) */}
              <div className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    <Table2 className="w-4 h-4 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                    <span>CSV (.csv)</span>
                  </div>
                  <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    {da
                      ? 'UTF-8 BOM semikolon-separeret fil med dansk kommaformat — åbner rent i Excel og Apple Numbers.'
                      : 'UTF-8 BOM semicolon-delimited file with Danish comma decimals — opens cleanly in Excel & Numbers.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!reportModel}
                  onClick={handleCsvClick}
                  className="w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                  <span>{da ? 'Download CSV (.csv)' : 'Download CSV (.csv)'}</span>
                </button>
              </div>

              {/* 4. Google Sheets */}
              <div className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    <ExternalLink className="w-4 h-4 text-[#3A4C86] dark:text-[#93A8E8] shrink-0" />
                    <span>Google Sheets</span>
                  </div>
                  <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    {da
                      ? 'Kopierer 12-mdr. matrix + overblik til udklipsholder og åbner et nyt ark — uden cloud-login.'
                      : 'Copies the 12-mo matrix + summary to your clipboard and opens a blank sheet — no cloud sign-in.'}
                  </p>
                </div>
                {reportModel ? (
                  <a
                    href="https://sheets.new"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleGoogleSheetsClick}
                    className="w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#3A4C86] dark:text-[#93A8E8] shrink-0" />
                    <span>
                      {da
                        ? 'Kopiér & åbn i Google Sheets'
                        : 'Copy & open in Google Sheets'}
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] opacity-45 pointer-events-none whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#3A4C86] dark:text-[#93A8E8] shrink-0" />
                    <span>
                      {da
                        ? 'Kopiér & åbn i Google Sheets'
                        : 'Copy & open in Google Sheets'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {recentAction && (
              <div className="px-3.5 py-2.5 rounded-md bg-[#EDF7F3] dark:bg-[#052E23]/60 border border-[#B7E1D1] dark:border-[#14533E] text-[12px] text-[#157A5B] dark:text-[#34D399] flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{recentAction}</span>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {da
              ? 'Dine tal forlader ikke din enhed under eksport.'
              : 'Your figures never leave your device during export.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            {da ? 'Luk' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
