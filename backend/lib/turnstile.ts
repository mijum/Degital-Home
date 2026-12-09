import { createHash } from 'node:crypto';
import { safeFetch } from './ssrf';

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TOKEN_REPLAY_TTL_MS = 300 * 1000; // 300 seconds single-use token TTL

const consumedTurnstileTokens = new Map<string, number>();

function hashTurnstileToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function purgeConsumedTokens(nowMs: number): void {
  for (const [hash, expiresAt] of consumedTurnstileTokens.entries()) {
    if (nowMs > expiresAt) {
      consumedTurnstileTokens.delete(hash);
    }
  }
}

export interface TurnstileVerificationOptions {
  token: unknown;
  secretKey?: string;
  remoteIp?: string;
  expectedHostname?: string;
  expectedAction?: string;
  fetchImpl?: typeof fetch;
}

export interface TurnstileVerificationResult {
  ok: boolean;
  errorCode?:
    | 'MISSING_TOKEN'
    | 'TOKEN_REPLAYED'
    | 'VERIFICATION_FAILED'
    | 'HOSTNAME_MISMATCH'
    | 'ACTION_MISMATCH'
    | 'UPSTREAM_ERROR';
}

interface TurnstileSiteverifyResponse {
  success?: boolean;
  hostname?: string;
  action?: string;
  'error-codes'?: string[];
}

/**
 * Validates a Cloudflare Turnstile token server-side against `/turnstile/v0/siteverify`:
 * - Enforces single-use token replay protection (300s TTL cache of SHA-256 token hashes).
 * - Verifies `success === true`.
 * - Verifies `hostname === expectedHostname` when provided.
 * - Verifies `action === expectedAction` when provided.
 */
export async function verifyTurnstileToken(
  options: TurnstileVerificationOptions
): Promise<TurnstileVerificationResult> {
  if (typeof options.token !== 'string' || !options.token.trim()) {
    return { ok: false, errorCode: 'MISSING_TOKEN' };
  }

  const cleanToken = options.token.trim();
  if (cleanToken.length > 2048) {
    return { ok: false, errorCode: 'VERIFICATION_FAILED' };
  }

  const nowMs = Date.now();
  purgeConsumedTokens(nowMs);

  const tokenHash = hashTurnstileToken(cleanToken);
  if (consumedTurnstileTokens.has(tokenHash)) {
    return { ok: false, errorCode: 'TOKEN_REPLAYED' };
  }

  const secretKey =
    options.secretKey ?? process.env.TURNSTILE_SECRET_KEY?.trim() ?? '';
  if (!secretKey) {
    // If Turnstile is not configured in environment, fail closed only when explicitly required
    return { ok: false, errorCode: 'UPSTREAM_ERROR' };
  }

  // Claim token hash before network call to prevent concurrent replay races
  consumedTurnstileTokens.set(tokenHash, nowMs + TOKEN_REPLAY_TTL_MS);

  try {
    const form = new URLSearchParams();
    form.set('secret', secretKey);
    form.set('response', cleanToken);
    if (options.remoteIp) {
      form.set('remoteip', options.remoteIp);
    }

    const res = await safeFetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      allowedHosts: ['challenges.cloudflare.com'],
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      timeoutMs: 5000,
      fetchImpl: options.fetchImpl,
      dnsLookup: async () => [{ address: '104.16.132.229', family: 4 }],
    });

    if (!res.ok) {
      consumedTurnstileTokens.delete(tokenHash);
      return { ok: false, errorCode: 'UPSTREAM_ERROR' };
    }

    const data = (await res.json()) as TurnstileSiteverifyResponse;
    if (data.success !== true) {
      return { ok: false, errorCode: 'VERIFICATION_FAILED' };
    }

    if (
      options.expectedHostname &&
      data.hostname?.toLowerCase() !== options.expectedHostname.toLowerCase()
    ) {
      return { ok: false, errorCode: 'HOSTNAME_MISMATCH' };
    }

    if (options.expectedAction && data.action !== options.expectedAction) {
      return { ok: false, errorCode: 'ACTION_MISMATCH' };
    }

    return { ok: true };
  } catch {
    consumedTurnstileTokens.delete(tokenHash);
    return { ok: false, errorCode: 'UPSTREAM_ERROR' };
  }
}

export function clearTurnstileReplayCacheForTesting(): void {
  consumedTurnstileTokens.clear();
}
