import { getValidatedServerEnv } from './env';
import { logRedactedError } from './logger';

const TIMEOUT_MS = 10_000;

export interface SupabaseUser {
  id: string;
  email: string;
  app_metadata?: { role?: unknown };
  user_metadata?: { full_name?: unknown; whatsapp_number?: unknown };
}

interface SupabaseAuthCall {
  method?: 'GET' | 'POST' | 'PUT';
  body?: object;
  accessToken?: string;
  /** The visitor's address, for calls that Supabase limits per address. */
  clientIp?: string;
  envMap?: NodeJS.ProcessEnv;
}

/**
 * One request to Supabase Auth.
 *
 * Supabase limits logins, sign-ups and emails per address, and what it sees is our server. So it has to
 * be told the visitor's address: otherwise all visitors share one limit, and a stranger's wrong
 * passwords block everybody's login. Supabase accepts that only with a `sb_secret_...` key, and with
 * "IP address forwarding" turned on in Authentication > Rate Limits.
 */
export function callSupabaseAuth(path: string, options: SupabaseAuthCall = {}): Promise<Response> {
  const { supabase } = getValidatedServerEnv(undefined, options.envMap);
  const { method = 'GET', body, accessToken, clientIp } = options;
  const headers: Record<string, string> =
    clientIp && clientIp !== 'unknown' && supabase.serviceRoleKey.startsWith('sb_secret_')
      ? { apikey: supabase.serviceRoleKey, 'Sb-Forwarded-For': clientIp }
      : { apikey: supabase.anonKey };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (body) headers['Content-Type'] = 'application/json';

  return fetch(`${supabase.url.replace(/\/$/, '')}/auth/v1/${path}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/**
 * The user an access token belongs to. Supabase looks the session up, so the answer is null as soon as
 * it was ended anywhere: by signing out, by a password change or by deleting the account. Also null
 * while Supabase cannot be reached, because then nobody can tell.
 */
export async function getSupabaseUser(
  accessToken: string,
  envMap?: NodeJS.ProcessEnv
): Promise<SupabaseUser | null> {
  try {
    const res = await callSupabaseAuth('user', { accessToken, envMap });
    if (!res.ok) {
      if (res.status >= 500) throw new Error(`Supabase Auth answered ${res.status}.`);
      return null;
    }
    const user = (await res.json()) as Partial<SupabaseUser> | null;
    return user?.id && user.email ? (user as SupabaseUser) : null;
  } catch (error) {
    logRedactedError('supabase-auth', error);
    return null;
  }
}

/** `local`: the session of this token. `others`: every other session of the same user. */
export async function endSupabaseSessions(
  accessToken: string,
  scope: 'local' | 'others',
  envMap?: NodeJS.ProcessEnv
): Promise<void> {
  try {
    const res = await callSupabaseAuth(`logout?scope=${scope}`, {
      method: 'POST',
      accessToken,
      envMap,
    });
    // 401 and 403: that session is already over
    if (!res.ok && res.status !== 401 && res.status !== 403) {
      throw new Error(`Supabase Auth answered ${res.status}.`);
    }
  } catch (error) {
    logRedactedError('supabase-logout', error);
  }
}
