import { createHash } from 'node:crypto';

export class IdempotencyConflictError extends Error {
  readonly code = 'IDEMPOTENCY_CONFLICT';
  readonly status = 409;

  constructor(message: string) {
    super(message);
    this.name = 'IdempotencyConflictError';
  }
}

interface IdempotencyEntry<T> {
  callerId: string;
  key: string;
  requestHash: string;
  status: 'in_progress' | 'completed';
  inFlightPromise?: Promise<T>;
  result?: T;
  createdAtMs: number;
}

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// On globalThis, like the rate limiter: one registry per process, also across development reloads
const globalForIdempotency = globalThis as typeof globalThis & {
  __dhIdempotency?: Map<string, IdempotencyEntry<unknown>>;
};
const idempotencyStore = (globalForIdempotency.__dhIdempotency ??= new Map<
  string,
  IdempotencyEntry<unknown>
>());

export function computeIdempotencyPayloadHash(payload: unknown): string {
  const serialized =
    typeof payload === 'string' ? payload : JSON.stringify(payload);
  return createHash('sha256').update(serialized, 'utf8').digest('hex');
}

export function normalizeTransactionId(rawTrxId: string): string {
  return rawTrxId.trim().toUpperCase();
}

function purgeExpiredEntries(nowMs: number): void {
  for (const [k, entry] of idempotencyStore.entries()) {
    if (nowMs - entry.createdAtMs > IDEMPOTENCY_TTL_MS) {
      idempotencyStore.delete(k);
    }
  }
}

/**
 * Claim-First Payment & Order Idempotency Engine:
 * Atomically claims `(callerId, idempotencyKey)` BEFORE executing any side effects.
 * - If an identical request is already in flight or completed, returns the single
 *   execution result with `replayed: true`.
 * - If the same `(callerId, idempotencyKey)` is sent with a different payload hash,
 *   throws `IdempotencyConflictError` (HTTP 409).
 * - If the execution fails, releases the claim so the client can safely retry.
 */
export async function claimOrAwaitIdempotencyKey<T>(params: {
  callerId: string;
  idempotencyKey: string;
  requestHash: string;
  execute: () => Promise<T>;
}): Promise<{ result: T; replayed: boolean }> {
  const cleanCaller = params.callerId.trim();
  const cleanKey = params.idempotencyKey.trim();
  if (!cleanCaller || !cleanKey) {
    const result = await params.execute();
    return { result, replayed: false };
  }

  const nowMs = Date.now();
  purgeExpiredEntries(nowMs);

  const compositeKey = `${cleanCaller}::${cleanKey}`;
  const existing = idempotencyStore.get(compositeKey) as
    | IdempotencyEntry<T>
    | undefined;

  if (existing) {
    if (existing.requestHash !== params.requestHash) {
      throw new IdempotencyConflictError(
        'Idempotency-Key has already been used with a different request payload.'
      );
    }
    if (existing.status === 'completed' && existing.result !== undefined) {
      return { result: existing.result, replayed: true };
    }
    if (existing.inFlightPromise) {
      const result = await existing.inFlightPromise;
      return { result, replayed: true };
    }
  }

  let resolveFlight!: (val: T) => void;
  let rejectFlight!: (err: unknown) => void;
  const inFlightPromise = new Promise<T>((resolve, reject) => {
    resolveFlight = resolve;
    rejectFlight = reject;
  });

  // Prevent unhandled rejection warnings on awaited shared promises
  inFlightPromise.catch(() => undefined);

  const entry: IdempotencyEntry<T> = {
    callerId: cleanCaller,
    key: cleanKey,
    requestHash: params.requestHash,
    status: 'in_progress',
    inFlightPromise,
    createdAtMs: nowMs,
  };
  idempotencyStore.set(compositeKey, entry as IdempotencyEntry<unknown>);

  try {
    const result = await params.execute();
    entry.status = 'completed';
    entry.result = result;
    entry.inFlightPromise = undefined;
    resolveFlight(result);
    return { result, replayed: false };
  } catch (err) {
    idempotencyStore.delete(compositeKey);
    rejectFlight(err);
    throw err;
  }
}

export function clearIdempotencyStoreForTesting(): void {
  idempotencyStore.clear();
}
