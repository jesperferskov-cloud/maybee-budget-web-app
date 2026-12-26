import { LanguageCode } from '../types/budget';

export const APP_SECURITY_STORAGE_KEY = 'maybee_budget_security_v1';

const PBKDF2_ITERATIONS = 250_000;
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW_STEPS = 1; // ±30s clock skew tolerance
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // excludes 0, O, 1, I

export type InactivityTimeoutMinutes = 0 | 2 | 5 | 10 | 15 | 30;

export interface EncryptedTotpSecret {
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
}

export interface AppSecurityConfig {
  version: 1;
  /** Whether the local startup passcode gate is enabled */
  passcodeEnabled: boolean;
  /** PBKDF2-SHA256 verifier hash of the app passcode (base64, never plain text) */
  passcodeHash?: string;
  /** 16-byte random salt for passcode verification (base64) */
  passcodeSalt?: string;
  passcodeIterations?: number;
  passcodeUpdatedAt?: string;

  /** Whether user-owned Authenticator app (TOTP) 2FA is enabled */
  totpEnabled: boolean;
  /** Account label shown in Authenticator app */
  totpAccountLabel?: string;
  /** AES-256-GCM encrypted Base32 TOTP secret (encrypted with passcode-derived key) */
  encryptedTotpSecret?: EncryptedTotpSecret;
  totpEnabledAt?: string;
  /** Last accepted 30-second time step for basic replay defense */
  lastAcceptedTotpStep?: number;

  /** Salted SHA-256 hashes of remaining one-time recovery codes (never plain text) */
  recoverySalt?: string;
  recoveryCodeHashes?: string[];
  /** AES-256-GCM encrypted copy of recovery codes (encrypted with passcode-derived key, never plain text) */
  encryptedRecoveryCodes?: EncryptedTotpSecret;

  /** Auto-lock preferences for protected budgets & startup app lock */
  autoLockOnTabHide: boolean;
  inactivityTimeoutMinutes: InactivityTimeoutMinutes;
}

export interface RecoveryCodeStatusEntry {
  code: string;
  used: boolean;
}

export function createDefaultSecurityConfig(): AppSecurityConfig {
  return {
    version: 1,
    passcodeEnabled: false,
    totpEnabled: false,
    autoLockOnTabHide: true,
    inactivityTimeoutMinutes: 5,
  };
}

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

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const enc = new TextEncoder();
  return timingSafeEqualBytes(enc.encode(a), enc.encode(b));
}

function ensureWebCrypto(language: LanguageCode = 'da'): SubtleCrypto {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error(
      language === 'da'
        ? 'Web Crypto API er ikke tilgængeligt i denne browser.'
        : 'Web Crypto API is unavailable in this browser context.'
    );
  }
  return window.crypto.subtle;
}

