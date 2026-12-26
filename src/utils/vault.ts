import { LanguageCode, LedgerState, WorkspaceDataset } from '../types/budget';
import {
  getPartitionBudgets,
  hydrateLedgerState,
  hydratePartitionBudgets,
  StoragePartition,
} from './storage';

const VAULT_FORMAT_V3 = 'maybee-vault-v3';
const LEGACY_VAULT_FORMAT_V2 = 'ledger-vault-v2';
const LEGACY_VAULT_FORMAT_V1 = 'ledger-vault-v1';
const PBKDF2_ITERATIONS = 250_000;

export type VaultScope = StoragePartition | 'legacy_combined';

export interface PartitionBackupPayload {
  partition: StoragePartition;
  language: LanguageCode;
  currency: 'DKK' | 'EUR';
  eurRate: number;
  exportedAt: string;
  budgets: WorkspaceDataset[];
}

export interface PlainVaultEnvelope {
  format:
    | typeof VAULT_FORMAT_V3
    | typeof LEGACY_VAULT_FORMAT_V2
    | typeof LEGACY_VAULT_FORMAT_V1;
  encrypted: false;
  partition?: StoragePartition;
  exportedAt: string;
  data: PartitionBackupPayload | LedgerState;
}

export interface EncryptedVaultEnvelope {
  format:
    | typeof VAULT_FORMAT_V3
    | typeof LEGACY_VAULT_FORMAT_V2
    | typeof LEGACY_VAULT_FORMAT_V1;
  encrypted: true;
  partition?: StoragePartition;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  exportedAt: string;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
}

export interface RestoredVaultData {
  scope: VaultScope;
  budgets: WorkspaceDataset[];
  language?: LanguageCode;
  currency?: 'DKK' | 'EUR';
  eurRate?: number;
}

export type VaultInspectResult =
  | {
      kind: 'encrypted';
      envelope: EncryptedVaultEnvelope;
      scope: VaultScope;
      exportedAt: string;
    }
  | {
      kind: 'plain';
      restored: RestoredVaultData;
      exportedAt: string;
    }
  | { kind: 'invalid'; error: string };

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

function buildPartitionPayload(
  state: LedgerState,
  partition: StoragePartition
): PartitionBackupPayload {
  const scopedBudgets = getPartitionBudgets(state.budgets, partition);
  return {
    partition,
    language: state.language,
    currency: state.currency,
    eurRate: state.eurRate,
    exportedAt: new Date().toISOString(),
    budgets: scopedBudgets,
  };
}

export function createPlainVaultJson(
  state: LedgerState,
  partition: StoragePartition
): string {
  const payload = buildPartitionPayload(state, partition);
  const envelope: PlainVaultEnvelope = {
    format: VAULT_FORMAT_V3,
    encrypted: false,
    partition,
    exportedAt: payload.exportedAt,
    data: payload,
  };
  return JSON.stringify(envelope, null, 2);
}

export async function createEncryptedVaultJson(
  state: LedgerState,
  partition: StoragePartition,
  passphrase: string,
  language: LanguageCode = 'da'
): Promise<string> {
  if (!window.crypto?.subtle) {
    throw new Error(
      language === 'da'
        ? 'Web Crypto API er ikke tilgængeligt i denne browser.'
        : 'Web Crypto API is unavailable in this browser context.'
    );
  }

  const payload = buildPartitionPayload(state, partition);
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  window.crypto.getRandomValues(salt);
  window.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const encodedPayload = new TextEncoder().encode(JSON.stringify(payload));

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encodedPayload
  );

  const envelope: EncryptedVaultEnvelope = {
    format: VAULT_FORMAT_V3,
    encrypted: true,
    partition,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    exportedAt: payload.exportedAt,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };

  return JSON.stringify(envelope, null, 2);
}

