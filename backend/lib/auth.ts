import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  getPasswordPolicyError,
  getValidatedServerEnv,
  isWeakPasswordLiteral,
} from './env';
import { logRedactedError } from './logger';
import { checkPassword, hashPassword, type PasswordRecord } from './password-hash';
import { openSessionToken, sealSessionToken } from './session-token';
import { callSupabaseAuth, endSupabaseSessions, getSupabaseUser } from './supabase-auth';

const SCRYPT_KEYLEN = 64;
const PROCESS_BOOTSTRAP_SALT = randomBytes(16);
const CREDENTIAL_SALT_HEX_REGEX = /^[0-9a-f]{32,128}$/i;
const CREDENTIAL_HASH_HEX_REGEX = /^[0-9a-f]{128}$/i;
const CURRENT_PASSWORD_POLICY_VERSION = 2;

const CREDENTIALS_PATH = path.join(
  process.cwd(),
  'backend',
  'data',
  'admin-credentials.json'
);

export interface AuthRuntimeOptions {
  envMap?: NodeJS.ProcessEnv;
  credentialsPath?: string;
}

interface StoredLocalCredentials extends PasswordRecord {
  session_version: number;
  updated_at: string;
  policy_version?: number;
}

const globalForAuthVersion = globalThis as typeof globalThis & {
  __dhAdminSessionVersion?: number;
  __dhRevokedAdminTokenHashes?: Map<string, number>;
};

const REVOKED_TOKEN_DEFAULT_TTL_MS = 1000 * 60 * 60 * 24;
const MAX_REVOKED_TOKENS = 10_000;

function getRevokedTokenStore(): Map<string, number> {
  if (!globalForAuthVersion.__dhRevokedAdminTokenHashes) {
    globalForAuthVersion.__dhRevokedAdminTokenHashes = new Map<string, number>();
  }
  return globalForAuthVersion.__dhRevokedAdminTokenHashes;
}

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function pruneRevokedTokens(store: Map<string, number>, nowMs: number): void {
  for (const [hash, expiresAt] of store.entries()) {
    if (nowMs > expiresAt) {
      store.delete(hash);
    }
  }
  while (store.size >= MAX_REVOKED_TOKENS) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

export function revokeAdminSessionToken(
  token: string | undefined | null,
  ttlMs = REVOKED_TOKEN_DEFAULT_TTL_MS
): void {
  if (!token || typeof token !== 'string') return;
  const trimmed = token.trim();
  if (!trimmed) return;
  const store = getRevokedTokenStore();
  const nowMs = Date.now();
  pruneRevokedTokens(store, nowMs);
  store.set(hashSessionToken(trimmed), nowMs + Math.max(1000, ttlMs));
}

export function isAdminSessionTokenRevoked(
  token: string | undefined | null
): boolean {
  if (!token || typeof token !== 'string') return false;
  const store = getRevokedTokenStore();
  const hash = hashSessionToken(token.trim());
  const expiresAt = store.get(hash);
  if (expiresAt === undefined) return false;
  if (Date.now() > expiresAt) {
    store.delete(hash);
    return false;
  }
  return true;
}

async function readLocalPasswordOverride(
  credentialsPath = CREDENTIALS_PATH
): Promise<StoredLocalCredentials | null> {
  try {
    const raw = await fs.readFile(
      /*turbopackIgnore: true*/ credentialsPath,
      'utf8'
    );
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    if (
      typeof record.salt !== 'string' ||
      !CREDENTIAL_SALT_HEX_REGEX.test(record.salt)
    ) {
      return null;
    }
    if (
      typeof record.hash !== 'string' ||
      !CREDENTIAL_HASH_HEX_REGEX.test(record.hash)
    ) {
      return null;
    }
    if (record.kdf !== undefined && typeof record.kdf !== 'string') {
      return null;
    }
    if (
      typeof record.session_version !== 'number' ||
      !Number.isInteger(record.session_version) ||
      record.session_version < 1
    ) {
      return null;
    }
    if (
      record.policy_version !== undefined &&
      (typeof record.policy_version !== 'number' ||
        !Number.isInteger(record.policy_version) ||
        record.policy_version < 1)
    ) {
      return null;
    }
    if (
      record.updated_at !== undefined &&
      (typeof record.updated_at !== 'string' ||
        !Number.isFinite(Date.parse(record.updated_at)))
    ) {
      return null;
    }

    return {
      salt: record.salt,
      hash: record.hash,
      ...(typeof record.kdf === 'string' ? { kdf: record.kdf } : {}),
      session_version: record.session_version,
      updated_at:
        typeof record.updated_at === 'string'
          ? record.updated_at
          : new Date().toISOString(),
      ...(typeof record.policy_version === 'number'
        ? { policy_version: record.policy_version }
        : {}),
    };
  } catch {
    return null;
  }
}

export async function hasLocalPasswordOverride(
  credentialsPath = CREDENTIALS_PATH
): Promise<boolean> {
  const stored = await readLocalPasswordOverride(credentialsPath);
  return stored !== null;
}

export async function getCurrentLocalSessionVersion(
  credentialsPath = CREDENTIALS_PATH
): Promise<number> {
  const stored = await readLocalPasswordOverride(credentialsPath);
  const fileVersion = stored ? stored.session_version : 1;
  if (credentialsPath !== CREDENTIALS_PATH) {
    return fileVersion;
  }
  const memVersion = globalForAuthVersion.__dhAdminSessionVersion ?? 1;
  return Math.max(fileVersion, memVersion);
}

async function writeLocalCredentials(
  credentialsPath: string,
  record: PasswordRecord,
  sessionVersion: number
): Promise<void> {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(credentialsPath), {
    recursive: true,
    mode: 0o700,
  });
  await fs.writeFile(
    /*turbopackIgnore: true*/ credentialsPath,
    JSON.stringify(
      {
        ...record,
        session_version: sessionVersion,
        policy_version: CURRENT_PASSWORD_POLICY_VERSION,
        updated_at: new Date().toISOString(),
      },
      null,
      2
    ),
    { encoding: 'utf8', mode: 0o600 }
  );
}