export function loadAppSecurityConfig(): AppSecurityConfig {
  if (typeof window === 'undefined') return createDefaultSecurityConfig();
  try {
    const raw = window.localStorage.getItem(APP_SECURITY_STORAGE_KEY);
    if (!raw) return createDefaultSecurityConfig();
    const parsed = JSON.parse(raw) as Partial<AppSecurityConfig>;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultSecurityConfig();
    }

    const validTimeouts: InactivityTimeoutMinutes[] = [0, 2, 5, 10, 15, 30];
    const timeout: InactivityTimeoutMinutes =
      typeof parsed.inactivityTimeoutMinutes === 'number' &&
      validTimeouts.includes(parsed.inactivityTimeoutMinutes as InactivityTimeoutMinutes)
        ? (parsed.inactivityTimeoutMinutes as InactivityTimeoutMinutes)
        : 5;

    const passcodeEnabled = Boolean(
      parsed.passcodeEnabled &&
        typeof parsed.passcodeHash === 'string' &&
        typeof parsed.passcodeSalt === 'string'
    );

    const totpEnabled = Boolean(
      passcodeEnabled &&
        parsed.totpEnabled &&
        parsed.encryptedTotpSecret &&
        typeof parsed.encryptedTotpSecret.ciphertext === 'string' &&
        typeof parsed.encryptedTotpSecret.salt === 'string' &&
        typeof parsed.encryptedTotpSecret.iv === 'string'
    );

    return {
      version: 1,
      passcodeEnabled,
      passcodeHash: passcodeEnabled ? parsed.passcodeHash : undefined,
      passcodeSalt: passcodeEnabled ? parsed.passcodeSalt : undefined,
      passcodeIterations:
        typeof parsed.passcodeIterations === 'number' && parsed.passcodeIterations >= 100_000
          ? parsed.passcodeIterations
          : PBKDF2_ITERATIONS,
      passcodeUpdatedAt:
        typeof parsed.passcodeUpdatedAt === 'string' ? parsed.passcodeUpdatedAt : undefined,
      totpEnabled,
      totpAccountLabel:
        typeof parsed.totpAccountLabel === 'string' ? parsed.totpAccountLabel : undefined,
      encryptedTotpSecret: totpEnabled ? parsed.encryptedTotpSecret : undefined,
      totpEnabledAt:
        typeof parsed.totpEnabledAt === 'string' ? parsed.totpEnabledAt : undefined,
      lastAcceptedTotpStep:
        typeof parsed.lastAcceptedTotpStep === 'number'
          ? parsed.lastAcceptedTotpStep
          : undefined,
      recoverySalt:
        totpEnabled && typeof parsed.recoverySalt === 'string'
          ? parsed.recoverySalt
          : undefined,
      recoveryCodeHashes:
        totpEnabled && Array.isArray(parsed.recoveryCodeHashes)
          ? parsed.recoveryCodeHashes.filter((h): h is string => typeof h === 'string')
          : undefined,
      encryptedRecoveryCodes:
        totpEnabled &&
        parsed.encryptedRecoveryCodes &&
        typeof parsed.encryptedRecoveryCodes.ciphertext === 'string' &&
        typeof parsed.encryptedRecoveryCodes.salt === 'string' &&
        typeof parsed.encryptedRecoveryCodes.iv === 'string'
          ? parsed.encryptedRecoveryCodes
          : undefined,
      autoLockOnTabHide:
        typeof parsed.autoLockOnTabHide === 'boolean' ? parsed.autoLockOnTabHide : true,
      inactivityTimeoutMinutes: timeout,
    };
  } catch {
    return createDefaultSecurityConfig();
  }
}