function parseRestoredPayload(
  rawData: unknown,
  explicitPartition?: StoragePartition
): RestoredVaultData | null {
  if (!rawData || typeof rawData !== 'object') return null;
  const obj = rawData as Record<string, unknown>;
  const lang: LanguageCode = obj.language === 'en' ? 'en' : 'da';

  const partition: StoragePartition | undefined =
    explicitPartition ??
    (obj.partition === 'personal' || obj.partition === 'business'
      ? obj.partition
      : undefined);

  if (partition && Array.isArray(obj.budgets)) {
    const scopedBudgets = hydratePartitionBudgets(obj.budgets, partition, lang);
    return {
      scope: partition,
      budgets: scopedBudgets,
      language: obj.language === 'en' || obj.language === 'da' ? obj.language : undefined,
      currency: obj.currency === 'EUR' || obj.currency === 'DKK' ? obj.currency : undefined,
      eurRate:
        typeof obj.eurRate === 'number' && obj.eurRate > 0 ? obj.eurRate : undefined,
    };
  }

  const legacy = hydrateLedgerState(rawData);
  if (!legacy) return null;

  return {
    scope: 'legacy_combined',
    budgets: legacy.budgets,
    language: legacy.language,
    currency: legacy.currency,
    eurRate: legacy.eurRate,
  };
}

export function inspectVaultFileText(
  rawText: string,
  language: LanguageCode = 'da'
): VaultInspectResult {
  const da = language === 'da';
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return {
        kind: 'invalid',
        error: da ? 'Filen er ikke et gyldigt JSON-objekt.' : 'File is not a valid JSON object.',
      };
    }

    const isKnownFormat =
      parsed.format === VAULT_FORMAT_V3 ||
      parsed.format === LEGACY_VAULT_FORMAT_V2 ||
      parsed.format === LEGACY_VAULT_FORMAT_V1;

    const envelopePartition: StoragePartition | undefined =
      parsed.partition === 'personal' || parsed.partition === 'business'
        ? parsed.partition
        : undefined;

    if (
      isKnownFormat &&
      parsed.encrypted === true &&
      typeof parsed.salt === 'string' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.ciphertext === 'string'
    ) {
      return {
        kind: 'encrypted',
        envelope: parsed as EncryptedVaultEnvelope,
        scope: envelopePartition ?? 'legacy_combined',
        exportedAt: parsed.exportedAt ?? '',
      };
    }

    if (isKnownFormat && parsed.encrypted === false && parsed.data) {
      const restored = parseRestoredPayload(parsed.data, envelopePartition);
      if (!restored) {
        return {
          kind: 'invalid',
          error: da
            ? 'Backup-filen mangler gyldige maybee budget-data.'
            : 'Backup payload is missing required maybee budget data.',
        };
      }
      return {
        kind: 'plain',
        restored,
        exportedAt: parsed.exportedAt ?? '',
      };
    }

    const fallback = parseRestoredPayload(parsed);
    if (fallback) {
      return {
        kind: 'plain',
        restored: fallback,
        exportedAt: '',
      };
    }

    return {
      kind: 'invalid',
      error: da
        ? 'Ukendt JSON-format. Vælg en maybee budget backup-fil (.json).'
        : 'Unrecognized JSON format. Please select a maybee budget backup (.json) file.',
    };
  } catch {
    return {
      kind: 'invalid',
      error: da
        ? 'Kunne ikke læse JSON-filen. Filen kan være beskadiget.'
        : 'Unable to parse JSON. The file may be corrupted.',
    };
  }
}

export async function decryptVaultEnvelope(
  envelope: EncryptedVaultEnvelope,
  passphrase: string,
  language: LanguageCode = 'da'
): Promise<RestoredVaultData> {
  const da = language === 'da';
  if (!window.crypto?.subtle) {
    throw new Error(
      da
        ? 'Web Crypto API er ikke tilgængeligt i denne browser.'
        : 'Web Crypto API is unavailable in this browser context.'
    );
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const iterations =
      typeof envelope.iterations === 'number' && envelope.iterations >= 100_000
        ? envelope.iterations
        : PBKDF2_ITERATIONS;

    const key = await deriveAesKey(passphrase, salt, iterations);
    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );

    const jsonString = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(jsonString);
    const restored = parseRestoredPayload(parsed, envelope.partition);
    if (!restored) {
      throw new Error(
        da
          ? 'Det dekrypterede indhold er ikke en gyldig maybee budget-backup.'
          : 'Decrypted payload is not a valid maybee budget backup.'
      );
    }
    return restored;
  } catch {
    throw new Error(
      da
        ? 'Forkert adgangskode eller beskadiget krypteret backup.'
        : 'Incorrect passphrase or corrupted encrypted backup.'
    );
  }
}

