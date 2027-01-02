import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Check,
  Download,
  FileDown,
  FileSpreadsheet,
  FlaskConical,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { LanguageCode, LedgerState, WorkspaceDataset } from '../../types/budget';
import { exportWorkspaceToCsv } from '../../utils/csv';
import { DOMAIN_THEME } from '../../utils/domainTheme';
import { formatMoney } from '../../utils/format';
import { getModeLabel } from '../../utils/i18n';
import {
  getBudgetPartition,
  getLocalStorageUsageBytes,
  getPartitionBudgets,
  getPartitionStorageUsageBytes,
  StoragePartition,
} from '../../utils/storage';
import {
  createEncryptedVaultJson,
  createPlainVaultJson,
  createSingleBudgetEncryptedVaultJson,
  decryptVaultEnvelope,
  inspectVaultFileText,
  isBudgetLocked,
  RestoredVaultData,
  triggerJsonDownload,
  VaultInspectResult,
} from '../../utils/vault';

interface DataVaultModalProps {
  isOpen: boolean;
  language?: LanguageCode;
  fullState: LedgerState;
  activeWorkspace?: WorkspaceDataset;
  onClose: () => void;
  onRestoreVault: (restored: RestoredVaultData) => void;
  onResetActiveBudget: () => void;
  onWipePartition: (partition: StoragePartition) => void;
  onWipeAllData: () => void;
  onLoadTestPersonalBudget: () => void;
  onResetTestModeAll: () => void;
  onOpenBudget: (budgetId: string) => void;
  onArchiveBudget: (budgetId: string) => void;
  onRestoreArchivedBudget: (budgetId: string) => void;
  onRequestLockBudget: (budget: WorkspaceDataset) => void;
  onRequestUnlockBudget: (budget: WorkspaceDataset) => void;
  onOpenExportForBudget: (budgetId: string) => void;
  onOpenImportCsv?: () => void;
}

