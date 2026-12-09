import {
  createHmac,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { extractJwtExpirationSeconds } from './auth';
import { getAppBaseUrl, getValidatedServerEnv } from './env';
import { validateRequestHostAndHeaders } from './url-canonical';
import { sanitizePlainText } from './validation';

const scryptAsync = promisify(scryptCallback);
const SCRYPT_KEYLEN = 64;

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

export interface CustomerSessionPayload {
  sub: string;
  email: string;
  fullName: string;
  whatsappNumber?: string;
  provider: 'supabase' | 'local';
  supabaseAccessToken?: string;
  iat: number;
  exp: number;
}

interface StoredLocalCustomer {
  id: string;
  email: string;
  fullName: string;
  whatsappNumber?: string;
  salt: string;
  hash: string;
  createdAt: string;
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

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function fromBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function constantTimeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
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
  payload: Omit<CustomerSessionPayload, 'iat' | 'exp'>,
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
    sub: payload.sub,
    email: payload.email,
    fullName: payload.fullName,
    ...(payload.whatsappNumber ? { whatsappNumber: payload.whatsappNumber } : {}),
    provider: payload.provider,
    ...(payload.supabaseAccessToken
      ? { supabaseAccessToken: payload.supabaseAccessToken }
      : {}),
    iat: now,
    exp: now + effectiveTtl,
  };

  const encoded = toBase64Url(JSON.stringify(fullPayload));
  const signature = createHmac('sha256', env.sessionSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export async function verifyCustomerSession(
  token: string | undefined | null
): Promise<CustomerSessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const env = getValidatedServerEnv();
  const expectedSig = createHmac('sha256', env.sessionSecret)
    .update(encoded)
    .digest('base64url');
  if (!constantTimeEqual(signature, expectedSig)) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as Partial<CustomerSessionPayload>;
    if (
      !parsed ||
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
    }

    return {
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

async function hashPassword(password: string, saltHex?: string) {
  const salt = saltHex || randomBytes(16).toString('hex');
  const derived = (await scryptAsync(
    password,
    Buffer.from(salt, 'hex'),
    SCRYPT_KEYLEN
  )) as Buffer;
  return { salt, hash: derived.toString('hex') };
}

export type CustomerAuthResult =
  | {
      ok: true;
      session: Omit<CustomerSessionPayload, 'iat' | 'exp'>;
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

export async function registerCustomerAccount(input: {
  fullName: string;
  email: string;
  password: string;
  whatsappNumber?: string;
  emailRedirectTo?: string;
}): Promise<CustomerAuthResult> {
  const env = getValidatedServerEnv();
  const cleanName = sanitizePlainText(input.fullName, 80);
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanWhatsapp = input.whatsappNumber?.trim() || '';

  if (env.supabase.enabled && env.supabase.url && env.supabase.anonKey) {
    try {
      const signupUrl = new URL(`${env.supabase.url}/auth/v1/signup`);
      if (input.emailRedirectTo) {
        signupUrl.searchParams.set('redirect_to', input.emailRedirectTo);
      }

      const res = await fetch(signupUrl.toString(), {
        method: 'POST',
        headers: {
          apikey: env.supabase.anonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: cleanEmail,
          password: input.password,
          data: {
            full_name: cleanName,
            ...(cleanWhatsapp ? { whatsapp_number: cleanWhatsapp } : {}),
          },
        }),
        cache: 'no-store',
      });

      const data = (await res.json().catch(() => null)) as {
        access_token?: string;
        user?: { id?: string; email?: string; user_metadata?: Record<string, unknown> };
        msg?: string;
        error_description?: string;
        error?: string;
      } | null;

      if (!res.ok) {
        return {
          ok: false,
          status: res.status === 422 ? 409 : 400,
          error:
            data?.msg ||
            data?.error_description ||
            'Could not create account with this email.',
        };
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
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Unable to reach authentication service.',
      };
    }
  }

  return serializeCustomerWrite(async () => {
    const customers = await readLocalCustomers();
    if (customers.some((c) => c.email.toLowerCase() === cleanEmail)) {
      return {
        ok: false,
        status: 409,
        error: 'An account with this email already exists. Please sign in.',
      };
    }

    const { salt, hash } = await hashPassword(input.password);
    const id = `cus_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const record: StoredLocalCustomer = {
      id,
      email: cleanEmail,
      fullName: cleanName,
      ...(cleanWhatsapp ? { whatsappNumber: cleanWhatsapp } : {}),
      salt,
      hash,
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
      },
    };
  });
}

function buildCustomerSessionFromSupabaseUser(
  accessToken: string,
  user: {
    id?: string;
    email?: string;
    user_metadata?: { full_name?: unknown; whatsapp_number?: unknown };
  }
): Omit<CustomerSessionPayload, 'iat' | 'exp'> | null {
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
  };
}

/**
 * Verifies a Supabase access_token (from email confirmation / recovery redirect)
 * directly against /auth/v1/user — never trusting unverified client metadata.
 */
export async function verifySupabaseCustomerAccessToken(
  accessToken: string
): Promise<CustomerAuthResult> {
  const env = getValidatedServerEnv();
  if (!env.supabase.enabled || !env.supabase.url || !env.supabase.anonKey) {
    return {
      ok: false,
      status: 400,
      error: 'Supabase Auth is not enabled.',
    };
  }

  try {
    const res = await fetch(`${env.supabase.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: env.supabase.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    });

    const user = (await res.json().catch(() => null)) as {
      id?: string;
      email?: string;
      user_metadata?: { full_name?: unknown; whatsapp_number?: unknown };
      msg?: string;
      error_description?: string;
    } | null;

    if (!res.ok || !user?.id || !user.email) {
      return {
        ok: false,
        status: 401,
        error:
          user?.error_description ||
          user?.msg ||
          'Confirmation link is invalid or has expired.',
      };
    }

    const session = buildCustomerSessionFromSupabaseUser(accessToken, user);
    if (!session) {
      return { ok: false, status: 401, error: 'Invalid user profile.' };
    }
    return { ok: true, session };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Unable to reach authentication service.',
    };
  }
}

/**
 * Verifies a Supabase token_hash + type (e.g. signup / recovery / email)
 * via /auth/v1/verify and returns a signed customer session.
 */
export async function verifySupabaseCustomerOtpTokenHash(
  tokenHash: string,
  type: string
): Promise<CustomerAuthResult> {
  const env = getValidatedServerEnv();
  if (!env.supabase.enabled || !env.supabase.url || !env.supabase.anonKey) {
    return {
      ok: false,
      status: 400,
      error: 'Supabase Auth is not enabled.',
    };
  }

  const allowedTypes = new Set(['signup', 'recovery', 'email', 'magiclink']);
  const cleanType = type.trim().toLowerCase();
  if (!allowedTypes.has(cleanType)) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported verification token type.',
    };
  }

  try {
    const res = await fetch(`${env.supabase.url}/auth/v1/verify`, {
      method: 'POST',
      headers: {
        apikey: env.supabase.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        token_hash: tokenHash,
        type: cleanType,
      }),
      cache: 'no-store',
    });

    const data = (await res.json().catch(() => null)) as {
      access_token?: string;
      user?: {
        id?: string;
        email?: string;
        user_metadata?: { full_name?: unknown; whatsapp_number?: unknown };
      };
      msg?: string;
      error_description?: string;
    } | null;

    if (!res.ok || !data?.access_token || !data.user) {
      return {
        ok: false,
        status: 401,
        error:
          data?.error_description ||
          data?.msg ||
          'Verification link is invalid or has expired.',
      };
    }

    const session = buildCustomerSessionFromSupabaseUser(
      data.access_token,
      data.user
    );
    if (!session) {
      return { ok: false, status: 401, error: 'Invalid user profile.' };
    }
    return { ok: true, session };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Unable to reach authentication service.',
    };
  }
}

