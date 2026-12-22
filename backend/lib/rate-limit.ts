import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { getValidatedServerEnv } from './env';
import { logRedactedError } from './logger';
import { supabaseQuery, supabaseRest, supabaseRpc } from './supabase-rest';

/**
 * Login and request limits. With Supabase they are counted in the `rate_limits` table, so every server
 * instance sees the same numbers and a restart does not reset them. Without Supabase, or while it
 * cannot be reached, they are counted in this process: weaker, but never switched off.
 */
const MAX_TRACKED_KEYS = 5000;
const SHARED_STORE_TIMEOUT_MS = 3000;

interface RateLimitEntry {
  count: number;
  /** Request limits: when the whole allowance is back. Login tries: when the failures are forgotten. */
  resetAt: number;
  blockedUntil?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __dhRateLimits?: Map<string, RateLimitEntry>;
};

function getLocalStore(): Map<string, RateLimitEntry> {
  return (globalForRateLimit.__dhRateLimits ??= new Map<string, RateLimitEntry>());
}

function secondsUntil(time: number, now: number): number {
  return Math.max(1, Math.ceil((time - now) / 1000));
}

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  return trimmed && isIP(trimmed) !== 0 ? trimmed.slice(0, 64) : 'unknown';
}

function pruneExpiredEntries(
  store: Map<string, RateLimitEntry>,
  now: number,
  thresholdCount: number
): void {
  for (const [key, entry] of store.entries()) {
    if (now >= entry.resetAt) {
      store.delete(key);
    }
  }

  if (store.size >= MAX_TRACKED_KEYS) {
    for (const [key, entry] of store.entries()) {
      if (store.size < MAX_TRACKED_KEYS) break;
      if (entry.count < thresholdCount) {
        store.delete(key);
      }
    }
  }

  while (store.size >= MAX_TRACKED_KEYS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

/**
 * The visitor's address, as reported by the hosting platform's own proxy.
 *
 * `X-Forwarded-For` starts with whatever the visitor sent; each proxy appends the address it saw. So
 * only the last entries can be believed: one per proxy in front of the app.
 * - `TRUSTED_PROXY_HOPS`: how many proxies that is. Default 1: the host's own proxy, or one Nginx/Caddy.
 * - `CLIENT_IP_HEADER`: for hosts that set a dedicated header instead. Only use one that the host
 *   always overwrites.
 * Without any proxy the address can be faked, which is why logins are also limited per account.
 */
export function extractClientIp(
  request: Request,
  env: NodeJS.ProcessEnv = process.env
): string {
  const ownHeader = env.CLIENT_IP_HEADER?.trim();
  let candidate: string | undefined;
  if (ownHeader) {
    candidate = request.headers.get(ownHeader)?.trim();
  } else {
    const hops = Number(env.TRUSTED_PROXY_HOPS || 1);
    const chain = (request.headers.get('x-forwarded-for') ?? '')
      .split(',')
      .map((part) => part.trim());
    candidate = chain[Math.max(0, chain.length - (Number.isInteger(hops) && hops > 0 ? hops : 1))];
  }
  return candidate && isIP(candidate) !== 0 ? candidate.slice(0, 64) : 'unknown';
}

/** Hashed with the session secret, so the table holds no addresses or emails. */
function limitKey(bucket: string, principal: string): string {
  const { sessionSecret } = getValidatedServerEnv();
  const hash = createHmac('sha256', sessionSecret)
    .update(`${bucket}\n${principal.trim().toLowerCase()}`)
    .digest('hex');
  return `${bucket}-${hash}`;
}

/** The first row of a shared limit function, or null when this process has to count by itself. */
async function callSharedLimit<T>(name: string, params: Record<string, unknown>): Promise<T | null> {
  if (!getValidatedServerEnv().supabase.enabled) return null;
  const res = await supabaseRpc<T[]>(name, params, { timeoutMs: SHARED_STORE_TIMEOUT_MS });
  if (res.ok && res.data?.[0]) return res.data[0];
  logRedactedError('rate-limit', new Error(`${name} failed (${res.status}); counting in memory.`));
  return null;
}

async function clearLimits(keys: string[]): Promise<void> {
  for (const key of keys) getLocalStore().delete(key);
  if (!getValidatedServerEnv().supabase.enabled) return;
  const res = await supabaseRest(supabaseQuery('rate_limits').in('key', keys), {
    method: 'DELETE',
    authMode: 'service',
    timeoutMs: SHARED_STORE_TIMEOUT_MS,
  });
  if (!res.ok) logRedactedError('rate-limit', new Error(`Clearing failed (${res.status}).`));
}

/**
 * Counts one request by `principal` (an address or an account) against `bucket`: at most `maxRequests`
 * at once. The allowance refills steadily, one request every `windowMs / maxRequests`, so there is no
 * moment at which a full new set becomes available. Same rules as the SQL function `rate_limit_hit`.
 */
export async function consumeRateLimit(
  bucket: string,
  principal: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  const key = limitKey(bucket, principal);
  const shared = await callSharedLimit<{ allowed: boolean; remaining: number; retry_after: number }>(
    'rate_limit_hit',
    { p_key: key, p_max: maxRequests, p_window_seconds: Math.ceil(windowMs / 1000) }
  );
  if (shared) {
    return {
      allowed: shared.allowed,
      remaining: shared.remaining,
      ...(shared.allowed ? {} : { retryAfterSeconds: shared.retry_after }),
    };
  }

  const store = getLocalStore();
  const now = Date.now();
  if (!store.has(key)) pruneExpiredEntries(store, now, maxRequests);
  const step = windowMs / maxRequests;
  const resetAt = Math.max(store.get(key)?.resetAt ?? 0, now) + step;
  const limit = now + windowMs + 1; // The extra millisecond makes up for rounding
  if (resetAt > limit) {
    return { allowed: false, remaining: 0, retryAfterSeconds: secondsUntil(resetAt - windowMs, now) };
  }
  store.set(key, { count: Math.ceil((resetAt - now) / step), resetAt });
  return { allowed: true, remaining: Math.floor((limit - resetAt) / step) };
}

export async function resetRateLimit(bucket: string, principal: string): Promise<void> {
  await clearLimits([limitKey(bucket, principal)]);
}

/** Failed logins before waits begin and the bot check is needed. */
export const FREE_LOGIN_TRIES = 3;
export const MAX_LOGIN_WAIT_SECONDS = 120;
/**
 * The longest wait for a whole customer account, used only while the bot check is off. Without either,
 * guesses from many addresses at once would not be slowed down. Short, because it can also hold up the
 * real customer.
 */
export const MAX_ACCOUNT_WAIT_SECONDS = 10;
/** Failures are forgotten this long after the last one. */
const LOGIN_FAILURE_MEMORY_MS = 15 * 60 * 1000;

export type LoginRole = 'admin' | 'customer';

export interface LoginTry {
  /** try: check the password now. wait: too early. bot_check: the bot check must be passed first. */
  outcome: 'try' | 'wait' | 'bot_check';
  /** For `wait`: how long. For `try`: the wait that follows if this try fails. */
  retryAfterSeconds: number;
  /** Whether the next try needs the bot check. */
  botCheckNext: boolean;
}

/**
 * Mobile networks put many customers behind one address, so a customer's waits only count for their own
 * email there. For the admin the address alone counts.
 */
function loginKeys(role: LoginRole, ip: string, account: string): [address: string, account: string] {
  return [
    limitKey(`${role}-address`, role === 'admin' ? ip : `${ip}\n${account.trim()}`),
    limitKey(`${role}-account`, account),
  ];
}

function growingWait(failures: number, maxSeconds: number): number {
  return failures < FREE_LOGIN_TRIES
    ? 0
    : Math.min(maxSeconds, 2 ** (failures - FREE_LOGIN_TRIES + 1));
}

/**
 * Counts one login try, before the password is checked, so that parallel guesses cannot slip through.
 * After `FREE_LOGIN_TRIES` failures the address must wait 2, 4, 8, ... seconds between tries (at most
 * `MAX_LOGIN_WAIT_SECONDS`), and the bot check is needed, also when the failures on this account came
 * from other addresses. The account itself is never blocked for longer than `maxAccountWaitSeconds`, so
 * nobody can lock its owner out on purpose.
 * Same rules as the SQL function `login_attempt`.
 */
export async function beginLogin(
  role: LoginRole,
  ip: string,
  account: string,
  botCheckPassed: boolean,
  maxAccountWaitSeconds = 0
): Promise<LoginTry> {
  const [addressKey, accountKey] = loginKeys(role, ip, account);
  const shared = await callSharedLimit<{
    outcome: LoginTry['outcome'];
    retry_after: number;
    bot_check_next: boolean;
  }>('login_attempt', {
    p_address_key: addressKey,
    p_account_key: accountKey,
    p_bot_check_passed: botCheckPassed,
    p_free_tries: FREE_LOGIN_TRIES,
    p_max_wait_seconds: MAX_LOGIN_WAIT_SECONDS,
    p_account_max_wait_seconds: maxAccountWaitSeconds,
    p_window_seconds: LOGIN_FAILURE_MEMORY_MS / 1000,
  });
  if (shared) {
    return {
      outcome: shared.outcome,
      retryAfterSeconds: shared.retry_after,
      botCheckNext: shared.bot_check_next,
    };
  }

  const store = getLocalStore();
  const now = Date.now();
  pruneExpiredEntries(store, now, FREE_LOGIN_TRIES);
  const byAddress = store.get(addressKey);
  const byAccount = store.get(accountKey);

  const blockedUntil = Math.max(byAddress?.blockedUntil ?? 0, byAccount?.blockedUntil ?? 0);
  if (blockedUntil > now) {
    return { outcome: 'wait', retryAfterSeconds: secondsUntil(blockedUntil, now), botCheckNext: true };
  }
  const failures = Math.max(byAddress?.count ?? 0, byAccount?.count ?? 0);
  if (failures >= FREE_LOGIN_TRIES && !botCheckPassed) {
    return { outcome: 'bot_check', retryAfterSeconds: 0, botCheckNext: true };
  }

  const resetAt = now + LOGIN_FAILURE_MEMORY_MS;
  const addressCount = (byAddress?.count ?? 0) + 1;
  const accountCount = (byAccount?.count ?? 0) + 1;
  const addressWait = growingWait(addressCount, MAX_LOGIN_WAIT_SECONDS);
  const accountWait = growingWait(accountCount, maxAccountWaitSeconds);
  store.set(addressKey, { count: addressCount, resetAt, blockedUntil: now + addressWait * 1000 });
  store.set(accountKey, { count: accountCount, resetAt, blockedUntil: now + accountWait * 1000 });
  return {
    outcome: 'try',
    retryAfterSeconds: Math.max(addressWait, accountWait),
    botCheckNext: Math.max(addressCount, accountCount) >= FREE_LOGIN_TRIES,
  };
}

export async function clearLoginFailures(
  role: LoginRole,
  ip: string,
  account: string
): Promise<void> {
  await clearLimits(loginKeys(role, ip, account));
}

export interface UserRateLimitStoreAdapter {
  get(key: string): RateLimitEntry | undefined;
  set(key: string, value: RateLimitEntry): void;
  delete(key: string): void;
}

export interface ConsumeUserRateLimitOptions {
  routeKey: string;
  userId?: string | null;
  ip: string;
  maxRequests: number;
  windowMs: number;
  failureMode?: 'fail-open' | 'fail-closed';
  storeAdapter?: UserRateLimitStoreAdapter;
  logger?: { warn: (msg: string) => void };
}

export function consumeUserRateLimit(options: ConsumeUserRateLimitOptions): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
  degraded: boolean;
} {
  const {
    routeKey,
    userId,
    ip,
    maxRequests,
    windowMs,
    failureMode = 'fail-open',
    storeAdapter = getLocalStore(),
    logger,
  } = options;

  const principal =
    typeof userId === 'string' && userId.trim().length > 0
      ? `user:${userId.trim()}`
      : `ip:${normalizeIp(ip)}`;
  const key = `${routeKey}:${principal}`;
  const now = Date.now();

  try {
    const existing = storeAdapter.get(key);
    if (!existing || now >= existing.resetAt) {
      if (storeAdapter instanceof Map) {
        pruneExpiredEntries(storeAdapter, now, maxRequests);
      }
      storeAdapter.set(key, {
        count: 1,
        resetAt: now + windowMs,
      });
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        degraded: false,
      };
    }

    if (existing.count >= maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      );
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
        degraded: false,
      };
    }

    storeAdapter.set(key, {
      count: existing.count + 1,
      resetAt: existing.resetAt,
    });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - (existing.count + 1)),
      degraded: false,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    logger?.warn(`Rate limit store error for ${routeKey}: ${errMsg}`);
    return {
      allowed: failureMode !== 'fail-closed',
      remaining: 0,
      degraded: true,
    };
  }
}
