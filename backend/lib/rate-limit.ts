import { isIP } from 'node:net';

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_IPS = 5000;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __dhLoginRateLimit?: Map<string, RateLimitEntry>;
  __dhGeneralRateLimit?: Map<string, RateLimitEntry>;
};

function getRateLimitStore(): Map<string, RateLimitEntry> {
  if (!globalForRateLimit.__dhLoginRateLimit) {
    globalForRateLimit.__dhLoginRateLimit = new Map<string, RateLimitEntry>();
  }
  return globalForRateLimit.__dhLoginRateLimit;
}

function getGeneralRateLimitStore(): Map<string, RateLimitEntry> {
  if (!globalForRateLimit.__dhGeneralRateLimit) {
    globalForRateLimit.__dhGeneralRateLimit = new Map<string, RateLimitEntry>();
  }
  return globalForRateLimit.__dhGeneralRateLimit;
}

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  return trimmed && isIP(trimmed) !== 0 ? trimmed.slice(0, 64) : 'unknown';
}

function pruneExpiredEntries(
  store: Map<string, RateLimitEntry>,
  now: number,
  thresholdCount = MAX_FAILED_ATTEMPTS
): void {
  for (const [key, entry] of store.entries()) {
    if (now >= entry.resetAt) {
      store.delete(key);
    }
  }

  if (store.size >= MAX_TRACKED_IPS) {
    for (const [key, entry] of store.entries()) {
      if (store.size < MAX_TRACKED_IPS) break;
      if (entry.count < thresholdCount) {
        store.delete(key);
      }
    }
  }

  while (store.size >= MAX_TRACKED_IPS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

export function extractClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp && isIP(firstIp) !== 0) return firstIp.slice(0, 64);
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp && isIP(realIp) !== 0) return realIp.slice(0, 64);

  const cfConnectingIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfConnectingIp && isIP(cfConnectingIp) !== 0) {
    return cfConnectingIp.slice(0, 64);
  }

  return 'unknown';
}

export function checkLoginRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const store = getRateLimitStore();
  const key = normalizeIp(ip);
  const now = Date.now();
  const entry = store.get(key);

  if (!entry) {
    return { allowed: true };
  }

  if (now >= entry.resetAt) {
    store.delete(key);
    return { allowed: true };
  }

  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.resetAt - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true };
}

export function recordLoginFailure(ip: string): void {
  const store = getRateLimitStore();
  const key = normalizeIp(ip);
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || now >= existing.resetAt) {
    pruneExpiredEntries(store, now, MAX_FAILED_ATTEMPTS);
    store.set(key, {
      count: 1,
      resetAt: now + WINDOW_MS,
    });
    return;
  }

  existing.count += 1;
}

export function clearLoginFailures(ip: string): void {
  const store = getRateLimitStore();
  store.delete(normalizeIp(ip));
}

export function consumeRateLimit(
  bucket: string,
  ip: string,
  maxRequests: number,
  windowMs: number
): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
} {
  const store = getGeneralRateLimitStore();
  const key = `${bucket}:${normalizeIp(ip)}`;
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || now >= existing.resetAt) {
    pruneExpiredEntries(store, now, maxRequests);
    store.set(key, {
      count: 1,
      resetAt: now + windowMs,
    });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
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
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
  };
}

export function resetRateLimitBucket(bucket: string, ip: string): void {
  const store = getGeneralRateLimitStore();
  store.delete(`${bucket}:${normalizeIp(ip)}`);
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
    storeAdapter = getGeneralRateLimitStore(),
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