export async function updateCustomerPassword(
  session: CustomerSessionPayload,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string; status?: number }> {
  const env = getValidatedServerEnv();
  if (session.provider === 'supabase') {
    if (
      !env.supabase.enabled ||
      !env.supabase.url ||
      !env.supabase.anonKey ||
      !session.supabaseAccessToken
    ) {
      return { ok: false, status: 401, error: 'Session expired. Sign in again.' };
    }
    try {
      const res = await fetch(`${env.supabase.url}/auth/v1/user`, {
        method: 'PUT',
        headers: {
          apikey: env.supabase.anonKey,
          Authorization: `Bearer ${session.supabaseAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: newPassword }),
        cache: 'no-store',
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          msg?: string;
          error_description?: string;
        } | null;
        return {
          ok: false,
          status: res.status,
          error:
            data?.error_description ||
            data?.msg ||
            'Could not update password.',
        };
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Unable to reach authentication service.',
      };
    }
  }

  return serializeCustomerWrite(async () => {
    const customers = await readLocalCustomers();
    const idx = customers.findIndex((c) => c.id === session.sub);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'Account not found.' };
    }
    const { salt, hash } = await hashPassword(newPassword);
    customers[idx] = { ...customers[idx], salt, hash };
    await writeLocalCustomers(customers);
    return { ok: true };
  });
}

export async function authenticateCustomerCredentials(input: {
  email: string;
  password: string;
}): Promise<CustomerAuthResult> {
  const env = getValidatedServerEnv();
  const cleanEmail = input.email.trim().toLowerCase();

  if (env.supabase.enabled && env.supabase.url && env.supabase.anonKey) {
    try {
      const res = await fetch(
        `${env.supabase.url}/auth/v1/token?grant_type=password`,
        {
          method: 'POST',
          headers: {
            apikey: env.supabase.anonKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: cleanEmail,
            password: input.password,
          }),
          cache: 'no-store',
        }
      );

      const data = (await res.json().catch(() => null)) as {
        access_token?: string;
        user?: {
          id?: string;
          email?: string;
          user_metadata?: { full_name?: unknown; whatsapp_number?: unknown };
        };
        error_description?: string;
        msg?: string;
      } | null;

      if (!res.ok || !data?.access_token || !data.user?.id) {
        return {
          ok: false,
          status: 401,
          error:
            data?.error_description ||
            data?.msg ||
            'Invalid email or password.',
        };
      }

      const metaName =
        typeof data.user.user_metadata?.full_name === 'string'
          ? sanitizePlainText(data.user.user_metadata.full_name, 80)
          : cleanEmail.split('@')[0] || 'Customer';
      const metaWhatsapp =
        typeof data.user.user_metadata?.whatsapp_number === 'string'
          ? data.user.user_metadata.whatsapp_number.trim()
          : undefined;

      return {
        ok: true,
        session: {
          sub: data.user.id,
          email: data.user.email || cleanEmail,
          fullName: metaName,
          ...(metaWhatsapp ? { whatsappNumber: metaWhatsapp } : {}),
          provider: 'supabase',
          supabaseAccessToken: data.access_token,
        },
      };
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Unable to reach authentication service.',
      };
    }
  }

  const customers = await readLocalCustomers();
  const matched = customers.find((c) => c.email.toLowerCase() === cleanEmail);
  if (!matched) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  const { hash } = await hashPassword(input.password, matched.salt);
  if (!constantTimeEqual(hash, matched.hash)) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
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
    },
  };
}
