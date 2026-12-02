export type SupabaseAuthMode = 'anon' | 'user' | 'service';

export interface SupabaseRestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  authMode?: SupabaseAuthMode;
  authToken?: string;
  prefer?: string;
}

export function getSupabaseEnv() {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/$/, '');
  const rawAnon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const rawService = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
  const anonKey = rawAnon && rawAnon.toLowerCase() !== 'none' ? rawAnon : '';
  const serviceKey =
    rawService && rawService.toLowerCase() !== 'none' ? rawService : '';

  return {
    url,
    anonKey,
    serviceKey,
    enabled: Boolean(url && anonKey),
  };
}

export async function supabaseRest<T>(
  tablePath: string,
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
        error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.',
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

  const headers: Record<string, string> = {
    apikey: apiKey,
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
  };

  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const normalizedPath = tablePath.replace(/^\/+/, '');

  try {
    const res = await fetch(`${url}/rest/v1/${normalizedPath}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });

    if (!res.ok) {
      const text = await res.text();
      return {
        ok: false,
        status: res.status,
        data: null,
        error: text || res.statusText,
      };
    }

    if (res.status === 204) {
      return { ok: true, status: res.status, data: null };
    }

    const text = await res.text();
    if (!text) return { ok: true, status: res.status, data: null };
    return { ok: true, status: res.status, data: JSON.parse(text) as T };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