export function saveAppSecurityConfig(config: AppSecurityConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_SECURITY_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function clearAppSecurityConfig(): AppSecurityConfig {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(APP_SECURITY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return createDefaultSecurityConfig();
}

async function derivePasscodeVerifierBytes(
  passcode: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  language: LanguageCode = 'da'
): Promise<Uint8Array> {
  const subtle = ensureWebCrypto(language);
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return new Uint8Array(bits);
}

async function deriveSecretEncryptionKey(
  passcode: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  language: LanguageCode = 'da'
): Promise<CryptoKey> {
  const subtle = ensureWebCrypto(language);
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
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

async function encryptTotpSecret(
  base32Secret: string,
  passcode: string,
  language: LanguageCode = 'da'
): Promise<EncryptedTotpSecret> {
  const subtle = ensureWebCrypto(language);
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  window.crypto.getRandomValues(salt);
  window.crypto.getRandomValues(iv);

  const key = await deriveSecretEncryptionKey(
    passcode,
    salt,
    PBKDF2_ITERATIONS,
    language
  );
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(base32Secret)
  );

  return {
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptTotpSecret(
  encrypted: EncryptedTotpSecret,
  passcode: string,
  language: LanguageCode = 'da'
): Promise<string> {
  const subtle = ensureWebCrypto(language);
  const salt = base64ToBytes(encrypted.salt);
  const iv = base64ToBytes(encrypted.iv);
  const ciphertext = base64ToBytes(encrypted.ciphertext);
  const iterations =
    typeof encrypted.iterations === 'number' && encrypted.iterations >= 100_000
      ? encrypted.iterations
      : PBKDF2_ITERATIONS;

  const key = await deriveSecretEncryptionKey(passcode, salt, iterations, language);
  const plainBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return new TextDecoder().decode(plainBuffer);
}

export async function verifyAppPasscode(
  config: AppSecurityConfig,
  passcode: string,
  language: LanguageCode = 'da'
): Promise<boolean> {
  if (!config.passcodeEnabled || !config.passcodeHash || !config.passcodeSalt) {
    return true;
  }
  if (!passcode) return false;

  const salt = base64ToBytes(config.passcodeSalt);
  const expected = base64ToBytes(config.passcodeHash);
  const iterations =
    typeof config.passcodeIterations === 'number' && config.passcodeIterations >= 100_000
      ? config.passcodeIterations
      : PBKDF2_ITERATIONS;

  const actual = await derivePasscodeVerifierBytes(passcode, salt, iterations, language);
  return timingSafeEqualBytes(actual, expected);
}

export async function enableAppPasscode(
  currentConfig: AppSecurityConfig,
  newPasscode: string,
  language: LanguageCode = 'da'
): Promise<AppSecurityConfig> {
  const da = language === 'da';
  if (newPasscode.length < 4) {
    throw new Error(
      da
        ? 'App-adgangskoden skal være mindst 4 tegn.'
        : 'App passcode must be at least 4 characters.'
    );
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  window.crypto.getRandomValues(salt);
  const hashBytes = await derivePasscodeVerifierBytes(
    newPasscode,
    salt,
    PBKDF2_ITERATIONS,
    language
  );

  const updated: AppSecurityConfig = {
    ...currentConfig,
    passcodeEnabled: true,
    passcodeSalt: bytesToBase64(salt),
    passcodeHash: bytesToBase64(hashBytes),
    passcodeIterations: PBKDF2_ITERATIONS,
    passcodeUpdatedAt: new Date().toISOString(),
  };

  saveAppSecurityConfig(updated);
  return updated;
}

export async function changeAppPasscode(
  currentConfig: AppSecurityConfig,
  currentPasscode: string,
  newPasscode: string,
  language: LanguageCode = 'da'
): Promise<AppSecurityConfig> {
  const da = language === 'da';
  const valid = await verifyAppPasscode(currentConfig, currentPasscode, language);
  if (!valid) {
    throw new Error(
      da ? 'Nuværende app-adgangskode er forkert.' : 'Current app passcode is incorrect.'
    );
  }
  if (newPasscode.length < 4) {
    throw new Error(
      da
        ? 'Ny app-adgangskode skal være mindst 4 tegn.'
        : 'New app passcode must be at least 4 characters.'
    );
  }

  let nextEncryptedTotp = currentConfig.encryptedTotpSecret;
  if (currentConfig.totpEnabled && currentConfig.encryptedTotpSecret) {
    const plainSecret = await decryptTotpSecret(
      currentConfig.encryptedTotpSecret,
      currentPasscode,
      language
    );
    nextEncryptedTotp = await encryptTotpSecret(plainSecret, newPasscode, language);
  }

  let nextEncryptedRecovery = currentConfig.encryptedRecoveryCodes;
  if (currentConfig.totpEnabled && currentConfig.encryptedRecoveryCodes) {
    const plainRecoveryPayload = await decryptTotpSecret(
      currentConfig.encryptedRecoveryCodes,
      currentPasscode,
      language
    );
    nextEncryptedRecovery = await encryptTotpSecret(
      plainRecoveryPayload,
      newPasscode,
      language
    );
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  window.crypto.getRandomValues(salt);
  const hashBytes = await derivePasscodeVerifierBytes(
    newPasscode,
    salt,
    PBKDF2_ITERATIONS,
    language
  );

  const updated: AppSecurityConfig = {
    ...currentConfig,
    passcodeEnabled: true,
    passcodeSalt: bytesToBase64(salt),
    passcodeHash: bytesToBase64(hashBytes),
    passcodeIterations: PBKDF2_ITERATIONS,
    passcodeUpdatedAt: new Date().toISOString(),
    encryptedTotpSecret: nextEncryptedTotp,
    encryptedRecoveryCodes: nextEncryptedRecovery,
  };

  saveAppSecurityConfig(updated);
  return updated;
}

export async function disableAppPasscode(
  currentConfig: AppSecurityConfig,
  currentPasscode: string,
  language: LanguageCode = 'da'
): Promise<AppSecurityConfig> {
  const da = language === 'da';
  const valid = await verifyAppPasscode(currentConfig, currentPasscode, language);
  if (!valid) {
    throw new Error(
      da ? 'Adgangskoden er forkert.' : 'Incorrect passcode.'
    );
  }

  const updated: AppSecurityConfig = {
    ...currentConfig,
    passcodeEnabled: false,
    passcodeHash: undefined,
    passcodeSalt: undefined,
    passcodeIterations: undefined,
    passcodeUpdatedAt: undefined,
    totpEnabled: false,
    totpAccountLabel: undefined,
    encryptedTotpSecret: undefined,
    totpEnabledAt: undefined,
    lastAcceptedTotpStep: undefined,
    recoverySalt: undefined,
    recoveryCodeHashes: undefined,
    encryptedRecoveryCodes: undefined,
  };

  saveAppSecurityConfig(updated);
  return updated;
}

/* -------------------------------------------------------------------------- */
/* RFC 4648 Base32 + RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30-second interval)  */
/* -------------------------------------------------------------------------- */

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function decodeBase32(input: string): Uint8Array<ArrayBuffer> {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  const buffer = new ArrayBuffer(out.length);
  const bytes = new Uint8Array(buffer);
  bytes.set(out);
  return bytes;
}

/** Generates a cryptographically secure 160-bit (20-byte) Base32 TOTP secret */
export function generateTotpSecret(): string {
  const bytes = new Uint8Array(20);
  window.crypto.getRandomValues(bytes);
  return encodeBase32(bytes);
}

/** Formats Base32 secret into readable 4-character groups for manual authenticator entry */
export function formatTotpSecretForDisplay(base32Secret: string): string {
  const clean = base32Secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function buildTotpOtpAuthUri(
  base32Secret: string,
  accountLabel = 'Lokal enhed',
  issuer = 'maybee budget'
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountLabel)}`;
  const params = new URLSearchParams({
    secret: base32Secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export async function computeTotpCodeAtStep(
  base32Secret: string,
  timeStep: number,
  language: LanguageCode = 'da'
): Promise<string> {
  const subtle = ensureWebCrypto(language);
  const keyBytes = decodeBase32(base32Secret);

  const counterBuffer = new ArrayBuffer(8);
  const view = new DataView(counterBuffer);
  const high = Math.floor(timeStep / 0x100000000);
  const low = timeStep >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const hmacKey = await subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const sigBuffer = await subtle.sign('HMAC', hmacKey, counterBuffer);
  const hash = new Uint8Array(sigBuffer);
  const offset = hash[hash.length - 1] & 0x0f;
  const binary =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, '0');
}

export async function verifyTotpCode(
  base32Secret: string,
  userCode: string,
  options?: {
    nowMs?: number;
    lastAcceptedStep?: number;
    language?: LanguageCode;
  }
): Promise<{ valid: boolean; matchedStep?: number; replayed?: boolean }> {
  const cleanCode = userCode.replace(/\s+/g, '').replace(/-/g, '');
  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const currentStep = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  const language = options?.language ?? 'da';

  for (let delta = -TOTP_WINDOW_STEPS; delta <= TOTP_WINDOW_STEPS; delta++) {
    const candidateStep = currentStep + delta;
    const expected = await computeTotpCodeAtStep(base32Secret, candidateStep, language);
    if (timingSafeEqualStrings(cleanCode, expected)) {
      if (
        typeof options?.lastAcceptedStep === 'number' &&
        candidateStep <= options.lastAcceptedStep
      ) {
        return { valid: false, replayed: true };
      }
      return { valid: true, matchedStep: candidateStep };
    }
  }

  return { valid: false };
}

/* -------------------------------------------------------------------------- */
/* One-Time Recovery Codes (hashed at rest with salted SHA-256)               */
/* -------------------------------------------------------------------------- */

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const randomBytes = new Uint8Array(8);
    window.crypto.getRandomValues(randomBytes);
    let raw = '';
    for (let j = 0; j < 8; j++) {
      raw += RECOVERY_ALPHABET[randomBytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function hashRecoveryCode(
  code: string,
  saltBase64: string,
  language: LanguageCode = 'da'
): Promise<string> {
  const subtle = ensureWebCrypto(language);
  const normalized = normalizeRecoveryCode(code);
  const input = new TextEncoder().encode(`${saltBase64}:${normalized}`);
  const digest = await subtle.digest('SHA-256', input);
  return bytesToBase64(new Uint8Array(digest));
}

export async function activateTotpWithPasscode(params: {
  currentConfig: AppSecurityConfig;
  passcode: string;
  base32Secret: string;
  verificationCode: string;
  accountLabel: string;
  language?: LanguageCode;
}): Promise<{ config: AppSecurityConfig; recoveryCodes: string[] }> {
  const lang = params.language ?? 'da';
  const da = lang === 'da';

  const passcodeValid = await verifyAppPasscode(
    params.currentConfig,
    params.passcode,
    lang
  );
  if (!passcodeValid) {
    throw new Error(
      da
        ? 'App-adgangskoden er forkert.'
        : 'App passcode is incorrect.'
    );
  }

  const totpCheck = await verifyTotpCode(params.base32Secret, params.verificationCode, {
    language: lang,
  });
  if (!totpCheck.valid) {
    throw new Error(
      da
        ? 'Den 6-cifrede kode kunne ikke bekræftes. Tjek uret på din enhed og prøv den aktuelle kode.'
        : 'The 6-digit code could not be verified. Check your device clock and try the current code.'
    );
  }

  const encryptedTotpSecret = await encryptTotpSecret(
    params.base32Secret,
    params.passcode,
    lang
  );

  const recoveryCodes = generateRecoveryCodes(8);
  const recoverySaltBytes = new Uint8Array(new ArrayBuffer(16));
  window.crypto.getRandomValues(recoverySaltBytes);
  const recoverySalt = bytesToBase64(recoverySaltBytes);

  const recoveryCodeHashes = await Promise.all(
    recoveryCodes.map((code) => hashRecoveryCode(code, recoverySalt, lang))
  );
  const recoveryRecords = recoveryCodes.map((code, idx) => ({
    code,
    hash: recoveryCodeHashes[idx],
  }));
  const encryptedRecoveryCodes = await encryptTotpSecret(
    JSON.stringify(recoveryRecords),
    params.passcode,
    lang
  );

  const updated: AppSecurityConfig = {
    ...params.currentConfig,
    totpEnabled: true,
    totpAccountLabel: params.accountLabel.trim() || (da ? 'Lokal enhed' : 'Local device'),
    encryptedTotpSecret,
    totpEnabledAt: new Date().toISOString(),
    lastAcceptedTotpStep: totpCheck.matchedStep,
    recoverySalt,
    recoveryCodeHashes,
    encryptedRecoveryCodes,
  };

  saveAppSecurityConfig(updated);
  return { config: updated, recoveryCodes };
}

async function verifyPasscodeAndTotpStepUp(
  currentConfig: AppSecurityConfig,
  passcode: string,
  totpCode: string,
  language: LanguageCode = 'da'
): Promise<void> {
  const da = language === 'da';
  if (!currentConfig.totpEnabled || !currentConfig.encryptedTotpSecret) {
    throw new Error(
      da
        ? 'To-faktor-godkendelse er ikke aktiv.'
        : 'Two-factor authentication is not active.'
    );
  }
  const passcodeValid = await verifyAppPasscode(currentConfig, passcode, language);
  if (!passcodeValid) {
    throw new Error(
      da ? 'App-adgangskoden er forkert.' : 'App passcode is incorrect.'
    );
  }

  const plainSecret = await decryptTotpSecret(
    currentConfig.encryptedTotpSecret,
    passcode,
    language
  );
  const totpCheck = await verifyTotpCode(plainSecret, totpCode, {
    language,
  });
  if (!totpCheck.valid) {
    throw new Error(
      da
        ? 'Den 6-cifrede kode fra din authenticator-app er forkert. Tjek uret på din enhed og prøv igen.'
        : 'The 6-digit code from your authenticator app is incorrect. Check your device clock and try again.'
    );
  }
}

export async function revealRecoveryCodesWithAuth(
  currentConfig: AppSecurityConfig,
  passcode: string,
  totpCode: string,
  language: LanguageCode = 'da'
): Promise<{
  entries: RecoveryCodeStatusEntry[];
  unusedCodes: string[];
  hasEncryptedBackup: boolean;
}> {
  await verifyPasscodeAndTotpStepUp(currentConfig, passcode, totpCode, language);

  if (!currentConfig.encryptedRecoveryCodes) {
    return {
      entries: [],
      unusedCodes: [],
      hasEncryptedBackup: false,
    };
  }

  const decryptedJson = await decryptTotpSecret(
    currentConfig.encryptedRecoveryCodes,
    passcode,
    language
  );
  const parsed = JSON.parse(decryptedJson) as Array<{ code: string; hash: string }>;
  const remainingHashSet = new Set(currentConfig.recoveryCodeHashes ?? []);

  const entries: RecoveryCodeStatusEntry[] = Array.isArray(parsed)
    ? parsed
        .filter(
          (item): item is { code: string; hash: string } =>
            Boolean(item) &&
            typeof item.code === 'string' &&
            typeof item.hash === 'string'
        )
        .map((item) => ({
          code: item.code,
          used: !remainingHashSet.has(item.hash),
        }))
    : [];

  return {
    entries,
    unusedCodes: entries.filter((e) => !e.used).map((e) => e.code),
    hasEncryptedBackup: true,
  };
}

export async function regenerateRecoveryCodes(
  currentConfig: AppSecurityConfig,
  passcode: string,
  totpCode: string,
  language: LanguageCode = 'da'
): Promise<{ config: AppSecurityConfig; recoveryCodes: string[] }> {
  await verifyPasscodeAndTotpStepUp(currentConfig, passcode, totpCode, language);

  const recoveryCodes = generateRecoveryCodes(8);
  const recoverySaltBytes = new Uint8Array(new ArrayBuffer(16));
  window.crypto.getRandomValues(recoverySaltBytes);
  const recoverySalt = bytesToBase64(recoverySaltBytes);

  const recoveryCodeHashes = await Promise.all(
    recoveryCodes.map((code) => hashRecoveryCode(code, recoverySalt, language))
  );
  const recoveryRecords = recoveryCodes.map((code, idx) => ({
    code,
    hash: recoveryCodeHashes[idx],
  }));
  const encryptedRecoveryCodes = await encryptTotpSecret(
    JSON.stringify(recoveryRecords),
    passcode,
    language
  );

  const updated: AppSecurityConfig = {
    ...currentConfig,
    recoverySalt,
    recoveryCodeHashes,
    encryptedRecoveryCodes,
  };

  saveAppSecurityConfig(updated);
  return { config: updated, recoveryCodes };
}

export async function redeemRecoveryCode(
  currentConfig: AppSecurityConfig,
  codeInput: string,
  language: LanguageCode = 'da'
): Promise<{ valid: boolean; updatedConfig: AppSecurityConfig; remainingCount: number }> {
  if (
    !currentConfig.recoverySalt ||
    !Array.isArray(currentConfig.recoveryCodeHashes) ||
    currentConfig.recoveryCodeHashes.length === 0
  ) {
    return { valid: false, updatedConfig: currentConfig, remainingCount: 0 };
  }

  const candidateHash = await hashRecoveryCode(
    codeInput,
    currentConfig.recoverySalt,
    language
  );
  const candidateBytes = base64ToBytes(candidateHash);

  let matchedIndex = -1;
  for (let i = 0; i < currentConfig.recoveryCodeHashes.length; i++) {
    const storedBytes = base64ToBytes(currentConfig.recoveryCodeHashes[i]);
    if (timingSafeEqualBytes(candidateBytes, storedBytes)) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    return {
      valid: false,
      updatedConfig: currentConfig,
      remainingCount: currentConfig.recoveryCodeHashes.length,
    };
  }

  const remainingHashes = currentConfig.recoveryCodeHashes.filter(
    (_, idx) => idx !== matchedIndex
  );
  const updatedConfig: AppSecurityConfig = {
    ...currentConfig,
    recoveryCodeHashes: remainingHashes,
  };
  saveAppSecurityConfig(updatedConfig);

  return {
    valid: true,
    updatedConfig,
    remainingCount: remainingHashes.length,
  };
}

export async function disableTotp(
  currentConfig: AppSecurityConfig,
  passcode: string,
  language: LanguageCode = 'da'
): Promise<AppSecurityConfig> {
  const da = language === 'da';
  const valid = await verifyAppPasscode(currentConfig, passcode, language);
  if (!valid) {
    throw new Error(da ? 'App-adgangskoden er forkert.' : 'App passcode is incorrect.');
  }

  const updated: AppSecurityConfig = {
    ...currentConfig,
    totpEnabled: false,
    totpAccountLabel: undefined,
    encryptedTotpSecret: undefined,
    totpEnabledAt: undefined,
    lastAcceptedTotpStep: undefined,
    recoverySalt: undefined,
    recoveryCodeHashes: undefined,
    encryptedRecoveryCodes: undefined,
  };

  saveAppSecurityConfig(updated);
  return updated;
}

export function triggerRecoveryCodesDownload(
  codes: string[],
  language: LanguageCode = 'da'
): void {
  const da = language === 'da';
  const timestamp = new Date().toISOString().slice(0, 10);
  const lines = da
    ? [
        'maybee budget — Engangs-gendannelseskoder til to-faktor-godkendelse (TOTP)',
        `Oprettet: ${timestamp}`,
        '',
        'VIGTIGT: Alle data i maybee budget gemmes udelukkende lokalt i din browser.',
        'Opbevar disse koder et sikkert sted (fx i din adgangskodeadministrator).',
        'Hver kode kan kun bruges én gang.',
        '',
        ...codes.map((c, idx) => `${String(idx + 1).padStart(2, '0')}. ${c}`),
      ]
    : [
        'maybee budget — One-Time Two-Factor (TOTP) Recovery Codes',
        `Created: ${timestamp}`,
        '',
        'IMPORTANT: All maybee budget data is stored strictly locally in your browser.',
        'Store these codes in a safe place (e.g. your password manager).',
        'Each code can only be used once.',
        '',
        ...codes.map((c, idx) => `${String(idx + 1).padStart(2, '0')}. ${c}`),
      ];

  const blob = new Blob([lines.join('\n') + '\n'], {
    type: 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `maybee-budget-gendannelseskoder-${timestamp}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
