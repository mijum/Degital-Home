import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import {
  extractJwtExpirationSeconds,
  isAdminSessionTokenRevoked as isTokenRevoked,
  revokeAdminSessionToken as revokeToken,
} from './auth';
import { getAppBaseUrl, getValidatedServerEnv } from './env';
import { logRedactedError } from './logger';
import { checkPassword, hashPassword, type PasswordRecord } from './password-hash';
import { openSessionToken, sealSessionToken } from './session-token';
import {
  callSupabaseAuth,
  endSupabaseSessions,
  getSupabaseUser,
  type SupabaseUser,
} from './supabase-auth';
import { validateRequestHostAndHeaders } from './url-canonical';
import { sanitizePlainText } from './validation';

export const CUSTOMER_COOKIE_NAME = 'dh_customer_session';
export const LEGACY_CUSTOMER_COOKIE_NAME = CUSTOMER_COOKIE_NAME;
export const HOST_CUSTOMER_COOKIE_NAME = '__Host-dh_customer_session';
export const CUSTOMER_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const CUSTOMERS_PATH = path.join(
  process.cwd(),
  'backend',
  'data',
  'customers.json'
);

/** An opened email link, until the visitor confirms whose account it is. */
export const CUSTOMER_LINK_COOKIE_NAME = 'dh_customer_link';
const LINK_TTL_SECONDS = 10 * 60;

/** How long after opening a reset link the password can be set without the old one. */
const RECOVERY_WINDOW_SECONDS = 15 * 60;

export interface CustomerSessionPayload {
  /** One login on one device; signing out ends exactly this one. */
  sid: string;
  sub: string;
  email: string;
  fullName: string;
  whatsappNumber?: string;
  provider: 'supabase' | 'local';
  supabaseAccessToken?: string;
  /** Local accounts: must match the stored version, which a password change raises. */
  ver?: number;
  /** Signed in by opening a link we emailed, which is what a password reset has to prove. */
  recovery?: true;
  iat: number;
  exp: number;
}

/** What a login result knows about the customer; `sid` and the times are added when signing. */
export type CustomerSessionClaims = Omit<CustomerSessionPayload, 'sid' | 'iat' | 'exp'>;

interface StoredLocalCustomer extends PasswordRecord {
  id: string;
  email: string;
  fullName: string;
  whatsappNumber?: string;
  createdAt: string;
  sessionVersion?: number;
  /** Sessions ended by signing out, kept until they would have expired anyway. */
  endedSessions?: { sid: string; exp: number }[];
}

let customerWriteQueue: Promise<unknown> = Promise.resolve();

function serializeCustomerWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = customerWriteQueue.then(fn, fn);
  customerWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function getCustomerCookieOptions(maxAge = CUSTOMER_TTL_SECONDS) {
  const env = getValidatedServerEnv();
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.isProduction,
    path: '/',
    maxAge,
  };
}

export async function signCustomerSession(
  payload: CustomerSessionClaims,
  ttlSeconds = CUSTOMER_TTL_SECONDS
): Promise<string> {
  const env = getValidatedServerEnv();
  const now = Math.floor(Date.now() / 1000);

  let effectiveTtl = ttlSeconds;
  if (payload.provider === 'supabase' && payload.supabaseAccessToken) {
    const jwtExp = extractJwtExpirationSeconds(payload.supabaseAccessToken);
    if (jwtExp !== null) {
      const remaining = jwtExp - now;
      if (remaining <= 0) {
        throw new Error('Upstream Supabase access token has expired.');
      }
      effectiveTtl = Math.min(effectiveTtl, remaining);
    }
  }

  const fullPayload: CustomerSessionPayload = {
    sid: randomUUID(),
    sub: payload.sub,
    email: payload.email,
    fullName: payload.fullName,
    ...(payload.whatsappNumber ? { whatsappNumber: payload.whatsappNumber } : {}),
    provider: payload.provider,
    ...(payload.supabaseAccessToken
      ? { supabaseAccessToken: payload.supabaseAccessToken }
      : {}),
    ...(payload.ver !== undefined ? { ver: payload.ver } : {}),
    ...(payload.recovery ? { recovery: true } : {}),
    iat: now,
    exp: now + effectiveTtl,
  };

  return sealSessionToken('customer', fullPayload, env.sessionSecret);
}