export const DataVaultModal: React.FC<DataVaultModalProps> = ({
  isOpen,
  language = 'da',
  fullState,
  activeWorkspace,
  onClose,
  onRestoreVault,
  onResetActiveBudget,
  onWipePartition,
  onWipeAllData,
  onLoadTestPersonalBudget,
  onResetTestModeAll,
  onOpenBudget,
  onArchiveBudget,
  onRestoreArchivedBudget,
  onRequestLockBudget,
  onRequestUnlockBudget,
  onOpenExportForBudget,
  onOpenImportCsv,
}) => {
  const da = language === 'da';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [archiveTab, setArchiveTab] = useState<'active' | 'archived'>('active');
  const [singleArchiveExportId, setSingleArchiveExportId] = useState<string | null>(null);
  const [singleArchivePass, setSingleArchivePass] = useState('');
  const [singleArchiveError, setSingleArchiveError] = useState('');
  const [singleArchiveSuccess, setSingleArchiveSuccess] = useState('');
  const [isSingleArchiveExporting, setIsSingleArchiveExporting] = useState(false);

  const defaultPartition: StoragePartition = activeWorkspace
    ? getBudgetPartition(activeWorkspace.mode)
    : 'personal';

  // Export state
  const [exportPartition, setExportPartition] = useState<StoragePartition>(defaultPartition);
  const [exportFormat, setExportFormat] = useState<'encrypted' | 'plain'>('encrypted');
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [exportConfirm, setExportConfirm] = useState('');
  const [exportError, setExportError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Restore state
  const [isDraggingJson, setIsDraggingJson] = useState(false);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [inspected, setInspected] = useState<VaultInspectResult | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [isDecrypting, setIsDecrypting] = useState(false);

  // Reset / Wipe state
  const [confirmResetBudget, setConfirmResetBudget] = useState(false);
  const [confirmResetTestAll, setConfirmResetTestAll] = useState(false);
  const [confirmWipePartition, setConfirmWipePartition] = useState<StoragePartition | null>(null);
  const [wipeStepOpen, setWipeStepOpen] = useState(false);
  const [wipeInput, setWipeInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      setExportPartition(
        activeWorkspace ? getBudgetPartition(activeWorkspace.mode) : 'personal'
      );
    } else {
      setExportPassphrase('');
      setExportConfirm('');
      setExportError('');
      setExportSuccess('');
      setRestoreFileName('');
      setInspected(null);
      setDecryptPassphrase('');
      setRestoreError('');
      setConfirmResetBudget(false);
      setConfirmResetTestAll(false);
      setConfirmWipePartition(null);
      setWipeStepOpen(false);
      setWipeInput('');
      setSingleArchiveExportId(null);
      setSingleArchivePass('');
      setSingleArchiveError('');
      setSingleArchiveSuccess('');
    }
  }, [isOpen, activeWorkspace]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const personalBudgets = getPartitionBudgets(fullState.budgets, 'personal');
  const businessBudgets = getPartitionBudgets(fullState.budgets, 'business');
  const activeBudgetsList = fullState.budgets.filter((b) => !b.archived);
  const archivedBudgetsList = fullState.budgets.filter((b) => Boolean(b.archived));
  const visibleArchiveBudgets =
    archiveTab === 'active' ? activeBudgetsList : archivedBudgetsList;
  const selectedPartitionBudgets =
    exportPartition === 'personal' ? personalBudgets : businessBudgets;

  const handleExportSingleEncryptedArchive = async (
    budget: WorkspaceDataset,
    e: React.FormEvent
  ) => {
    e.preventDefault();
    setSingleArchiveError('');
    setSingleArchiveSuccess('');
    if (singleArchivePass.length < 4) {
      setSingleArchiveError(
        da
          ? 'Adgangskoden skal være mindst 4 tegn.'
          : 'Password must be at least 4 characters.'
      );
      return;
    }
    try {
      setIsSingleArchiveExporting(true);
      const encrypted = await createSingleBudgetEncryptedVaultJson(
        budget,
        fullState,
        singleArchivePass,
        language
      );
      const safeName = budget.workspaceName
        .toLowerCase()
        .replace(/[^a-z0-9æøå]+/gi, '-')
        .replace(/^-+|-+$/g, '');
      const yr = budget.lockedYear ?? budget.annualPlan.year;
      const filename = `maybee-arkiv-${safeName || 'budget'}-${yr}.json`;
      triggerJsonDownload(encrypted, filename);
      setSingleArchiveSuccess(
        da
          ? `Krypteret arkivfil gemt (${filename}).`
          : `Encrypted archive file saved (${filename}).`
      );
      setSingleArchivePass('');
      setSingleArchiveExportId(null);
    } catch (err) {
      setSingleArchiveError(
        err instanceof Error
          ? err.message
          : da
          ? 'Kryptering fejlede.'
          : 'Encryption failed.'
      );
    } finally {
      setIsSingleArchiveExporting(false);
    }
  };

  const personalKb = (getPartitionStorageUsageBytes('personal') / 1024).toFixed(1);
  const businessKb = (getPartitionStorageUsageBytes('business') / 1024).toFixed(1);
  const totalKb = (getLocalStorageUsageBytes() / 1024).toFixed(1);

  const partitionLabel = (partition: StoragePartition): string =>
    partition === 'personal'
      ? da
        ? 'Privat'
        : 'Personal'
      : da
      ? 'Virksomhed'
      : 'Business';

  const scopeLabel = (scope: 'personal' | 'business' | 'legacy_combined'): string => {
    if (scope === 'personal') return partitionLabel('personal');
    if (scope === 'business') return partitionLabel('business');
    return da ? 'Ældre samlet backup' : 'Legacy combined backup';
  };

  const confirmWord = da ? 'SLET' : 'WIPE';

  const handleExportBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportError('');
    setExportSuccess('');

    if (selectedPartitionBudgets.length === 0) {
      setExportError(
        da
          ? `Der er ingen budgetter i området "${partitionLabel(exportPartition)}" at eksportere.`
          : `There are no budgets in "${partitionLabel(exportPartition)}" to export.`
      );
      return;
    }

    const dateStamp = new Date().toISOString().slice(0, 10);
    const partSlug = exportPartition === 'personal' ? 'privat' : 'virksomhed';

    if (exportFormat === 'plain') {
      const json = createPlainVaultJson(fullState, exportPartition);
      const filename = `maybee-budget-${partSlug}-backup-${dateStamp}.json`;
      triggerJsonDownload(json, filename);
      setExportSuccess(
        da
          ? `JSON-backup for ${partitionLabel(exportPartition)} gemt lokalt (${filename}).`
          : `Plain JSON backup for ${partitionLabel(exportPartition)} saved (${filename}).`
      );
      return;
    }

    if (exportPassphrase.length < 8) {
      setExportError(
        da
          ? 'Adgangskoden skal være mindst 8 tegn.'
          : 'Passphrase must be at least 8 characters long.'
      );
      return;
    }
    if (exportPassphrase !== exportConfirm) {
      setExportError(
        da ? 'Adgangskoderne stemmer ikke overens.' : 'Passphrases do not match.'
      );
      return;
    }

    try {
      setIsExporting(true);
      const encryptedJson = await createEncryptedVaultJson(
        fullState,
        exportPartition,
        exportPassphrase,
        language
      );
      const filename = `maybee-budget-${partSlug}-vault-${dateStamp}.json`;
      triggerJsonDownload(encryptedJson, filename);
      setExportSuccess(
        da
          ? `Krypteret AES-256-GCM backup for ${partitionLabel(exportPartition)} gemt (${filename}).`
          : `AES-256-GCM encrypted backup for ${partitionLabel(exportPartition)} saved (${filename}).`
      );
      setExportPassphrase('');
      setExportConfirm('');
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : da
          ? 'Kryptering fejlede.'
          : 'Encryption failed.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleReadJsonFile = (file: File) => {
    setRestoreError('');
    setDecryptPassphrase('');
    setRestoreFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = inspectVaultFileText(String(reader.result ?? ''), language);
      setInspected(result);
      if (result.kind === 'invalid') {
        setRestoreError(result.error);
      }
    };
    reader.onerror = () => {
      setRestoreError(
        da
          ? 'Kunne ikke læse den valgte JSON-fil.'
          : 'Failed to read the selected JSON file.'
      );
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleRestorePlain = () => {
    if (!inspected || inspected.kind !== 'plain') return;
    onRestoreVault(inspected.restored);
    onClose();
  };

  const handleDecryptAndRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspected || inspected.kind !== 'encrypted') return;
    if (!decryptPassphrase) {
      setRestoreError(
        da
          ? 'Indtast adgangskoden for at dekryptere backup-filen.'
          : 'Enter the vault passphrase to decrypt this backup.'
      );
      return;
    }
    try {
      setIsDecrypting(true);
      setRestoreError('');
      const restored = await decryptVaultEnvelope(
        inspected.envelope,
        decryptPassphrase,
        language
      );
      onRestoreVault(restored);
      onClose();
    } catch (err) {
      setRestoreError(
        err instanceof Error
          ? err.message
          : da
          ? 'Dekryptering fejlede.'
          : 'Decryption failed.'
      );
    } finally {
      setIsDecrypting(false);
    }
  };

  const handleConfirmWipeAll = () => {
    if (wipeInput.trim().toUpperCase() !== confirmWord) return;
    onWipeAllData();
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-vault-title"
    >
      <div className="bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg w-full max-w-xl flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-4">
          <div>
            <h2 id="data-vault-title" className="text-[15px] font-semibold text-[#0F172A]">
              {da ? 'Lokal Data & Backup' : 'Local Data & Backup'}
            </h2>
            <p className="text-[12px] text-[#64748B] mt-0.5 tabular">
              {da
                ? `${totalKb} KB gemt lokalt i browseren · Adskilte lagre for Privat (${personalBudgets.length}) og Virksomhed (${businessBudgets.length})`
                : `${totalKb} KB stored locally · Separated namespaces for Personal (${personalBudgets.length}) and Business (${businessBudgets.length})`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={da ? 'Luk Data & Backup' : 'Close Data & Backup'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Subtle Origin-Isolation Notice */}
        <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11.5px] text-[#64748B] leading-relaxed">
          {da
            ? 'Alle budgetter lagres 100% lokalt i denne browsers domænelager og overføres ikke automatisk mellem forskellige domæner eller enheder. Brug en lokal .json-backup nedenfor, hvis du vil flytte dine data.'
            : 'All budgets stay 100% local in this browser’s domain storage and do not automatically transfer across different domains or devices. Use a local .json backup below to move your data.'}
        </div>

        {/* Body */}
        <div className="overflow-y-auto divide-y divide-[#E2E8F0]">
          {/* Section: CSV Import & Active Budget CSV Export */}
          <section className="p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#0F172A] shrink-0" />
                  <h3 className="text-[13px] font-semibold text-[#0F172A]">
                    {da ? 'Importér & eksportér CSV' : 'Import & Export CSV'}
                  </h3>
                </div>
                <p className="text-[12px] text-[#64748B] mt-0.5 leading-relaxed">
                  {activeWorkspace
                    ? da
                      ? `Indlæs bank- eller regnskabs-CSV direkte i "${activeWorkspace.workspaceName}". Filer behandles 100% lokalt i browseren og synkroniseres med 12-måneders matricen.`
                      : `Import bank or accounting CSV files directly into "${activeWorkspace.workspaceName}". Files are parsed 100% locally in your browser and synced with the 12-month matrix.`
                    : da
                    ? 'Åbn et ulåst budget for at importere en CSV-fil og synkronisere posteringer med 12-måneders matricen.'
                    : 'Open an unlocked budget to import a CSV file and sync entries with the 12-month matrix.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!activeWorkspace || !onOpenImportCsv}
                onClick={() => {
                  if (!activeWorkspace || !onOpenImportCsv) return;
                  onClose();
                  onOpenImportCsv();
                }}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{da ? 'Importér CSV' : 'Import CSV'}</span>
              </button>

              {activeWorkspace && (
                <button
                  type="button"
                  onClick={() => exportWorkspaceToCsv(activeWorkspace, language)}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#157A5B]" />
                  <span>
                    {da ? 'Eksportér aktivt budget (.csv)' : 'Export active budget (.csv)'}
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Section 0: Test Mode ("Testtilstand") */}
          <section className="p-5 flex flex-col gap-3 bg-[#F8FAFC]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-[#9A5B13]" />
                  <h3 className="text-[13px] font-semibold text-[#0F172A]">
                    {da ? 'Testtilstand' : 'Test Mode'}
                  </h3>
                  {fullState.testModeActive && (
                    <span className="text-[11px] font-medium text-[#9A5B13]">
                      · {da ? 'Aktiv' : 'Active'}
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#64748B] mt-0.5 leading-relaxed">
                  {da
                    ? 'Indlæs hurtigt et realistisk dansk privatbudget til afprøvning, eller nulstil alt lokalt til en helt ren førstegangsbruger.'
                    : 'Quickly load a realistic Danish personal practice budget for testing, or reset everything back to a clean first-time user state.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onLoadTestPersonalBudget();
                  onClose();
                }}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#D4B483] bg-[#FEF9EE] text-[12px] font-medium text-[#854D0E] hover:bg-[#FDF1D6] transition-colors whitespace-nowrap"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>
                  {da
                    ? 'Indlæs testbudget (Privat øvelse)'
                    : 'Load test budget (Personal practice)'}
                </span>
              </button>

              {!confirmResetTestAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetTestAll(true)}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#475569] hover:text-[#BE123C] hover:border-[#FECDD3] hover:bg-[#FFF1F2] transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {da ? 'Nulstil testdata / Ryd alt' : 'Reset test data / Clear all'}
                  </span>
                </button>
              ) : (
                <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-md bg-[#FFF1F2] border border-[#FECDD3] text-[12px]">
                  <span className="text-[#9F1239] font-medium">
                    {da
                      ? 'Ryd alle budgetter og læringsstatus?'
                      : 'Clear all budgets and learning progress?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetTestModeAll();
                      setConfirmResetTestAll(false);
                      onClose();
                    }}
                    className="h-7 px-2.5 rounded bg-[#BE123C] text-[11.5px] font-medium text-[#FFFFFF] hover:bg-[#9F1239] whitespace-nowrap"
                  >
                    {da ? 'Ja, nulstil alt' : 'Yes, reset all'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetTestAll(false)}
                    className="text-[11.5px] text-[#64748B] hover:text-[#0F172A] px-1"
                  >
                    {da ? 'Annullér' : 'Cancel'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Section 1: Budget Archive & Password Protection */}
          <section className="p-5 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <Archive className="w-4 h-4 text-[#172A3A]" />
                  <h3 className="text-[13px] font-semibold text-[#0F172A]">
                    {da
                      ? 'Budgetarkiv & adgangskodebeskyttelse'
                      : 'Budget Archive & Password Protection'}
                  </h3>
                </div>
                <p className="text-[12px] text-[#64748B] mt-0.5 leading-relaxed">
                  {da
                    ? 'Skift mellem aktive og arkiverede budgetter (fx ældre år). Beskyt følsomme budgetter lokalt med PBKDF2 + AES-256-GCM adgangskode.'
                    : 'Switch between active and archived budgets (e.g. prior years). Protect sensitive budgets locally with PBKDF2 + AES-256-GCM passwords.'}
                </p>
              </div>

              <div
                role="group"
                aria-label={da ? 'Budgetstatus' : 'Budget archive filter'}
                className="inline-flex items-center p-0.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-md text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setArchiveTab('active');
                    setSingleArchiveExportId(null);
                  }}
                  className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap tabular ${
                    archiveTab === 'active'
                      ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                      : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                  }`}
                >
                  {da ? 'Aktive' : 'Active'} ({activeBudgetsList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setArchiveTab('archived');
                    setSingleArchiveExportId(null);
                  }}
                  className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap tabular ${
                    archiveTab === 'archived'
                      ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                      : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                  }`}
                >
                  {da ? 'Arkiverede' : 'Archived'} ({archivedBudgetsList.length})
                </button>
              </div>
            </div>

            {singleArchiveSuccess && (
              <div className="text-[12px] text-[#157A5B] bg-[#EDF7F3] border border-[#B7E1D1] rounded-md px-3 py-2 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{singleArchiveSuccess}</span>
              </div>
            )}

            {visibleArchiveBudgets.length === 0 ? (
              <div className="p-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[12px] text-[#64748B]">
                {archiveTab === 'archived'
                  ? da
                    ? 'Ingen arkiverede budgetter endnu. Klik på "Arkivér" på et aktivt budget for at gemme ældre år eller kladder i arkivet.'
                    : 'No archived budgets yet. Click "Archive" on an active budget to store prior years or drafts here.'
                  : da
                  ? 'Ingen aktive budgetter lige nu.'
                  : 'No active budgets right now.'}
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0] bg-[#FFFFFF] overflow-hidden">
                {visibleArchiveBudgets.map((budget) => {
                  const locked = isBudgetLocked(budget);
                  const yr = budget.lockedYear ?? budget.annualPlan.year;
                  const theme = DOMAIN_THEME[budget.mode];
                  const isExportingSingle = singleArchiveExportId === budget.id;
                  return (
                    <div key={budget.id} className="p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A]">
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-[1.5px] shrink-0 ${theme.swatch}`}
                            />
                            <span className="truncate">{budget.workspaceName}</span>
                            {locked && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3A4C86] whitespace-nowrap">
                                <Lock className="w-3 h-3" />
                                {da ? 'Beskyttet' : 'Locked'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#64748B] mt-0.5 tabular">
                            {getModeLabel(budget.mode, language)} · {yr}
                            {budget.archived && budget.archivedAt
                              ? ` · ${da ? 'Arkiveret' : 'Archived'} ${budget.archivedAt.slice(0, 10)}`
                              : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {!budget.archived && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenBudget(budget.id);
                              }}
                              className="h-7 px-2.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                            >
                              {da ? 'Åbn' : 'Open'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenExportForBudget(budget.id);
                            }}
                            title={da ? 'Eksportér budget (PDF, Excel, CSV, Sheets)' : 'Export budget (PDF, Excel, CSV, Sheets)'}
                            className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                          >
                            <FileDown className="w-3 h-3 text-[#475569]" />
                            <span>{da ? 'Eksportér' : 'Export'}</span>
                          </button>

                          {locked ? (
                            <button
                              type="button"
                              onClick={() => onRequestUnlockBudget(budget)}
                              className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[11px] font-medium text-[#3A4C86] hover:bg-[#F1F5F9] whitespace-nowrap"
                            >
                              <Unlock className="w-3 h-3" />
                              <span>{da ? 'Lås op' : 'Unlock'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRequestLockBudget(budget)}
                              className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC] whitespace-nowrap"
                            >
                              <Lock className="w-3 h-3 text-[#64748B]" />
                              <span>{da ? 'Beskyt' : 'Protect'}</span>
                            </button>
                          )}

                          {budget.archived ? (
                            <button
                              type="button"
                              onClick={() => onRestoreArchivedBudget(budget.id)}
                              className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#172A3A] bg-[#172A3A] text-[11px] font-medium text-[#FFFFFF] hover:bg-[#223B50] whitespace-nowrap"
                            >
                              <ArchiveRestore className="w-3 h-3" />
                              <span>{da ? 'Gendan fra arkiv' : 'Restore from archive'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onArchiveBudget(budget.id)}
                              className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[11px] font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                            >
                              <Archive className="w-3 h-3" />
                              <span>{da ? 'Arkivér budget' : 'Archive budget'}</span>
                            </button>
                          )}

                          {budget.archived && (
                            <button
                              type="button"
                              onClick={() => {
                                setSingleArchiveError('');
                                setSingleArchivePass('');
                                setSingleArchiveExportId(
                                  isExportingSingle ? null : budget.id
                                );
                              }}
                              title={
                                da
                                  ? 'Download krypteret arkivfil (.json)'
                                  : 'Download password-protected archive (.json)'
                              }
                              className="h-7 px-2 inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
                            >
                              <Download className="w-3 h-3" />
                              <span>.json</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isExportingSingle && (
                        <form
                          onSubmit={(e) => handleExportSingleEncryptedArchive(budget, e)}
                          className="p-2.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] flex flex-wrap items-center gap-2"
                        >
                          <input
                            type="password"
                            value={singleArchivePass}
                            onChange={(e) => setSingleArchivePass(e.target.value)}
                            placeholder={
                              da
                                ? 'Adgangskode til krypteret arkivfil (min. 4 tegn)'
                                : 'Password for encrypted archive file (min. 4 chars)'
                            }
                            className="flex-1 min-w-[200px] h-7 px-2.5 rounded border border-[#CBD5E1] bg-[#FFFFFF] text-[11.5px] text-[#0F172A]"
                            required
                          />
                          <button
                            type="submit"
                            disabled={isSingleArchiveExporting}
                            className="h-7 px-3 rounded bg-[#172A3A] text-[11px] font-medium text-[#FFFFFF] hover:bg-[#223B50] disabled:opacity-50 whitespace-nowrap"
                          >
                            {isSingleArchiveExporting
                              ? da
                                ? 'Krypterer...'
                                : 'Encrypting...'
                              : da
                              ? 'Gem krypteret arkiv'
                              : 'Save encrypted archive'}
                          </button>
                          {singleArchiveError && (
                            <div className="w-full text-[11px] text-[#B42840]">
                              {singleArchiveError}
                            </div>
                          )}
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Partitioned Export */}
          <section className="p-5 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-semibold text-[#0F172A]">
                  {da ? 'Eksportér adskilt backup' : 'Export Separated Backup'}
                </h3>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  {da
                    ? 'Privat og Virksomhed eksporteres altid separat, så tal aldrig blandes.'
                    : 'Personal and Business are always exported separately so figures never mix.'}
                </p>
              </div>

              <div
                role="group"
                aria-label={da ? 'Backup-format' : 'Backup format'}
                className="inline-flex items-center p-0.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-md text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportFormat('encrypted');
                    setExportError('');
                    setExportSuccess('');
                  }}
                  className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                    exportFormat === 'encrypted'
                      ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                      : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                  }`}
                >
                  {da ? 'Krypteret (AES-256)' : 'Encrypted (AES-256)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportFormat('plain');
                    setExportError('');
                    setExportSuccess('');
                  }}
                  className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                    exportFormat === 'plain'
                      ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#CBD5E1]'
                      : 'text-[#64748B] hover:text-[#0F172A] border border-transparent'
                  }`}
                >
                  {da ? 'Ren JSON' : 'Plain JSON'}
                </button>
              </div>
            </div>

            {/* Partition Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(['personal', 'business'] as const).map((part) => {
                const active = exportPartition === part;
                const count =
                  part === 'personal' ? personalBudgets.length : businessBudgets.length;
                const kb = part === 'personal' ? personalKb : businessKb;
                const theme = part === 'personal' ? DOMAIN_THEME.personal : DOMAIN_THEME.smb;
                return (
                  <button
                    key={part}
                    type="button"
                    onClick={() => {
                      setExportPartition(part);
                      setExportError('');
                      setExportSuccess('');
                    }}
                    className={`p-3 rounded-md border text-left transition-colors ${
                      active
                        ? `${theme.activeBorder} ${theme.surfaceTint}`
                        : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111C28]">
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-[2px] ${theme.swatch}`}
                        />
                        <span>{partitionLabel(part)}</span>
                      </span>
                      <span className="text-[11px] text-[#64748B] tabular">{kb} KB</span>
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-1 tabular">
                      {count === 1
                        ? da
                          ? '1 budget i området'
                          : '1 budget in partition'
                        : da
                        ? `${count} budgetter i området`
                        : `${count} budgets in partition`}
                    </div>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleExportBackup} className="flex flex-col gap-3">
              {exportFormat === 'encrypted' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="vault-pass"
                      className="block text-[11px] font-medium text-[#475569] mb-1"
                    >
                      {da ? 'Adgangskode (min. 8 tegn)' : 'Encryption passphrase (min. 8 chars)'}
                    </label>
                    <input
                      id="vault-pass"
                      type="password"
                      value={exportPassphrase}
                      onChange={(e) => setExportPassphrase(e.target.value)}
                      placeholder={da ? 'Indtast adgangskode' : 'Enter passphrase'}
                      autoComplete="new-password"
                      className="w-full h-8 px-2.5 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vault-pass-confirm"
                      className="block text-[11px] font-medium text-[#475569] mb-1"
                    >
                      {da ? 'Bekræft adgangskode' : 'Confirm passphrase'}
                    </label>
                    <input
                      id="vault-pass-confirm"
                      type="password"
                      value={exportConfirm}
                      onChange={(e) => setExportConfirm(e.target.value)}
                      placeholder={da ? 'Gentag adgangskode' : 'Re-enter passphrase'}
                      autoComplete="new-password"
                      className="w-full h-8 px-2.5 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                      required
                    />
                  </div>
                </div>
              )}

              {exportError && (
                <div className="text-[12px] text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-md px-3 py-2">
                  {exportError}
                </div>
              )}

              {exportSuccess && (
                <div className="text-[12px] text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] rounded-md px-3 py-2 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{exportSuccess}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={isExporting || selectedPartitionBudgets.length === 0}
                  className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap"
                >
                  {exportFormat === 'encrypted' ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isExporting
                      ? da
                        ? 'Krypterer...'
                        : 'Encrypting...'
                      : exportFormat === 'encrypted'
                      ? da
                        ? `Download krypteret ${partitionLabel(exportPartition)}-backup (.json)`
                        : `Download encrypted ${partitionLabel(exportPartition)} backup (.json)`
                      : da
                      ? `Download ${partitionLabel(exportPartition)}-backup (.json)`
                      : `Download ${partitionLabel(exportPartition)} backup (.json)`}
                  </span>
                </button>

                {activeWorkspace && (
                  <button
                    type="button"
                    onClick={() => exportWorkspaceToCsv(activeWorkspace, language)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#059669]" />
                    <span>
                      {da ? 'Eksportér aktivt budget (.csv)' : 'Export active budget (.csv)'}
                    </span>
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* Section 2: Restore from Backup */}
          <section className="p-5 flex flex-col gap-3">
            <div>
              <h3 className="text-[13px] font-semibold text-[#0F172A]">
                {da ? 'Gendan fra backup (.json)' : 'Restore from Backup (.json)'}
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                {da
                  ? 'Indlæs en tidligere eksporteret ren eller krypteret maybee budget backup-fil. Kun det berørte område opdateres.'
                  : 'Load a previously exported plain or AES-256-GCM encrypted backup file. Only the matching partition is updated.'}
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingJson(true);
              }}
              onDragLeave={() => setIsDraggingJson(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingJson(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleReadJsonFile(file);
              }}
              className={`rounded-md border border-dashed p-4 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                isDraggingJson
                  ? 'border-[#3A4C86] bg-[#EEF2FF]'
                  : 'border-[#CBD5E1] bg-[#F8FAFC]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-[#0F172A] truncate">
                  {restoreFileName ||
                    (da
                      ? 'Træk en maybee budget .json-backup hertil'
                      : 'Drop a maybee budget .json backup file here')}
                </div>
                <div className="text-[11px] text-[#64748B] mt-0.5">
                  {da
                    ? 'Læses udelukkende lokalt i din browser'
                    : 'Parsed strictly locally in your browser'}
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleReadJsonFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] shrink-0 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{da ? 'Vælg .json-fil' : 'Select .json file'}</span>
              </button>
            </div>

            {restoreError && (
              <div className="text-[12px] text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-md px-3 py-2">
                {restoreError}
              </div>
            )}

            {inspected?.kind === 'plain' && (
              <div className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] flex flex-wrap items-center justify-between gap-3">
                <div className="text-[12px]">
                  <div className="font-medium text-[#0F172A] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#059669]" />
                    <span>
                      {da ? 'Gyldig backup klar:' : 'Valid backup ready:'}{' '}
                      {scopeLabel(inspected.restored.scope)}
                    </span>
                  </div>
                  <div className="text-[#64748B] mt-0.5 tabular">
                    {da ? 'Eksporteret' : 'Exported'}{' '}
                    {inspected.exportedAt
                      ? inspected.exportedAt.slice(0, 10)
                      : da
                      ? 'ukendt dato'
                      : 'unknown date'}{' '}
                    · {inspected.restored.budgets.length}{' '}
                    {inspected.restored.budgets.length === 1
                      ? da
                        ? 'budget'
                        : 'budget'
                      : da
                      ? 'budgetter'
                      : 'budgets'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRestorePlain}
                  className="h-8 px-3.5 rounded-md bg-[#157A5B] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#11634A] whitespace-nowrap"
                >
                  {da ? 'Gendan backup' : 'Restore backup'}
                </button>
              </div>
            )}

            {inspected?.kind === 'encrypted' && (
              <form
                onSubmit={handleDecryptAndRestore}
                className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] flex flex-col gap-2.5"
              >
                <div className="text-[12px] font-medium text-[#0F172A] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#3A4C86]" />
                  <span>
                    {da
                      ? `Krypteret backup fundet (${scopeLabel(inspected.scope)} · ${
                          inspected.exportedAt ? inspected.exportedAt.slice(0, 10) : 'lokal'
                        })`
                      : `Encrypted vault detected (${scopeLabel(inspected.scope)} · ${
                          inspected.exportedAt ? inspected.exportedAt.slice(0, 10) : 'local'
                        })`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    value={decryptPassphrase}
                    onChange={(e) => setDecryptPassphrase(e.target.value)}
                    placeholder={
                      da
                        ? 'Indtast adgangskode for at dekryptere'
                        : 'Enter vault passphrase to decrypt'
                    }
                    autoFocus
                    className="flex-1 h-8 px-2.5 text-[12px] bg-[#FFFFFF] border border-[#CBD5E1] rounded-md text-[#0F172A]"
                    required
                  />
                  <button
                    type="submit"
                    disabled={isDecrypting}
                    className="h-8 px-3.5 rounded-md bg-[#3A4C86] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#2E3E72] disabled:opacity-50 whitespace-nowrap"
                  >
                    {isDecrypting
                      ? da
                        ? 'Dekrypterer...'
                        : 'Decrypting...'
                      : da
                      ? 'Dekryptér & gendan'
                      : 'Decrypt & restore'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Section 3: Reset Budget & Local Data Controls */}
          <section className="p-5 flex flex-col gap-3.5">
            <div>
              <h3 className="text-[13px] font-semibold text-[#0F172A]">
                {da ? 'Nulstil budget & Lokal sletning' : 'Reset Budget & Local Controls'}
              </h3>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                {da
                  ? `Nulstil det aktive budget til ${formatMoney(0, fullState.currency, { eurRate: fullState.eurRate })}, eller slet lokale data for et enkelt område eller hele browseren.`
                  : `Reset the active budget back to ${formatMoney(0, fullState.currency, { eurRate: fullState.eurRate })}, or clear local data for one partition or the entire browser.`}
              </p>
            </div>

            {/* Clean Reset Active Budget option */}
            {activeWorkspace && (
              <div className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#111C28] truncate">
                    {da ? 'Nulstil budget' : 'Reset budget'}: {activeWorkspace.workspaceName}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    {da
                      ? `Sætter alle beløb, posteringer og mål i dette budget tilbage til ${formatMoney(0, fullState.currency, { eurRate: fullState.eurRate })}. Beholder navn og opsætning.`
                      : `Zeroes all amounts, entries, and goals in this budget back to ${formatMoney(0, fullState.currency, { eurRate: fullState.eurRate })} while preserving name and layout.`}
                  </div>
                </div>

                {!confirmResetBudget ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetBudget(true)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#111C28] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#64748B]" />
                    <span>{da ? 'Nulstil budget' : 'Reset budget'}</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onResetActiveBudget();
                        setConfirmResetBudget(false);
                        onClose();
                      }}
                      className="h-8 px-3 rounded-md bg-[#B42840] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#991B32] whitespace-nowrap"
                    >
                      {da ? 'Bekræft nulstilling' : 'Confirm reset'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetBudget(false)}
                      className="h-8 px-2.5 rounded-md text-[12px] text-[#64748B] hover:text-[#111C28]"
                    >
                      {da ? 'Annullér' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Partition-scoped wipe buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {(['personal', 'business'] as const).map((part) => {
                const count =
                  part === 'personal' ? personalBudgets.length : businessBudgets.length;
                if (count === 0) return null;
                const confirming = confirmWipePartition === part;
                return confirming ? (
                  <div
                    key={part}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#FFF1F2] border border-[#FECDD3] text-[11.5px]"
                  >
                    <span className="text-[#9F1239] font-medium">
                      {da
                        ? `Slet alle ${partitionLabel(part)}-budgetter (${count})?`
                        : `Delete all ${partitionLabel(part)} budgets (${count})?`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onWipePartition(part);
                        setConfirmWipePartition(null);
                      }}
                      className="font-semibold text-[#BE123C] hover:underline"
                    >
                      {da ? 'Bekræft' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmWipePartition(null)}
                      className="text-[#64748B] hover:text-[#0F172A]"
                    >
                      {da ? 'Annullér' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <button
                    key={part}
                    type="button"
                    onClick={() => setConfirmWipePartition(part)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[12px] font-medium text-[#475569] hover:text-[#BE123C] hover:border-[#FECDD3] hover:bg-[#FFF1F2] transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {da
                        ? `Slet ${partitionLabel(part)}-data (${count})`
                        : `Clear ${partitionLabel(part)} data (${count})`}
                    </span>
                  </button>
                );
              })}

              {!wipeStepOpen && (
                <button
                  type="button"
                  onClick={() => setWipeStepOpen(true)}
                  className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#FECDD3] bg-[#FFF1F2] text-[12px] font-medium text-[#BE123C] hover:bg-[#FFE4E6] transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{da ? 'Slet alle lokale data' : 'Wipe all local data'}</span>
                </button>
              )}
            </div>

            {wipeStepOpen && (
              <div className="p-3.5 rounded-md bg-[#FFF1F2] border border-[#FECDD3] flex flex-col gap-3">
                <div className="flex items-start gap-2 text-[12px] text-[#9F1239]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold">
                      {da ? 'Bekræft permanent lokal sletning.' : 'Confirm permanent local wipe.'}
                    </strong>{' '}
                    {da
                      ? 'Dette rydder både Privat- og Virksomhed-lageret i din browser. Eksportér en .json-backup først, hvis du vil gemme dine data.'
                      : 'This clears both Personal and Business namespaces from your browser. Export a .json backup first if needed.'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={wipeInput}
                    onChange={(e) => setWipeInput(e.target.value)}
                    placeholder={
                      da ? `Skriv "${confirmWord}" for at bekræfte` : `Type "${confirmWord}" to confirm`
                    }
                    className="h-8 px-2.5 text-[12px] bg-[#FFFFFF] border border-[#FDA4AF] rounded-md text-[#0F172A] w-48"
                  />
                  <button
                    type="button"
                    disabled={wipeInput.trim().toUpperCase() !== confirmWord}
                    onClick={handleConfirmWipeAll}
                    className="h-8 px-3.5 rounded-md bg-[#BE123C] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#9F1239] disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
                  >
                    {da ? 'Bekræft sletning' : 'Confirm wipe'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWipeStepOpen(false);
                      setWipeInput('');
                    }}
                    className="h-8 px-3 rounded-md text-[12px] font-medium text-[#475569] hover:text-[#0F172A]"
                  >
                    {da ? 'Annullér' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            {da ? 'Færdig' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
