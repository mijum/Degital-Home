import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { getValidatedServerEnv, isValidTotpSecretLiteral } from './env';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

export function decodeBase32(input: string): Buffer | null {
  if (!isValidTotpSecretLiteral(input)) return null;
  const cleaned = input.replace(/[\s=-]+/g, '').toUpperCase();

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return bytes.length > 0 ? Buffer.from(bytes) : null;
}

function computeHotp(secretKey: Buffer, counter: bigint): string {
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(counter);

  const hmac = createHmac('sha1', secretKey).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** DIGITS;
  return String(otp).padStart(DIGITS, '0');
}

export function generateTotpCode(
  base32Secret: string,
  timestampMs = Date.now()
): string | null {
  const key = decodeBase32(base32Secret);
  if (!key) return null;
  const step = BigInt(Math.floor(timestampMs / 1000 / STEP_SECONDS));
  return computeHotp(key, step);
}

export function verifyTotpCode(
  base32Secret: string,
  candidateCode: unknown,
  windowSteps = 1,
  timestampMs = Date.now()
): boolean {
  if (typeof candidateCode !== 'string') return false;
  const normalized = candidateCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;

  const key = decodeBase32(base32Secret);
  if (!key) return false;

  const currentStep = BigInt(Math.floor(timestampMs / 1000 / STEP_SECONDS));
  const candidateBuf = Buffer.from(normalized, 'utf8');

  let matched = false;
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const step = currentStep + BigInt(delta);
    if (step < BigInt(0)) continue;
    const expectedBuf = Buffer.from(computeHotp(key, step), 'utf8');
    if (
      expectedBuf.length === candidateBuf.length &&
      timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      matched = true;
    }
  }

  return matched;
}

export function getConfiguredTotpSecret(
  envMap: NodeJS.ProcessEnv = process.env
): string {
  const env = getValidatedServerEnv(undefined, envMap);
  const secret = env.admin.totpSecret;
  if (secret && !decodeBase32(secret)) {
    throw new Error(
      'ADMIN_TOTP_SECRET is malformed; refusing to disable configured 2FA.'
    );
  }
  return secret;
}

export function decodeBase32Secret(input: string): Buffer | null {
  return decodeBase32(input);
}

export function generateTotpSecret(byteLength = 20): string {
  const bytes = randomBytes(Math.max(10, byteLength));
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of bytes) {
    value = (value << 8) | byte;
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

export function generateTotpAtCounter(
  secretKey: Buffer,
  counter: number | bigint
): string {
  return computeHotp(secretKey, BigInt(counter));
}

const totpLastUsedStepByUser = new Map<string, number>();

export function resetTotpReplayGuardForTesting(): void {
  totpLastUsedStepByUser.clear();
}

export function verifyTotpCodeWithReplayGuard(
  userId: string,
  base32Secret: string,
  candidateCode: unknown,
  options?: { windowSteps?: number; nowMs?: number }
): { valid: boolean; matchedStep?: number; replayBlocked?: boolean } {
  if (typeof candidateCode !== 'string') {
    return { valid: false };
  }
  const normalized = candidateCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false };
  }

  const key = decodeBase32(base32Secret);
  if (!key) return { valid: false };

  const windowSteps = options?.windowSteps ?? 1;
  const nowMs = options?.nowMs ?? Date.now();
  const currentStep = Math.floor(nowMs / 1000 / STEP_SECONDS);
  const candidateBuf = Buffer.from(normalized, 'utf8');

  let matchedStep: number | undefined;
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expectedBuf = Buffer.from(computeHotp(key, BigInt(step)), 'utf8');
    if (
      expectedBuf.length === candidateBuf.length &&
      timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      matchedStep = step;
    }
  }

  if (matchedStep === undefined) {
    return { valid: false };
  }

  const lastUsedStep = totpLastUsedStepByUser.get(userId);
  if (lastUsedStep !== undefined && matchedStep <= lastUsedStep) {
    return { valid: false, replayBlocked: true };
  }

  totpLastUsedStepByUser.set(userId, matchedStep);
  return { valid: true, matchedStep };
}

export interface HashedRecoveryCodeRecord {
  salt: string;
  hash: string;
  used: boolean;
}

export function generateMfaRecoveryCodes(count = 8): {
  plaintextCodes: string[];
  hashedRecords: HashedRecoveryCodeRecord[];
} {
  const plaintextCodes: string[] = [];
  const hashedRecords: HashedRecoveryCodeRecord[] = [];

  for (let i = 0; i < count; i += 1) {
    const raw = randomBytes(5).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(formatted, salt, 32).toString('hex');
    plaintextCodes.push(formatted);
    hashedRecords.push({ salt, hash, used: false });
  }

  return { plaintextCodes, hashedRecords };
}

export function verifyAndConsumeRecoveryCode(
  candidateCode: string,
  hashedRecords: HashedRecoveryCodeRecord[]
): { valid: boolean } {
  if (typeof candidateCode !== 'string') return { valid: false };
  const normalized = candidateCode.trim().toUpperCase();
  if (!normalized) return { valid: false };

  for (const record of hashedRecords) {
    if (record.used) continue;
    const derived = scryptSync(normalized, record.salt, 32);
    const expected = Buffer.from(record.hash, 'hex');
    if (derived.length === expected.length && timingSafeEqual(derived, expected)) {
      record.used = true;
      return { valid: true };
    }
  }

  return { valid: false };
}

export function isAdminTotpEnabled(
  envMap: NodeJS.ProcessEnv = process.env
): boolean {
  const env = getValidatedServerEnv(undefined, envMap);
  if (!env.admin.totpEnabled) {
    return false;
  }
  if (!decodeBase32(env.admin.totpSecret)) {
    throw new Error(
      'ADMIN_TOTP_SECRET is malformed; refusing to disable configured 2FA.'
    );
  }
  return true;
}
