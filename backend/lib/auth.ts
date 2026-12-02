import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const ADMIN_COOKIE_NAME = 'dh_admin_session';

const DEV_FALLBACK_SECRET = 'digital-home-local-dev-secret-2026';
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7;

const WEAK_PASSWORDS = new Set([
  'admin123',
  'password',
  'password123',
  'admin',
  '123456',
  '12345678',
  '123456789',
  'qwerty',
  'letmein',
  'change-me-for-local-dev',
  'digitalhome',
]);

const WEAK_SECRET_LITERALS = new Set([
  DEV_FALLBACK_SECRET,
  'replace-with-random-64-char-secret',
  'change-me',
  'change-me-for-local-dev',
  'secret',
]);

export interface AdminSessionPayload {
  sub: string;
  provider: 'supabase' | 'local';
  supabaseAccessToken?: string;
  exp: number;
}

function getSigningSecret(): string {
  const configured = (
    process.env.SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    ''
  ).trim();

  if (process.env.NODE_ENV === 'production') {
    if (
      !configured ||
      configured.length < 32 ||
      WEAK_SECRET_LITERALS.has(configured.toLowerCase())
    ) {
      throw new Error(
        'SESSION_SECRET (or ADMIN_SESSION_SECRET) must be configured in production with at least 32 characters and must not use a default fallback.'
      );
    }
    return configured;
  }

  return configured || DEV_FALLBACK_SECRET;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a, 'utf8').digest();
  const hashB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(hashA, hashB);
}

export function isLocalFallbackAllowed(): boolean {
  return (
    process.env.NODE_ENV !== 'production' ||
    process.env.ALLOW_LOCAL_ADMIN_FALLBACK === 'true'
  );
}

export function isWeakAdminPassword(password: string): boolean {
  return (
    password.length < 12 || WEAK_PASSWORDS.has(password.trim().toLowerCase())
  );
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

export async function signAdminSession(
  payload: Omit<AdminSessionPayload, 'exp'>,
  ttlSeconds = DEFAULT_TTL_SECONDS
): Promise<string> {
  const secret = getSigningSecret();
  const normalizedTtl =
    Number.isFinite(ttlSeconds) && ttlSeconds > 0
      ? Math.floor(ttlSeconds)
      : DEFAULT_TTL_SECONDS;

  const fullPayload: AdminSessionPayload = {
    sub: payload.sub,
    provider: payload.provider,
    ...(payload.supabaseAccessToken
      ? { supabaseAccessToken: payload.supabaseAccessToken }
      : {}),
    exp: Math.floor(Date.now() / 1000) + normalizedTtl,
  };

  const encodedPayload = Buffer.from(
    JSON.stringify(fullPayload),
    'utf8'
  ).toString('base64url');
  const sig = createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${sig}`;
}

export async function verifyAdminSession(
  token: string | undefined | null
): Promise<AdminSessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const secret = getSigningSecret();

  try {
    const expectedSig = createHmac('sha256', secret)
      .update(encodedPayload)
      .digest('base64url');

    if (!constantTimeEqual(encodedSig, expectedSig)) {
      return null;
    }

    const json = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }

    const candidate = parsed as Record<string, unknown>;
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

    return {
      sub: candidate.sub,
      provider: candidate.provider,
      ...(typeof candidate.supabaseAccessToken === 'string'
        ? { supabaseAccessToken: candidate.supabaseAccessToken }
        : {}),
      exp: candidate.exp,
    };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (
    !url ||
    !anonKey ||
    url.toLowerCase() === 'none' ||
    anonKey.toLowerCase() === 'none'
  ) {
    return false;
  }
  return /^https?:\/\//i.test(url);
}

function getAllowlistedAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '';
  return raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export async function authenticateAdminCredentials(params: {
  email?: string;
  password: string;
}): Promise<
  | { ok: true; session: Omit<AdminSessionPayload, 'exp'> }
  | { ok: false; error: string }
> {
  const { email, password } = params;
  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  const supabaseReady = isSupabaseConfigured();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // 1. Try Supabase Auth when configured and an email is provided (no silent fallback)
  if (supabaseReady && supabaseUrl && supabaseAnonKey && trimmedEmail) {
    try {
      const res = await fetch(
        `${supabaseUrl.replace(/\/$/, '')}/auth/v1/token?grant_type=password`,
        {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: trimmedEmail,
            password,
          }),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as {
          access_token?: string;
          user?: {
            email?: string;
            app_metadata?: { role?: string };
          };
        };

        if (data.access_token) {
          const allowlistedEmails = getAllowlistedAdminEmails();
          const userEmail = (data.user?.email || trimmedEmail).toLowerCase();
          const isAdmin =
            data.user?.app_metadata?.role === 'admin' ||
            (allowlistedEmails.length > 0 &&
              allowlistedEmails.includes(userEmail));

          if (!isAdmin) {
            return {
              ok: false,
              error: 'Account does not have admin privileges.',
            };
          }

          return {
            ok: true,
            session: {
              sub: data.user?.email || trimmedEmail,
              provider: 'supabase',
              supabaseAccessToken: data.access_token,
            },
          };
        }
      }

      return {
        ok: false,
        error: 'Invalid Supabase admin email or password.',
      };
    } catch {
      return {
        ok: false,
        error: 'Invalid Supabase admin email or password.',
      };
    }
  }

  // 2. Local fallback via ADMIN_PASSWORD (gated in production)
  if (!isLocalFallbackAllowed()) {
    return {
      ok: false,
      error: supabaseReady
        ? 'Invalid Supabase admin email or password.'
        : 'Local admin fallback is disabled in production.',
    };
  }

  const localAdminPassword = process.env.ADMIN_PASSWORD;
  if (!localAdminPassword) {
    return {
      ok: false,
      error: supabaseReady
        ? 'Invalid Supabase admin email or password.'
        : 'ADMIN_PASSWORD is not configured in .env.local and Supabase Auth is not connected.',
    };
  }

  if (
    process.env.NODE_ENV === 'production' &&
    isWeakAdminPassword(localAdminPassword)
  ) {
    return {
      ok: false,
      error: 'Configured ADMIN_PASSWORD is too weak for production use.',
    };
  }

  if (constantTimeEqual(password, localAdminPassword)) {
    return {
      ok: true,
      session: {
        sub: trimmedEmail || 'admin@digitalhome.local',
        provider: 'local',
      },
    };
  }

  return { ok: false, error: 'Invalid admin password.' };
}
