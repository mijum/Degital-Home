import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  DEFAULT_TTL_SECONDS,
  HOST_ADMIN_COOKIE_NAME,
  authenticateAdminCredentials,
  getHostSessionCookieOptions,
  getSessionCookieOptions,
  getSessionTtlSeconds,
  revokeAdminSessionToken,
  signAdminSession,
  updateLocalAdminPassword,
} from '@backend/lib/auth';
import { verifySameOrigin } from '@backend/lib/csrf';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  consumeRateLimit,
  extractClientIp,
  recordLoginFailure,
} from '@backend/lib/rate-limit';
import {
  getConfiguredTotpSecret,
  isAdminTotpEnabled,
  verifyTotpCode,
} from '@backend/lib/totp';
import { isPlainObject } from '@backend/lib/validation';
import { jsonError, readJsonBody } from '@backend/handlers/http';
import { requireAdminSession } from '@backend/lib/admin-session';
import { recordAdminActivity } from '@backend/services/activity-log';

/**
 * POST /api/admin/auth/login: per-IP lockout, credential check (Supabase Auth or the local
 * fallback), optional TOTP step-up, then the signed admin session cookie.
 */
export async function adminLogin(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = extractClientIp(request);
  const rateLimit = checkLoginRateLimit(ip);
  if (!rateLimit.allowed) {
    return jsonError('Too many failed login attempts. Please try again later.', 429, {
      headers: { 'Retry-After': String(rateLimit.retryAfterSeconds ?? 900) },
    });
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (typeof rawBody !== 'object' || rawBody === null || Array.isArray(rawBody)) {
    return jsonError('Invalid request body.', 400);
  }

  const body = rawBody as Record<string, unknown>;
  if (body.email !== undefined && typeof body.email !== 'string') {
    return jsonError('Email must be a string.', 400);
  }

  if (typeof body.password !== 'string') {
    return jsonError('Password must be a string.', 400);
  }

  const email = (body.email as string | undefined)?.trim();
  if (email && email.length > 254) {
    return jsonError('Email is too long.', 400);
  }

  const password = body.password;
  if (!password) {
    return jsonError('Password is required.', 400);
  }

  if (password.length > 256) {
    return jsonError('Password is too long.', 400);
  }

  let result: Awaited<ReturnType<typeof authenticateAdminCredentials>>;
  try {
    result = await authenticateAdminCredentials({ email, password });
  } catch {
    return jsonError('Authentication service error.', 500);
  }

  if (!result.ok) {
    recordLoginFailure(ip);
    return jsonError(result.error, 401);
  }

  // Optional step-up TOTP 2FA verification when ADMIN_TOTP_SECRET is configured
  let totpEnabled = false;
  let totpSecret = '';
  try {
    totpEnabled = isAdminTotpEnabled();
    if (totpEnabled) {
      totpSecret = getConfiguredTotpSecret();
    }
  } catch {
    return jsonError('Server 2FA configuration error.', 500);
  }

  if (totpEnabled) {
    const rawTotp = body.totpCode ?? body.otp;
    if (!verifyTotpCode(totpSecret, rawTotp)) {
      recordLoginFailure(ip);
      return NextResponse.json(
        {
          error:
            typeof rawTotp === 'string' && rawTotp.trim().length > 0
              ? 'Invalid 2FA authenticator code.'
              : '2FA authenticator code is required.',
          totpRequired: true,
        },
        { status: 401 }
      );
    }
  }

  const sessionTtl = getSessionTtlSeconds(result.session, DEFAULT_TTL_SECONDS);
  if (sessionTtl <= 0) {
    return jsonError('Upstream authentication token expired.', 401);
  }

  let token: string;
  try {
    token = await signAdminSession(result.session, sessionTtl);
  } catch {
    return jsonError('Server authentication configuration error.', 500);
  }

  clearLoginFailures(ip);

  const response = NextResponse.json({
    ok: true,
    user: result.session.sub,
    provider: result.session.provider,
  });

  response.cookies.set(ADMIN_COOKIE_NAME, token, getSessionCookieOptions(sessionTtl));

  return response;
}

/** POST /api/admin/auth/logout: revokes both admin cookies' tokens and clears them. */
export async function adminLogout(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const cookieStore = await cookies();
  const activeHostToken = cookieStore.get(HOST_ADMIN_COOKIE_NAME)?.value;
  const activeLegacyToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  revokeAdminSessionToken(activeHostToken);
  revokeAdminSessionToken(activeLegacyToken);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, '', getSessionCookieOptions(0));
  response.cookies.set(HOST_ADMIN_COOKIE_NAME, '', getHostSessionCookieOptions(0));
  return response;
}

/** POST /api/admin/auth/password: local-provider admins only; signs every session out. */
export async function changeAdminPassword(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('admin-password-change', ip, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return jsonError('Too many password update attempts. Please try again later.', 429, {
      headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 900) },
    });
  }

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  if (session.provider !== 'local') {
    return jsonError(
      'Password is managed in Supabase Auth for Supabase-authenticated sessions.',
      400
    );
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) return jsonError('Invalid payload.', 400);

  const currentPassword =
    typeof rawBody.currentPassword === 'string' ? rawBody.currentPassword : '';
  const newPassword = typeof rawBody.newPassword === 'string' ? rawBody.newPassword : '';

  if (!currentPassword || !newPassword) {
    return jsonError('Both currentPassword and newPassword are required.', 400);
  }

  if (newPassword.length > 256 || currentPassword.length > 256) {
    return jsonError('Password exceeds maximum allowed length.', 400);
  }

  try {
    const result = await updateLocalAdminPassword({ currentPassword, newPassword });
    if (!result.ok) return jsonError(result.error, 400);

    await recordAdminActivity(request, session, {
      action: 'UPDATE',
      table: 'admin_account',
      recordId: session.sub,
      after: { operation: 'password_changed' },
    });

    // Force immediate invalidation of all existing sessions & clear current cookie
    const response = NextResponse.json({ ok: true, sessionInvalidated: true });
    response.cookies.set(ADMIN_COOKIE_NAME, '', getSessionCookieOptions(0));
    return response;
  } catch {
    return jsonError('Failed to update admin password.', 500);
  }
}