/**
 * Verifies an input password against the bootstrap ADMIN_PASSWORD env value
 * using crypto.scryptSync + timingSafeEqual (never plaintext or fast-hash comparison).
 */
export function verifyBootstrapPasswordWithScrypt(
  candidatePassword: string,
  configuredPassword: string
): boolean {
  if (!configuredPassword) return false;
  const candidateKey = scryptSync(
    candidatePassword,
    PROCESS_BOOTSTRAP_SALT,
    SCRYPT_KEYLEN
  );
  const expectedKey = scryptSync(
    configuredPassword,
    PROCESS_BOOTSTRAP_SALT,
    SCRYPT_KEYLEN
  );
  return timingSafeEqual(candidateKey, expectedKey);
}

export async function updateLocalAdminPassword(
  params: {
    currentPassword: string;
    newPassword: string;
  },
  options?: AuthRuntimeOptions
): Promise<{ ok: true; sessionVersion: number } | { ok: false; error: string }> {
  const serverEnv = getValidatedServerEnv(undefined, options?.envMap);
  const credentialsPath = options?.credentialsPath ?? CREDENTIALS_PATH;

  if (
    serverEnv.supabase.enabled ||
    serverEnv.admin.authConflict ||
    !serverEnv.admin.allowLocalFallback
  ) {
    return {
      ok: false,
      error:
        'Local password management is disabled when Supabase Auth is configured or local fallback is off.',
    };
  }

  const passwordPolicyError = getPasswordPolicyError(params.newPassword);
  if (passwordPolicyError) {
    return {
      ok: false,
      error: passwordPolicyError,
    };
  }

  const stored = await readLocalPasswordOverride(credentialsPath);
  let currentValid = false;
  if (stored) {
    currentValid = (await checkPassword(params.currentPassword, stored, 'text')).ok;
  } else {
    const envPass = serverEnv.admin.localPassword;
    if (serverEnv.isProduction && isWeakAdminPassword(envPass)) {
      return {
        ok: false,
        error:
          'Configured admin password does not meet production security requirements.',
      };
    }
    currentValid = verifyBootstrapPasswordWithScrypt(
      params.currentPassword,
      envPass
    );
  }

  if (!currentValid) {
    return { ok: false, error: 'Current password is incorrect.' };
  }

  const prevVersion = await getCurrentLocalSessionVersion(credentialsPath);
  const nextVersion = prevVersion + 1;
  if (credentialsPath === CREDENTIALS_PATH) {
    globalForAuthVersion.__dhAdminSessionVersion = nextVersion;
  }

  await writeLocalCredentials(
    credentialsPath,
    await hashPassword(params.newPassword, 'text'),
    nextVersion
  );

  return { ok: true, sessionVersion: nextVersion };
}

