import { getValidatedServerEnv } from './env';

export type SupabaseAuthMode = 'anon' | 'user' | 'service';

export interface SupabaseRestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  authMode?: SupabaseAuthMode;
  authToken?: string;
  prefer?: string;
  /** Gives up after this long. Default: no limit of our own. */
  timeoutMs?: number;
}

const ALLOWED_TABLES = new Set([
  'site_settings',
  'products',
  'orders',
  'reviews',
  'faqs',
  'coupons',
  'media',
  'rate_limits',
]);

const ALLOWED_RPCS = new Set([
  'create_order_with_coupon_atomic',
  'rate_limit_hit',
  'login_attempt',
  'log_auth_event',
]);

const SAFE_IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]{0,60}$/;
const SAFE_SCALAR_VALUE_REGEX = /^[A-Za-z0-9._:@+-]{1,160}$/;
/** The addresses Supabase Auth accepts. They may contain characters like ' & / that no id has. */
const EMAIL_VALUE_REGEX = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9.-]{1,190}$/;

function assertValidTable(table: string): string {
  const clean = table.trim();
  if (!ALLOWED_TABLES.has(clean)) {
    throw new Error('Disallowed Supabase table identifier.');
  }
  return clean;
}

function assertValidColumn(column: string): string {
  const clean = column.trim();
  if (!SAFE_IDENTIFIER_REGEX.test(clean)) {
    throw new Error('Disallowed Supabase column identifier.');
  }
  return clean;
}

function assertSafeFilterScalar(val: string | number | boolean): string {
  const str = String(val).trim();
  if (!SAFE_SCALAR_VALUE_REGEX.test(str)) {
    throw new Error('Unsafe Supabase filter parameter rejected.');
  }
  return str;
}

export class SupabaseQueryBuilder {
  private readonly table: string;
  private readonly params: URLSearchParams;

  constructor(table: string) {
    this.table = assertValidTable(table);
    this.params = new URLSearchParams();
  }

  select(columns = '*'): this {
    if (columns !== '*') {
      for (const col of columns.split(',')) {
        assertValidColumn(col);
      }
    }
    this.params.set('select', columns);
    return this;
  }

  eq(column: string, value: string | number | boolean): this {
    const col = assertValidColumn(column);
    // Everything after `eq.` is one plain value, and URLSearchParams encodes it
    const safeVal = EMAIL_VALUE_REGEX.test(String(value))
      ? String(value)
      : assertSafeFilterScalar(value);
    this.params.append(col, `eq.${safeVal}`);
    return this;
  }

  in(column: string, values: Array<string | number>): this {
    const col = assertValidColumn(column);
    if (values.length === 0) {
      throw new Error('Empty .in() filter array is not allowed.');
    }
    const encodedList = values.map((v) => assertSafeFilterScalar(v)).join(',');
    this.params.append(col, `in.(${encodedList})`);
    return this;
  }

  order(
    clauses: Array<{ column: string; ascending?: boolean }>
  ): this {
    const parts = clauses.map(({ column, ascending }) => {
      const col = assertValidColumn(column);
      return `${col}.${ascending === false ? 'desc' : 'asc'}`;
    });
    if (parts.length > 0) {
      this.params.set('order', parts.join(','));
    }
    return this;
  }

  limit(count: number): this {
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      throw new Error('Invalid query limit.');
    }
    this.params.set('limit', String(count));
    return this;
  }

  onConflict(column: string): this {
    const col = assertValidColumn(column);
    this.params.set('on_conflict', col);
    return this;
  }

  build(): string {
    const qs = this.params.toString();
    return qs ? `${this.table}?${qs}` : this.table;
  }
}

export function supabaseQuery(table: string): SupabaseQueryBuilder {
  return new SupabaseQueryBuilder(table);
}

function isJwtToken(token: string): boolean {
  return token.trim().startsWith('eyJ');
}

/** New `sb_…` keys go in `apikey` only; older JWT keys and user tokens also in `Authorization`. */
export function supabaseKeyHeaders(apiKey: string, bearer = apiKey): Record<string, string> {
  return {
    apikey: apiKey,
    ...(isJwtToken(bearer) ? { Authorization: `Bearer ${bearer}` } : {}),
  };
}

function buildSupabaseHeaders(
  apiKey: string,
  bearer: string,
  prefer?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    ...supabaseKeyHeaders(apiKey, bearer),
    'Content-Type': 'application/json',
  };
  if (prefer) {
    headers.Prefer = prefer;
  }
  return headers;
}