export function triggerJsonDownload(jsonContent: string, filename: string): void {
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface BudgetSensitiveSnapshot {
  cashBalanceDkk: number;
  vatRate: number;
  taxRate: number;
  vatNextDueDate: string;
  vatReserveAllocatedDkk: number;
  budgets: WorkspaceDataset['budgets'];
  transactions: WorkspaceDataset['transactions'];
  annualPlan: WorkspaceDataset['annualPlan'];
  payroll: WorkspaceDataset['payroll'];
  savingsGoals: WorkspaceDataset['savingsGoals'];
  historicalMonths: WorkspaceDataset['historicalMonths'];
  quarterlyProjection: WorkspaceDataset['quarterlyProjection'];
  subscriptions: WorkspaceDataset['subscriptions'];
  departmentBudgets: WorkspaceDataset['departmentBudgets'];
  apArItems: WorkspaceDataset['apArItems'];
  pnlAdjustments: WorkspaceDataset['pnlAdjustments'];
  customBuckets: WorkspaceDataset['customBuckets'];
  startupBudget?: WorkspaceDataset['startupBudget'];
}

export function isBudgetLocked(budget: WorkspaceDataset | undefined | null): boolean {
  return Boolean(budget?.encryptedPayload?.ciphertext);
}

/**
 * Encrypts all sensitive financial figures inside a single budget using
 * Web Crypto PBKDF2-SHA256 (250,000 iterations) + AES-256-GCM and clears
 * plaintext financial fields from the returned WorkspaceDataset.
 */
export async function lockBudgetWithPassword(
  budget: WorkspaceDataset,
  passphrase: string,
  language: LanguageCode = 'da'
): Promise<WorkspaceDataset> {
  const da = language === 'da';
  if (!window.crypto?.subtle) {
    throw new Error(
      da
        ? 'Web Crypto API er ikke tilgængeligt i denne browser.'
        : 'Web Crypto API is unavailable in this browser context.'
    );
  }
  if (passphrase.length < 4) {
    throw new Error(
      da
        ? 'Adgangskoden skal være mindst 4 tegn.'
        : 'Password must be at least 4 characters.'
    );
  }

  const snapshot: BudgetSensitiveSnapshot = {
    cashBalanceDkk: budget.cashBalanceDkk,
    vatRate: budget.vatRate,
    taxRate: budget.taxRate,
    vatNextDueDate: budget.vatNextDueDate,
    vatReserveAllocatedDkk: budget.vatReserveAllocatedDkk,
    budgets: budget.budgets,
    transactions: budget.transactions,
    annualPlan: budget.annualPlan,
    payroll: budget.payroll,
    savingsGoals: budget.savingsGoals,
    historicalMonths: budget.historicalMonths,
    quarterlyProjection: budget.quarterlyProjection,
    subscriptions: budget.subscriptions,
    departmentBudgets: budget.departmentBudgets,
    apArItems: budget.apArItems,
    pnlAdjustments: budget.pnlAdjustments,
    customBuckets: budget.customBuckets,
    startupBudget: budget.startupBudget,
  };

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  window.crypto.getRandomValues(salt);
  window.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const encoded = new TextEncoder().encode(JSON.stringify(snapshot));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  const nowIso = new Date().toISOString();
  const year = budget.annualPlan?.year ?? budget.lockedYear ?? new Date().getFullYear();

  return {
    ...budget,
    lockedYear: year,
    updatedAt: nowIso,
    encryptedPayload: {
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
      lockedAt: nowIso,
    },
    cashBalanceDkk: 0,
    vatReserveAllocatedDkk: 0,
    budgets: [],
    transactions: [],
    annualPlan: {
      year,
      openingBalanceDkk: 0,
      targetReserveDkk: 0,
      monthlyTransfersDkk: new Array<number>(12).fill(0),
      items: [],
    },
    payroll: [],
    savingsGoals: [],
    historicalMonths: [],
    quarterlyProjection: [],
    subscriptions: [],
    departmentBudgets: [],
    apArItems: [],
    pnlAdjustments: { cogsDkk: 0, depreciationDkk: 0, financialItemsDkk: 0 },
    customBuckets: [],
    startupBudget: undefined,
  };
}

export interface UnlockedBudgetSession {
  budgetId: string;
  /** Non-extractable AES-256-GCM CryptoKey held strictly in JS memory during the active workspace session */
  aesKey: CryptoKey;
  saltBase64: string;
  iterations: number;
  unlockedAt: number;
}

async function encryptBudgetWithDerivedKey(
  budget: WorkspaceDataset,
  aesKey: CryptoKey,
  saltBase64: string,
  iterations: number
): Promise<WorkspaceDataset> {
  const snapshot: BudgetSensitiveSnapshot = {
    cashBalanceDkk: budget.cashBalanceDkk,
    vatRate: budget.vatRate,
    taxRate: budget.taxRate,
    vatNextDueDate: budget.vatNextDueDate,
    vatReserveAllocatedDkk: budget.vatReserveAllocatedDkk,
    budgets: budget.budgets,
    transactions: budget.transactions,
    annualPlan: budget.annualPlan,
    payroll: budget.payroll,
    savingsGoals: budget.savingsGoals,
    historicalMonths: budget.historicalMonths,
    quarterlyProjection: budget.quarterlyProjection,
    subscriptions: budget.subscriptions,
    departmentBudgets: budget.departmentBudgets,
    apArItems: budget.apArItems,
    pnlAdjustments: budget.pnlAdjustments,
    customBuckets: budget.customBuckets,
    startupBudget: budget.startupBudget,
  };

  const iv = new Uint8Array(new ArrayBuffer(12));
  window.crypto.getRandomValues(iv);

  const encoded = new TextEncoder().encode(JSON.stringify(snapshot));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );

  const nowIso = new Date().toISOString();
  const year = budget.annualPlan?.year ?? budget.lockedYear ?? new Date().getFullYear();

  return {
    ...budget,
    lockedYear: year,
    updatedAt: budget.updatedAt || nowIso,
    encryptedPayload: {
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations,
      salt: saltBase64,
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
      lockedAt: nowIso,
    },
    cashBalanceDkk: 0,
    vatReserveAllocatedDkk: 0,
    budgets: [],
    transactions: [],
    annualPlan: {
      year,
      openingBalanceDkk: 0,
      targetReserveDkk: 0,
      monthlyTransfersDkk: new Array<number>(12).fill(0),
      items: [],
    },
    payroll: [],
    savingsGoals: [],
    historicalMonths: [],
    quarterlyProjection: [],
    subscriptions: [],
    departmentBudgets: [],
    apArItems: [],
    pnlAdjustments: { cogsDkk: 0, depreciationDkk: 0, financialItemsDkk: 0 },
    customBuckets: [],
    startupBudget: undefined,
  };
}

