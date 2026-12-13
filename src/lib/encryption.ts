import crypto from 'crypto';

const ENCRYPTION_PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit IV recommended for AES-GCM

export const HOST_KYC_ENCRYPTED_FIELDS = [
  'pan_number',
  'bank_account_number',
  'bank_ifsc',
  'bank_beneficiary_name',
] as const;

let hasWarnedFallbackKey = false;

/**
 * Derives a 32-byte AES-256 key from DATA_ENCRYPTION_KEY (preferred)
 * or falls back to HMAC-derived key from SUPABASE_SERVICE_ROLE_KEY / NEXTAUTH_SECRET.
 */
function getEncryptionKey(): Buffer {
  const rawKey = process.env.DATA_ENCRYPTION_KEY?.trim();

  if (rawKey) {
    // If a 64-char hex string is provided, use it directly as 32 bytes
    if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
      return Buffer.from(rawKey, 'hex');
    }
    // Otherwise derive a deterministic 32-byte key from the passphrase
    return crypto.createHash('sha256').update(rawKey, 'utf8').digest();
  }

  const fallbackSecret =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXTAUTH_SECRET?.trim();

  if (!fallbackSecret) {
    throw new Error(
      'Encryption key unavailable: set DATA_ENCRYPTION_KEY in environment variables.'
    );
  }

  if (!hasWarnedFallbackKey) {
    hasWarnedFallbackKey = true;
    console.warn(
      '[encryption] DATA_ENCRYPTION_KEY is not set; deriving encryption key from server secret. Set a dedicated DATA_ENCRYPTION_KEY for production.'
    );
  }

  return crypto
    .createHmac('sha256', 'staycool-data-encryption-v1')
    .update(fallbackSecret)
    .digest();
}

/**
 * Encrypts a single string value using AES-256-GCM.
 * Returns null/undefined as null, and is idempotent for already-encrypted values.
 */
export function encryptField(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value === '') {
    return value ?? null;
  }

  if (value.startsWith(ENCRYPTION_PREFIX)) {
    return value;
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${ENCRYPTION_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a single AES-256-GCM encrypted string value.
 * Returns legacy plaintext values unchanged for backward compatibility.
 */
export function decryptField(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value === '') {
    return value ?? null;
  }

  if (!value.startsWith(ENCRYPTION_PREFIX)) {
    return value;
  }

  const payload = value.slice(ENCRYPTION_PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    console.error('[encryption] Malformed encrypted payload');
    return null;
  }

  try {
    const [ivB64, authTagB64, ciphertextB64] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(authTagB64, 'base64');
    const ciphertext = Buffer.from(ciphertextB64, 'base64');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch (err) {
    console.error('[encryption] Failed to decrypt field:', err);
    return null;
  }
}

/**
 * Encrypts specified string fields on an object copy.
 */
export function encryptFields<T extends Record<string, any>>(
  record: T,
  fields: readonly (keyof T)[]
): T {
  const copy = { ...record };
  for (const field of fields) {
    const val = copy[field];
    if (typeof val === 'string') {
      copy[field] = encryptField(val) as T[keyof T];
    }
  }
  return copy;
}

/**
 * Decrypts specified string fields on an object copy.
 */
export function decryptFields<T extends Record<string, any>>(
  record: T,
  fields: readonly (keyof T)[]
): T {
  const copy = { ...record };
  for (const field of fields) {
    const val = copy[field];
    if (typeof val === 'string') {
      copy[field] = decryptField(val) as T[keyof T];
    }
  }
  return copy;
}

/**
 * Masks a sensitive identifier (e.g. Aadhaar, PAN, bank account) keeping only the last N chars.
 */
export function maskSensitiveValue(
  value: string | null | undefined,
  visibleEnd = 4
): string {
  if (!value) return '';
  const cleaned = value.trim();
  if (cleaned.length <= visibleEnd) {
    return '*'.repeat(cleaned.length);
  }
  return `${'*'.repeat(cleaned.length - visibleEnd)}${cleaned.slice(-visibleEnd)}`;
}