/**
 * The customer session in a cookie, or null. A Supabase login is confirmed with Supabase each time, so
 * it ends everywhere at once when the customer signs out, changes the password or is deleted.
 */
export async function verifyCustomerSession(
  token: string | undefined | null
): Promise<CustomerSessionPayload | null> {
  const session = await readCustomerSession(token);
  if (!session?.supabaseAccessToken) return session;
  const user = await getSupabaseUser(session.supabaseAccessToken);
  return user?.id === session.sub ? session : null;
}

/** Signature, expiry and local account; does not ask Supabase. */
async function readCustomerSession(
  token: string | undefined | null
): Promise<CustomerSessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  if (isTokenRevoked(token)) return null;

  const env = getValidatedServerEnv();
  try {
    const parsed = openSessionToken(
      'customer',
      token,
      env.sessionSecret
    ) as Partial<CustomerSessionPayload> | null;
    if (
      !parsed ||
      typeof parsed.sid !== 'string' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.fullName !== 'string' ||
      typeof parsed.exp !== 'number' ||
      (parsed.provider !== 'supabase' && parsed.provider !== 'local')
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (parsed.exp <= now) return null;

    if (parsed.provider === 'supabase') {
      if (!parsed.supabaseAccessToken) return null;
      const jwtExp = extractJwtExpirationSeconds(parsed.supabaseAccessToken);
      if (jwtExp !== null && jwtExp <= now) return null;
    } else {
      const account = (await readLocalCustomers()).find((c) => c.id === parsed.sub);
      if (
        !account ||
        parsed.ver !== (account.sessionVersion ?? 1) ||
        account.endedSessions?.some((ended) => ended.sid === parsed.sid)
      ) {
        return null;
      }
    }

    return {
      sid: parsed.sid,
      sub: parsed.sub,
      email: parsed.email,
      fullName: parsed.fullName,
      ...(typeof parsed.whatsappNumber === 'string' && parsed.whatsappNumber
        ? { whatsappNumber: parsed.whatsappNumber }
        : {}),
      provider: parsed.provider,
      ...(typeof parsed.supabaseAccessToken === 'string'
        ? { supabaseAccessToken: parsed.supabaseAccessToken }
        : {}),
      ...(typeof parsed.ver === 'number' ? { ver: parsed.ver } : {}),
      ...(parsed.recovery === true ? { recovery: true } : {}),
      iat: typeof parsed.iat === 'number' ? parsed.iat : now,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export async function getCustomerSession(): Promise<CustomerSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
  return verifyCustomerSession(token);
}

/** Ends this device's session on the server, so a copied cookie stops working too. */
export async function endCustomerSession(): Promise<void> {
  const token = (await cookies()).get(CUSTOMER_COOKIE_NAME)?.value;
  const session = await readCustomerSession(token);
  if (!session) return;

  const now = Math.floor(Date.now() / 1000);
  revokeToken(token, (session.exp - now) * 1000);

  if (session.provider === 'local') {
    await serializeCustomerWrite(async () => {
      const customers = await readLocalCustomers();
      const account = customers.find((c) => c.id === session.sub);
      if (!account) return;
      account.endedSessions = [
        ...(account.endedSessions ?? []).filter((ended) => ended.exp > now),
        { sid: session.sid, exp: session.exp },
      ];
      await writeLocalCustomers(customers);
    });
  } else if (session.supabaseAccessToken) {
    await endSupabaseSessions(session.supabaseAccessToken, 'local');
  }
}

/**
 * Whether this login came from a link in an email. Supabase names the method in the `amr` claim, and
 * labels links (reset links included) `otp`; a password login is `password`. Only pass tokens that
 * Supabase has just confirmed.
 */
const EMAIL_LINK_METHODS = new Set(['otp', 'recovery', 'magiclink', 'email/signup']);

export function startedFromEmailLink(accessToken: string): boolean {
  try {
    const claims = JSON.parse(
      Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString('utf8')
    ) as { amr?: { method?: string }[] };
    return (
      Array.isArray(claims.amr) &&
      claims.amr.some((entry) => EMAIL_LINK_METHODS.has(entry?.method ?? ''))
    );
  } catch {
    return false;
  }
}

async function readLocalCustomers(): Promise<StoredLocalCustomer[]> {
  try {
    const raw = await fs.readFile(CUSTOMERS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoredLocalCustomer[]) : [];
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function writeLocalCustomers(customers: StoredLocalCustomer[]): Promise<void> {
  const dir = path.dirname(CUSTOMERS_PATH);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const tempPath = `${CUSTOMERS_PATH}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tempPath, JSON.stringify(customers, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    await fs.rename(tempPath, CUSTOMERS_PATH);
  } catch (err) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw err;
  }
}

export type CustomerAuthResult =
  | {
      ok: true;
      session: CustomerSessionClaims;
      requiresEmailConfirmation?: false;
    }
  | {
      ok: true;
      requiresEmailConfirmation: true;
      message: string;
    }
  | { ok: false; error: string; status?: number };

/**
 * Derives a safe, open-redirect-proof auth callback URL for Supabase email links.
 * Uses validateRequestHostAndHeaders() in production/dev and restricts the path
 * to a strict local route (default: /auth/callback).
 */
export function resolveSafeAuthRedirectUrl(
  request: Request,
  targetPath = '/auth/callback'
): string {
  const safePath =
    targetPath.startsWith('/') &&
    !targetPath.startsWith('//') &&
    !targetPath.includes('\\')
      ? targetPath
      : '/auth/callback';

  const env = getValidatedServerEnv();
  const hostCheck = validateRequestHostAndHeaders(request);

  if (hostCheck.ok) {
    const origin = hostCheck.canonicalOrigin;
    // In production, prefer https:// for non-localhost origins
    const normalizedOrigin =
      env.isProduction &&
      !origin.startsWith('https://') &&
      !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(origin)
        ? origin.replace(/^http:\/\//i, 'https://')
        : origin;
    return `${normalizedOrigin}${safePath}`;
  }

  return `${getAppBaseUrl()}${safePath}`;
}

/** Supabase's own limits, which are per address (see `callSupabaseAuth`) or per email. */
const SUPABASE_BUSY = {
  ok: false as const,
  status: 429,
  error: 'Too many attempts. Please wait a few minutes.',
};

function supabaseDown(error: unknown) {
  logRedactedError('supabase-auth', error);
  return { ok: false as const, status: 502, error: 'Unable to reach authentication service.' };
}

/** Does not say why, so sign-up cannot be used to look up who has an account. */
const SIGNUP_REFUSED =
  'We could not create this account. If you already have one, sign in instead.';

export async function registerCustomerAccount(input: {
  fullName: string;
  email: string;
  password: string;
  whatsappNumber?: string;
  emailRedirectTo?: string;
  clientIp?: string;
}): Promise<CustomerAuthResult> {
  const env = getValidatedServerEnv();
  const cleanName = sanitizePlainText(input.fullName, 80);
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanWhatsapp = input.whatsappNumber?.trim() || '';

  if (env.supabase.enabled) {
    try {
      const redirect = input.emailRedirectTo
        ? `?redirect_to=${encodeURIComponent(input.emailRedirectTo)}`
        : '';
      const res = await callSupabaseAuth(`signup${redirect}`, {
        method: 'POST',
        clientIp: input.clientIp,
        body: {
          email: cleanEmail,
          password: input.password,
          data: {
            full_name: cleanName,
            ...(cleanWhatsapp ? { whatsapp_number: cleanWhatsapp } : {}),
          },
        },
      });
      if (res.status === 429) return SUPABASE_BUSY;
      if (res.status >= 500) throw new Error(`Supabase Auth answered ${res.status}.`);

      const data = (await res.json().catch(() => null)) as {
        access_token?: string;
        user?: { id?: string; email?: string; user_metadata?: Record<string, unknown> };
      } | null;

      if (!res.ok) {
        return { ok: false, status: 400, error: SIGNUP_REFUSED };
      }

      if (data?.access_token && data.user?.id) {
        return {
          ok: true,
          session: {
            sub: data.user.id,
            email: data.user.email || cleanEmail,
            fullName: cleanName,
            ...(cleanWhatsapp ? { whatsappNumber: cleanWhatsapp } : {}),
            provider: 'supabase',
            supabaseAccessToken: data.access_token,
          },
        };
      }

      return {
        ok: true,
        requiresEmailConfirmation: true,
        message:
          'Account created! Please check your email to confirm your address, then sign in.',
      };
    } catch (error) {
      return supabaseDown(error);
    }
  }

  return serializeCustomerWrite(async () => {
    const customers = await readLocalCustomers();
    if (customers.some((c) => c.email.toLowerCase() === cleanEmail)) {
      return { ok: false, status: 400, error: SIGNUP_REFUSED };
    }

    const password = await hashPassword(input.password, 'hex');
    const id = `cus_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const record: StoredLocalCustomer = {
      id,
      email: cleanEmail,
      fullName: cleanName,
      ...(cleanWhatsapp ? { whatsappNumber: cleanWhatsapp } : {}),
      ...password,
      createdAt: new Date().toISOString(),
    };
    await writeLocalCustomers([record, ...customers]);

    return {
      ok: true,
      session: {
        sub: id,
        email: cleanEmail,
        fullName: cleanName,
        ...(cleanWhatsapp ? { whatsappNumber: cleanWhatsapp } : {}),
        provider: 'local',
        ver: 1,
      },
    };
  });
}

function buildCustomerSessionFromSupabaseUser(
  accessToken: string,
  user: Partial<SupabaseUser>
): CustomerSessionClaims | null {
  if (!user.id || !user.email) return null;
  const fallbackName = user.email.split('@')[0] || 'Customer';
  const metaName =
    typeof user.user_metadata?.full_name === 'string' &&
    user.user_metadata.full_name.trim()
      ? sanitizePlainText(user.user_metadata.full_name, 80)
      : fallbackName;
  const metaWhatsapp =
    typeof user.user_metadata?.whatsapp_number === 'string' &&
    user.user_metadata.whatsapp_number.trim()
      ? user.user_metadata.whatsapp_number.trim()
      : undefined;

  return {
    sub: user.id,
    email: user.email,
    fullName: metaName,
    ...(metaWhatsapp ? { whatsappNumber: metaWhatsapp } : {}),
    provider: 'supabase',
    supabaseAccessToken: accessToken,
    ...(startedFromEmailLink(accessToken) ? { recovery: true } : {}),
  };
}

/**
 * Signs in with what an emailed link carries: an access token, or a token hash that is exchanged for
 * one. Either way Supabase has to confirm it.
 */
export async function verifyCustomerLink(
  link: { accessToken: string } | { tokenHash: string; type: string },
  clientIp?: string
): Promise<CustomerAuthResult> {
  const refused = {
    ok: false as const,
    status: 401,
    error: 'This link is invalid or has expired.',
  };
  if (!getValidatedServerEnv().supabase.enabled) {
    return { ok: false, status: 400, error: 'Email links are not in use.' };
  }

  let accessToken: string;
  if ('accessToken' in link) {
    accessToken = link.accessToken;
  } else {
    const type = link.type.toLowerCase();
    if (!['signup', 'recovery', 'email', 'magiclink'].includes(type)) return { ...refused, status: 400 };
    try {
      const res = await callSupabaseAuth('verify', {
        method: 'POST',
        body: { token_hash: link.tokenHash, type },
        clientIp,
      });
      if (res.status === 429) return SUPABASE_BUSY;
      if (res.status >= 500) throw new Error(`Supabase Auth answered ${res.status}.`);
      const data = (await res.json().catch(() => null)) as { access_token?: string } | null;
      if (!res.ok || !data?.access_token) return refused;
      accessToken = data.access_token;
    } catch (error) {
      return supabaseDown(error);
    }
  }

  const user = await getSupabaseUser(accessToken);
  const session = user && buildCustomerSessionFromSupabaseUser(accessToken, user);
  return session ? { ok: true, session } : refused;
}

/**
 * The value for the `CUSTOMER_LINK_COOKIE_NAME` cookie. Anybody can send a link to their own account,
 * so an opened link signs nobody in yet: the visitor first sees whose account it is and confirms.
 */
export function sealCustomerLink(accessToken: string): string {
  const exp = Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS;
  return sealSessionToken(
    'customer-link',
    { accessToken, exp },
    getValidatedServerEnv().sessionSecret
  );
}

/** The access token of the link this visitor has opened in the last minutes, or null. */
export async function readOpenedCustomerLink(): Promise<string | null> {
  const token = (await cookies()).get(CUSTOMER_LINK_COOKIE_NAME)?.value;
  const link =
    token && openSessionToken('customer-link', token, getValidatedServerEnv().sessionSecret);
  return link &&
    typeof link.accessToken === 'string' &&
    typeof link.exp === 'number' &&
    link.exp > Date.now() / 1000
    ? link.accessToken
    : null;
}

export function getCustomerLinkCookieOptions(maxAge = LINK_TTL_SECONDS) {
  return {
    ...getCustomerCookieOptions(maxAge),
    sameSite: 'strict' as const,
    path: '/api/auth/callback',
  };
}

type PasswordResult =
  | { ok: true; session: CustomerSessionClaims }
  | { ok: false; error: string; status: number };

/** Asks for the current password again before a sensitive change. */
export async function confirmCustomerPassword(
  session: CustomerSessionPayload,
  password: string,
  clientIp?: string
): Promise<PasswordResult> {
  const result = await authenticateCustomerCredentials({
    email: session.email,
    password,
    clientIp,
  });
  if (!result.ok) return { ok: false, status: result.status ?? 401, error: result.error };
  return !result.requiresEmailConfirmation && result.session.sub === session.sub
    ? { ok: true, session: result.session }
    : { ok: false, status: 401, error: 'Invalid email or password.' };
}

/** True shortly after opening a reset link, when the customer cannot know the current password. */
export function canSkipCurrentPassword(session: CustomerSessionPayload): boolean {
  return (
    session.recovery === true &&
    Math.floor(Date.now() / 1000) - session.iat < RECOVERY_WINDOW_SECONDS
  );
}

/**
 * Sets a new password and signs out every other device. Returns the claims for a fresh session on
 * this one. The caller must have checked the current password first.
 */
export async function updateCustomerPassword(
  session: CustomerSessionPayload,
  newPassword: string,
  clientIp?: string
): Promise<PasswordResult> {
  const env = getValidatedServerEnv();
  const claims: CustomerSessionClaims = {
    sub: session.sub,
    email: session.email,
    fullName: session.fullName,
    ...(session.whatsappNumber ? { whatsappNumber: session.whatsappNumber } : {}),
    provider: session.provider,
  };

  if (session.provider === 'supabase') {
    const accessToken = session.supabaseAccessToken;
    if (!env.supabase.enabled || !accessToken) {
      return { ok: false, status: 401, error: 'Session expired. Sign in again.' };
    }
    try {
      const res = await callSupabaseAuth('user', {
        method: 'PUT',
        accessToken,
        body: { password: newPassword },
        clientIp,
      });
      if (res.status === 429) return SUPABASE_BUSY;
      if (res.status >= 500) throw new Error(`Supabase Auth answered ${res.status}.`);
      if (!res.ok) {
        return { ok: false, status: 400, error: 'Could not update password. Try a different one.' };
      }
      await endSupabaseSessions(accessToken, 'others');
      return { ok: true, session: { ...claims, supabaseAccessToken: accessToken } };
    } catch (error) {
      return supabaseDown(error);
    }
  }

  return serializeCustomerWrite(async (): Promise<PasswordResult> => {
    const customers = await readLocalCustomers();
    const account = customers.find((c) => c.id === session.sub);
    if (!account) return { ok: false, status: 404, error: 'Account not found.' };

    Object.assign(account, await hashPassword(newPassword, 'hex'), {
      sessionVersion: (account.sessionVersion ?? 1) + 1,
      endedSessions: [],
    });
    await writeLocalCustomers(customers);
    return { ok: true, session: { ...claims, ver: account.sessionVersion } };
  });
}

/** Without Supabase there is no email sending. */
export function canSendPasswordReset(): boolean {
  return getValidatedServerEnv().supabase.enabled;
}

/**
 * Asks Supabase to email a reset link. Call it after the answer was sent: Supabase takes longer when the
 * account exists, and the visitor must not notice.
 */
export async function sendPasswordResetEmail(
  email: string,
  redirectTo: string,
  clientIp?: string
): Promise<void> {
  try {
    const res = await callSupabaseAuth(`recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: 'POST',
      body: { email },
      clientIp,
    });
    if (!res.ok) throw new Error(`Supabase Auth answered ${res.status}.`);
  } catch (error) {
    logRedactedError('password-reset', error);
  }
}

/** Removes the login itself. Personal details on orders are cleared separately. */
export async function deleteCustomerAccount(session: CustomerSessionPayload): Promise<boolean> {
  if (session.provider === 'supabase') {
    const { supabase } = getValidatedServerEnv();
    if (!supabase.enabled || !supabase.serviceRoleKey) return false;
    try {
      const res = await fetch(
        `${supabase.url}/auth/v1/admin/users/${encodeURIComponent(session.sub)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: supabase.serviceRoleKey,
            // New `sb_secret_` keys go in `apikey` only; legacy keys are JWTs and need both
            ...(supabase.serviceRoleKey.startsWith('eyJ')
              ? { Authorization: `Bearer ${supabase.serviceRoleKey}` }
              : {}),
          },
          cache: 'no-store',
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  return serializeCustomerWrite(async () => {
    const customers = await readLocalCustomers();
    const remaining = customers.filter((c) => c.id !== session.sub);
    if (remaining.length === customers.length) return false;
    await writeLocalCustomers(remaining);
    return true;
  });
}

const LOGIN_REFUSED = { ok: false as const, status: 401, error: 'Invalid email or password.' };

export async function authenticateCustomerCredentials(input: {
  email: string;
  password: string;
  /** The visitor's address, which Supabase needs for its own login limit. */
  clientIp?: string;
}): Promise<CustomerAuthResult> {
  const env = getValidatedServerEnv();
  const cleanEmail = input.email.trim().toLowerCase();

  if (env.supabase.enabled) {
    try {
      const res = await callSupabaseAuth('token?grant_type=password', {
        method: 'POST',
        body: { email: cleanEmail, password: input.password },
        clientIp: input.clientIp,
      });
      if (res.status === 429) return SUPABASE_BUSY;
      if (res.status >= 500) throw new Error(`Supabase Auth answered ${res.status}.`);
      const data = (await res.json().catch(() => null)) as {
        access_token?: string;
        user?: Partial<SupabaseUser>;
      } | null;
      const session =
        res.ok && data?.access_token && data.user
          ? buildCustomerSessionFromSupabaseUser(data.access_token, data.user)
          : null;
      return session ? { ok: true, session } : LOGIN_REFUSED;
    } catch (error) {
      return supabaseDown(error);
    }
  }

  const customers = await readLocalCustomers();
  const matched = customers.find((c) => c.email.toLowerCase() === cleanEmail);
  if (!matched) {
    // Same work as a real check, so the response time does not show whether the email has an account
    await hashPassword(input.password, 'hex');
    return LOGIN_REFUSED;
  }

  const { ok, upgrade } = await checkPassword(input.password, matched, 'hex');
  if (!ok) return LOGIN_REFUSED;
  if (upgrade) {
    await serializeCustomerWrite(async () => {
      const latest = await readLocalCustomers();
      const account = latest.find((c) => c.id === matched.id);
      // Not when the password was changed in the meantime
      if (account?.hash !== matched.hash) return;
      Object.assign(account, upgrade);
      await writeLocalCustomers(latest);
    }).catch((error) => logRedactedError('password-upgrade', error));
  }

  return {
    ok: true,
    session: {
      sub: matched.id,
      email: matched.email,
      fullName: matched.fullName,
      ...(matched.whatsappNumber
        ? { whatsappNumber: matched.whatsappNumber }
        : {}),
      provider: 'local',
      ver: matched.sessionVersion ?? 1,
    },
  };
}