export function getSupabaseEnv() {
  const { supabase } = getValidatedServerEnv({
    requireConsistentPersistence: true,
  });
  return {
    url: supabase.url,
    anonKey: supabase.anonKey,
    serviceKey: supabase.serviceRoleKey,
    enabled: supabase.enabled,
  };
}

export async function supabaseRest<T>(
  tableOrBuiltQuery: string | SupabaseQueryBuilder,
  options: SupabaseRestOptions = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const { url, anonKey, serviceKey, enabled } = getSupabaseEnv();
  if (!enabled) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: 'Supabase not configured',
    };
  }

  const resolvedQuery =
    tableOrBuiltQuery instanceof SupabaseQueryBuilder
      ? tableOrBuiltQuery.build()
      : tableOrBuiltQuery;

  const [rawTable] = resolvedQuery.replace(/^\/+/, '').split('?');
  if (!ALLOWED_TABLES.has(rawTable)) {
    return {
      ok: false,
      status: 400,
      data: null,
      error: 'Invalid table path.',
    };
  }

  const authMode: SupabaseAuthMode =
    options.authMode ?? (options.authToken ? 'user' : 'anon');

  let apiKey: string;
  let bearer: string;

  if (authMode === 'anon') {
    apiKey = anonKey;
    bearer = anonKey;
  } else if (authMode === 'user') {
    const authToken = options.authToken?.trim() ?? '';
    if (!options.authToken || !authToken) {
      return {
        ok: false,
        status: 401,
        data: null,
        error: 'Missing auth token for Supabase user mode.',
      };
    }
    apiKey = anonKey;
    bearer = authToken;
  } else if (authMode === 'service') {
    const trimmedServiceKey = serviceKey.trim();
    if (!serviceKey || !trimmedServiceKey) {
      return {
        ok: false,
        status: 500,
        data: null,
        error: 'Database service configuration error.',
      };
    }
    apiKey = trimmedServiceKey;
    bearer = trimmedServiceKey;
  } else {
    return {
      ok: false,
      status: 400,
      data: null,
      error: 'Invalid Supabase auth mode.',
    };
  }

  const headers = buildSupabaseHeaders(apiKey, bearer, options.prefer);

  const normalizedPath = resolvedQuery.replace(/^\/+/, '');

  try {
    const res = await fetch(`${url}/rest/v1/${normalizedPath}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
      signal: options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined,
    });

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: 'Upstream database request failed.',
      };
    }

    if (res.status === 204) {
      return { ok: true, status: res.status, data: null };
    }

    const text = await res.text();
    if (!text) return { ok: true, status: res.status, data: null };
    return { ok: true, status: res.status, data: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      status: 500,
      data: null,
      error: 'Database network error.',
    };
  }
}

export async function supabaseRpc<T>(
  fnName: string,
  params: Record<string, unknown>,
  options: Omit<SupabaseRestOptions, 'method' | 'body'> = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const { url, anonKey, serviceKey, enabled } = getSupabaseEnv();
  if (!enabled) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: 'Supabase not configured',
    };
  }

  const cleanFn = fnName.trim();
  if (!ALLOWED_RPCS.has(cleanFn)) {
    return {
      ok: false,
      status: 400,
      data: null,
      error: 'Disallowed Supabase RPC identifier.',
    };
  }

  const authMode: SupabaseAuthMode = options.authMode ?? 'service';
  let apiKey: string;
  let bearer: string;

  if (authMode === 'service') {
    const trimmedServiceKey = serviceKey.trim();
    if (!trimmedServiceKey) {
      return {
        ok: false,
        status: 500,
        data: null,
        error: 'Database service configuration error.',
      };
    }
    apiKey = trimmedServiceKey;
    bearer = trimmedServiceKey;
  } else if (authMode === 'user') {
    const authToken = options.authToken?.trim() ?? '';
    if (!authToken) {
      return {
        ok: false,
        status: 401,
        data: null,
        error: 'Missing auth token for Supabase user mode.',
      };
    }
    apiKey = anonKey;
    bearer = authToken;
  } else {
    apiKey = anonKey;
    bearer = anonKey;
  }

  try {
    const res = await fetch(`${url}/rest/v1/rpc/${cleanFn}`, {
      method: 'POST',
      headers: buildSupabaseHeaders(apiKey, bearer, options.prefer),
      body: JSON.stringify(params),
      cache: 'no-store',
      signal: options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined,
    });

    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: text || 'Upstream RPC request failed.',
      };
    }

    if (!text) return { ok: true, status: res.status, data: null };
    return { ok: true, status: res.status, data: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      status: 500,
      data: null,
      error: 'Database network error.',
    };
  }
}