/** Local login has one admin and no email check, so the log must not show whatever email was typed. */
export const LOCAL_ADMIN_ID = 'admin@digitalhome.local';

export const ADMIN_COOKIE_NAME = 'dh_admin_session';
export const LEGACY_ADMIN_COOKIE_NAME = ADMIN_COOKIE_NAME;
export const HOST_ADMIN_COOKIE_NAME = '__Host-dh_admin_session';

// Short rolling session window (8 hours total TTL; rolls forward once < 4 hours remain)
export const DEFAULT_TTL_SECONDS = 60 * 60 * 8;
export const ROLLING_REFRESH_THRESHOLD_SECONDS = 60 * 60 * 4;

export interface AdminSessionPayload {
  sub: string;
  provider: 'supabase' | 'local';
  supabaseAccessToken?: string;
  iat?: number;
  ver?: number;
  exp: number;
}

function getSigningSecret(envMap: NodeJS.ProcessEnv = process.env): string {
  return getValidatedServerEnv({ requireSessionSecret: true }, envMap)
    .sessionSecret;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a, 'utf8').digest();
  const hashB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(hashA, hashB);
}

export function isLocalFallbackAllowed(
  envMap: NodeJS.ProcessEnv = process.env
): boolean {
  return getValidatedServerEnv(undefined, envMap).admin.allowLocalFallback;
}

export function isWeakAdminPassword(password: string): boolean {
  return isWeakPasswordLiteral(password);
}

export function getSessionCookieOptions(maxAge = DEFAULT_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/' as const,
    maxAge,
  };
}

export function getHostSessionCookieOptions(maxAge = DEFAULT_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: true,
    path: '/' as const,
    maxAge,
  };
}

export function shouldRefreshRollingSession(session: AdminSessionPayload): boolean {
  if (session.provider === 'supabase') {
    return false;
  }
  const remaining = session.exp - Math.floor(Date.now() / 1000);
  return remaining > 0 && remaining <= ROLLING_REFRESH_THRESHOLD_SECONDS;
}