/**
 * Re-encrypts an unlocked protected budget using its in-memory AES-GCM CryptoKey
 * and a fresh random 12-byte IV. Plaintext fields are wiped on the returned copy.
 */
export async function reEncryptBudgetWithSession(
  budget: WorkspaceDataset,
  session: UnlockedBudgetSession
): Promise<WorkspaceDataset> {
  if (isBudgetLocked(budget)) return budget;
  return encryptBudgetWithDerivedKey(
    budget,
    session.aesKey,
    session.saltBase64,
    session.iterations
  );
}

/**
 * Decrypts a password-protected WorkspaceDataset and returns BOTH the decrypted
 * budget AND an in-memory session holding only the non-extractable AES-GCM CryptoKey
 * so the budget can be saved encrypted at rest and immediately re-locked on exit.
 */
export async function unlockBudgetSessionWithPassword(
  budget: WorkspaceDataset,
  passphrase: string,
  language: LanguageCode = 'da'
): Promise<{ unlockedBudget: WorkspaceDataset; session: UnlockedBudgetSession }> {
  const da = language === 'da';
  if (!budget.encryptedPayload) {
    throw new Error(
      da ? 'Budgettet er ikke låst.' : 'Budget is not locked.'
    );
  }
  if (!window.crypto?.subtle) {
    throw new Error(
      da
        ? 'Web Crypto API er ikke tilgængeligt i denne browser.'
        : 'Web Crypto API is unavailable in this browser context.'
    );
  }

  try {
    const enc = budget.encryptedPayload;
    const salt = base64ToBytes(enc.salt);
    const iv = base64ToBytes(enc.iv);
    const ciphertext = base64ToBytes(enc.ciphertext);
    const iterations =
      typeof enc.iterations === 'number' && enc.iterations >= 100_000
        ? enc.iterations
        : PBKDF2_ITERATIONS;

    const key = await deriveAesKey(passphrase, salt, iterations);
    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
    const parsed = JSON.parse(new TextDecoder().decode(plainBuffer)) as BudgetSensitiveSnapshot;

    const unlockedBudget: WorkspaceDataset = {
      ...budget,
      encryptedPayload: undefined,
      lockedYear: undefined,
      cashBalanceDkk: parsed.cashBalanceDkk ?? 0,
      vatRate: parsed.vatRate ?? budget.vatRate,
      taxRate: parsed.taxRate ?? budget.taxRate,
      vatNextDueDate: parsed.vatNextDueDate ?? budget.vatNextDueDate,
      vatReserveAllocatedDkk: parsed.vatReserveAllocatedDkk ?? 0,
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      annualPlan: parsed.annualPlan ?? budget.annualPlan,
      payroll: Array.isArray(parsed.payroll) ? parsed.payroll : [],
      savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
      historicalMonths: Array.isArray(parsed.historicalMonths)
        ? parsed.historicalMonths
        : [],
      quarterlyProjection: Array.isArray(parsed.quarterlyProjection)
        ? parsed.quarterlyProjection
        : [],
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      departmentBudgets: Array.isArray(parsed.departmentBudgets)
        ? parsed.departmentBudgets
        : [],
      apArItems: Array.isArray(parsed.apArItems) ? parsed.apArItems : [],
      pnlAdjustments: parsed.pnlAdjustments ?? budget.pnlAdjustments,
      customBuckets: Array.isArray(parsed.customBuckets) ? parsed.customBuckets : [],
      startupBudget: parsed.startupBudget,
    };

    const session: UnlockedBudgetSession = {
      budgetId: budget.id,
      aesKey: key,
      saltBase64: enc.salt,
      iterations,
      unlockedAt: Date.now(),
    };

    return { unlockedBudget, session };
  } catch {
    throw new Error(
      da
        ? 'Forkert adgangskode — budgettet kunne ikke låses op.'
        : 'Incorrect password — unable to unlock budget.'
    );
  }
}

/**
 * Decrypts a password-protected WorkspaceDataset using Web Crypto PBKDF2 + AES-GCM.
 * Returns a fully restored, permanently unlocked copy of the budget.
 */
export async function unlockBudgetWithPassword(
  budget: WorkspaceDataset,
  passphrase: string,
  language: LanguageCode = 'da'
): Promise<WorkspaceDataset> {
  if (!budget.encryptedPayload) return budget;
  const { unlockedBudget } = await unlockBudgetSessionWithPassword(
    budget,
    passphrase,
    language
  );
  return unlockedBudget;
}

export async function createSingleBudgetEncryptedVaultJson(
  budget: WorkspaceDataset,
  state: LedgerState,
  passphrase: string,
  language: LanguageCode = 'da'
): Promise<string> {
  const partition: StoragePartition = budget.mode === 'personal' ? 'personal' : 'business';
  const scopedState: LedgerState = {
    ...state,
    budgets: [budget],
  };
  return createEncryptedVaultJson(scopedState, partition, passphrase, language);
}


