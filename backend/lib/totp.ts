import { createHmac, timingSafeEqual } from 'node:crypto';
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