export function extractJwtExpirationSeconds(jwt: string): number | null {
  const parts = jwt.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      const exp = (parsed as Record<string, unknown>).exp;
      if (typeof exp === 'number' && Number.isFinite(exp) && exp > 0) {
        return Math.floor(exp);
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function getSessionTtlSeconds(
  payload: Omit<AdminSessionPayload, 'exp'>,
  requestedTtl = DEFAULT_TTL_SECONDS
): number {
  const baseTtl =
    Number.isFinite(requestedTtl) && requestedTtl > 0
      ? Math.floor(requestedTtl)
      : DEFAULT_TTL_SECONDS;

  if (payload.provider === 'supabase' && payload.supabaseAccessToken) {
    const jwtExp = extractJwtExpirationSeconds(payload.supabaseAccessToken);
    if (jwtExp !== null) {
      const remaining = jwtExp - Math.floor(Date.now() / 1000);
      return remaining > 0 ? Math.min(baseTtl, remaining) : 0;
    }
  }

  return baseTtl;
}

export async function signAdminSession(
  payload: Omit<AdminSessionPayload, 'exp'>,
  ttlSeconds = DEFAULT_TTL_SECONDS,
  options?: AuthRuntimeOptions
): Promise<string> {
  const secret = getSigningSecret(options?.envMap);
  const credentialsPath = options?.credentialsPath ?? CREDENTIALS_PATH;
  const normalizedTtl = getSessionTtlSeconds(payload, ttlSeconds);
  if (normalizedTtl <= 0) {
    throw new Error('Upstream Supabase access token has expired.');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const resolvedVer =
    payload.ver ??
    (payload.provider === 'local'
      ? await getCurrentLocalSessionVersion(credentialsPath)
      : 1);

  const fullPayload: AdminSessionPayload = {
    sub: payload.sub,
    provider: payload.provider,
    ...(payload.supabaseAccessToken
      ? { supabaseAccessToken: payload.supabaseAccessToken }
      : {}),
    iat: nowSeconds,
    ver: resolvedVer,
    exp: nowSeconds + normalizedTtl,
  };

  return sealSessionToken('admin', fullPayload, secret);
}

/** What the login's own token says is not enough: Supabase is asked whether this is an admin. */
function isSupabaseAdmin(
  user: { email?: string; app_metadata?: { role?: unknown } } | undefined,
  envMap?: NodeJS.ProcessEnv
): boolean {
  const allowlist = getAllowlistedAdminEmails(envMap);
  return (
    user?.app_metadata?.role === 'admin' &&
    Boolean(user.email) &&
    (allowlist.length === 0 || allowlist.includes(user.email!.toLowerCase()))
  );
}

/**
 * The admin session in a cookie, or null. A Supabase login is confirmed with Supabase each time, so it
 * ends everywhere at once when the admin signs out, changes the password or loses the admin role.
 */
export async function verifyAdminSession(
  token: string | undefined | null,
  options?: AuthRuntimeOptions
): Promise<AdminSessionPayload | null> {
  const session = await readAdminSession(token, options);
  if (!session?.supabaseAccessToken) return session;

  const user = await getSupabaseUser(session.supabaseAccessToken, options?.envMap);
  return user &&
    user.email.toLowerCase() === session.sub.toLowerCase() &&
    isSupabaseAdmin(user, options?.envMap)
    ? session
    : null;
}

/** Ends the session in a cookie, on this server and in Supabase, so a copied cookie stops working. */
export async function endAdminSession(token: string | undefined): Promise<void> {
  const session = await readAdminSession(token);
  if (!session) return;
  revokeAdminSessionToken(token, session.exp * 1000 - Date.now());
  if (session.supabaseAccessToken) {
    await endSupabaseSessions(session.supabaseAccessToken, 'local');
  }
}

/** Signature, expiry and local password version; does not ask Supabase. */
async function readAdminSession(
  token: string | undefined | null,
  options?: AuthRuntimeOptions
): Promise<AdminSessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  if (isAdminSessionTokenRevoked(token)) return null;

  const secret = getSigningSecret(options?.envMap);
  const credentialsPath = options?.credentialsPath ?? CREDENTIALS_PATH;

  try {
    const candidate = openSessionToken('admin', token, secret);
    if (!candidate) return null;

    if (typeof candidate.sub !== 'string' || candidate.sub.trim().length === 0) {
      return null;
    }
    if (candidate.provider !== 'supabase' && candidate.provider !== 'local') {
      return null;
    }
    if (
      candidate.supabaseAccessToken !== undefined &&
      (typeof candidate.supabaseAccessToken !== 'string' ||
        candidate.supabaseAccessToken.length === 0)
    ) {
      return null;
    }
    if (
      typeof candidate.exp !== 'number' ||
      !Number.isFinite(candidate.exp) ||
      candidate.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    if (candidate.provider === 'supabase') {
      if (
        typeof candidate.supabaseAccessToken !== 'string' ||
        candidate.supabaseAccessToken.length === 0
      ) {
        return null;
      }
      const jwtExp = extractJwtExpirationSeconds(candidate.supabaseAccessToken);
      if (jwtExp !== null && jwtExp <= Math.floor(Date.now() / 1000)) {
        return null;
      }
    }

    // Enforce forced session invalidation when local password version advances
    if (candidate.provider === 'local') {
      const currentVer = await getCurrentLocalSessionVersion(credentialsPath);
      if (candidate.ver !== currentVer) {
        return null;
      }
    }

    return {
      sub: candidate.sub,
      provider: candidate.provider,
      ...(typeof candidate.supabaseAccessToken === 'string'
        ? { supabaseAccessToken: candidate.supabaseAccessToken }
        : {}),
      ...(typeof candidate.iat === 'number' ? { iat: candidate.iat } : {}),
      ...(typeof candidate.ver === 'number' ? { ver: candidate.ver } : {}),
      exp: candidate.exp,
    };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(
  envMap: NodeJS.ProcessEnv = process.env
): boolean {
  return getValidatedServerEnv(undefined, envMap).supabase.enabled;
}

function getAllowlistedAdminEmails(
  envMap: NodeJS.ProcessEnv = process.env
): string[] {
  return getValidatedServerEnv(undefined, envMap).admin.allowlistedEmails;
}

/** Never says why, so that nobody can find out who is an admin or test customers' passwords here. */
const LOGIN_REFUSED = 'Invalid admin email or password.';

export async function authenticateAdminCredentials(
  params: {
    email?: string;
    password: string;
    /** The visitor's address, which Supabase needs for its own login limit. */
    clientIp?: string;
  },
  options?: AuthRuntimeOptions
): Promise<
  | { ok: true; session: Omit<AdminSessionPayload, 'exp'> }
  | { ok: false; error: string; status?: number }
> {
  const { email, password } = params;
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  const serverEnv = getValidatedServerEnv(undefined, options?.envMap);
  const credentialsPath = options?.credentialsPath ?? CREDENTIALS_PATH;

  // The reasons are for the owner, so they go to the server log and not to the visitor
  const configProblem = serverEnv.supabase.misconfigured
    ? serverEnv.supabase.misconfigurationReason || 'Supabase configuration is incomplete.'
    : serverEnv.admin.authConflict
      ? 'Conflicting production authentication configuration: local fallback cannot be enabled with Supabase Auth.'
      : null;
  if (configProblem) {
    logRedactedError('admin-login', new Error(configProblem));
    return { ok: false, error: LOGIN_REFUSED };
  }

  // 1. Exclusive Supabase Auth when Supabase is configured (never fall through to local fallback)
  if (serverEnv.supabase.enabled) {
    const { allowlistedEmails } = serverEnv.admin;
    if (
      !trimmedEmail ||
      (allowlistedEmails.length > 0 && !allowlistedEmails.includes(trimmedEmail.toLowerCase()))
    ) {
      return { ok: false, error: LOGIN_REFUSED };
    }

    try {
      const res = await callSupabaseAuth('token?grant_type=password', {
        method: 'POST',
        body: { email: trimmedEmail, password },
        clientIp: params.clientIp,
        envMap: options?.envMap,
      });
      if (res.status === 429) {
        return { ok: false, status: 429, error: 'Too many login attempts. Please wait a few minutes.' };
      }
      if (res.status >= 500) throw new Error(`Supabase Auth answered ${res.status}.`);
      if (!res.ok) return { ok: false, error: LOGIN_REFUSED };

      const data = (await res.json()) as {
        access_token?: string;
        user?: { email?: string; app_metadata?: { role?: unknown } };
      };
      if (!data.access_token) return { ok: false, error: LOGIN_REFUSED };
      if (!isSupabaseAdmin(data.user, options?.envMap)) {
        // The password was right, so Supabase has just started a session that nobody will use
        await endSupabaseSessions(data.access_token, 'local', options?.envMap);
        return { ok: false, error: LOGIN_REFUSED };
      }
      return {
        ok: true,
        session: {
          sub: data.user!.email!,
          provider: 'supabase',
          supabaseAccessToken: data.access_token,
        },
      };
    } catch (error) {
      logRedactedError('admin-login', error);
      return { ok: false, status: 502, error: 'Unable to reach the login service. Please try again.' };
    }
  }

  // 2. Local fallback via validated scrypt override or ADMIN_PASSWORD (only when Supabase Auth is off)
  if (!serverEnv.admin.allowLocalFallback) {
    return {
      ok: false,
      error: 'Local admin authentication is disabled in production.',
    };
  }

  const storedOverride = await readLocalPasswordOverride(credentialsPath);
  if (storedOverride) {
    const { ok, upgrade } = await checkPassword(password, storedOverride, 'text');
    if (ok) {
      if (serverEnv.isProduction && isWeakAdminPassword(password)) {
        return {
          ok: false,
          error:
            'Stored local admin password does not meet production security requirements.',
        };
      }
      // Same password, stronger hash. Not when the password was changed in the meantime.
      if (upgrade && (await readLocalPasswordOverride(credentialsPath))?.hash === storedOverride.hash) {
        await writeLocalCredentials(credentialsPath, upgrade, storedOverride.session_version).catch(
          (error) => logRedactedError('password-upgrade', error)
        );
      }
      return {
        ok: true,
        session: {
          sub: LOCAL_ADMIN_ID,
          provider: 'local',
          ver: storedOverride.session_version,
        },
      };
    }
    return { ok: false, error: 'Invalid admin password.' };
  }

  const localAdminPassword = serverEnv.admin.localPassword;
  if (!localAdminPassword) {
    return {
      ok: false,
      error: serverEnv.isProduction
        ? 'Invalid admin credentials.'
        : 'Local admin authentication is not configured.',
    };
  }

  if (
    serverEnv.isProduction &&
    isWeakAdminPassword(localAdminPassword)
  ) {
    return {
      ok: false,
      error: 'Configured admin password does not meet production security requirements.',
    };
  }

  if (verifyBootstrapPasswordWithScrypt(password, localAdminPassword)) {
    return {
      ok: true,
      session: {
        sub: LOCAL_ADMIN_ID,
        provider: 'local',
        ver: 1,
      },
    };
  }

  return { ok: false, error: 'Invalid admin password.' };
}
