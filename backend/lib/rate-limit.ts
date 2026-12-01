const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_IPS = 5000;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __dhLoginRateLimit?: Map<string, RateLimitEntry>;
};

function getRateLimitStore(): Map<string, RateLimitEntry> {
  if (!globalForRateLimit.__dhLoginRateLimit) {
    globalForRateLimit.__dhLoginRateLimit = new Map<string, RateLimitEntry>();
  }
  return globalForRateLimit.__dhLoginRateLimit;
}

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  return trimmed ? trimmed.slice(0, 64) : 'unknown';
}

function pruneExpiredEntries(
  store: Map<string, RateLimitEntry>,
  now: number
): void {
  for (const [key, entry] of store.entries()) {
    if (now >= entry.resetAt) {
      store.delete(key);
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
    if (firstIp) return firstIp.slice(0, 64);
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const cfConnectingIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfConnectingIp) return cfConnectingIp.slice(0, 64);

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
    pruneExpiredEntries(store, now);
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
