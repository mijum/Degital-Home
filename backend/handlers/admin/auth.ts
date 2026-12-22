import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  DEFAULT_TTL_SECONDS,
  LOCAL_ADMIN_ID,
  HOST_ADMIN_COOKIE_NAME,
  authenticateAdminCredentials,
  getHostSessionCookieOptions,
  getSessionCookieOptions,
  getSessionTtlSeconds,
  endAdminSession,
  signAdminSession,
  updateLocalAdminPassword,
} from '@backend/lib/auth';
import { getValidatedServerEnv } from '@backend/lib/env';
import { verifySameOrigin } from '@backend/lib/csrf';
import { consumeRateLimit, extractClientIp } from '@backend/lib/rate-limit';
import {
  getConfiguredTotpSecret,
  isAdminTotpEnabled,
  verifyTotpCodeWithReplayGuard,
} from '@backend/lib/totp';
import { isPlainObject } from '@backend/lib/validation';
import { answerNotBefore, jsonError, readJsonBody } from '@backend/handlers/http';
import { requireAdminSession } from '@backend/lib/admin-session';
import { recordAuthEvent } from '@backend/services/auth-log';
import { guardLogin } from '@backend/services/login-guard';

/**
 * POST /api/admin/auth/login: credential check (Supabase Auth or the local fallback), optional TOTP
 * step-up, then the signed admin session cookie. After 3 failures, tries are slowed down and need the
 * bot check (see `beginLogin`); refusals carry `retryAfterSeconds` and `botCheckRequired`.
 */
export async function adminLogin(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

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

  // Local login has a single admin; with Supabase each email is its own account
  const usesSupabase = getValidatedServerEnv().supabase.enabled;
  const account = usesSupabase ? (email ?? '') : LOCAL_ADMIN_ID;
  const guard = await guardLogin(request, 'admin', account, body.turnstile_token, email);
  if (guard.refused) return guard.refused;

  const startedAt = Date.now();
  let result: Awaited<ReturnType<typeof authenticateAdminCredentials>>;
  try {
    result = await authenticateAdminCredentials({
      email,
      password,
      clientIp: extractClientIp(request),
    });
  } catch {
    return jsonError('Authentication service error.', 500);
  }

  if (!result.ok) {
    await recordAuthEvent(request, {
      role: 'admin',
      action: 'LOGIN_FAILED',
      account: email,
      reason: 'credentials',
    });
    if (usesSupabase) await answerNotBefore(startedAt, 600);
    return NextResponse.json(
      { error: result.error, ...guard.nextTry },
      { status: result.status ?? 401 }
    );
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
    const code = verifyTotpCodeWithReplayGuard(result.session.sub, totpSecret, rawTotp);
    // Each code works once. Counted in the shared store too, which outlives a restart: a code is valid
    // for 90 seconds at most, so it is forgotten after two minutes.
    const accepted =
      code.valid &&
      (await consumeRateLimit('admin-2fa-code', `${result.session.sub}:${code.matchedStep}`, 1, 120_000))
        .allowed;
    if (!accepted) {
      await recordAuthEvent(request, {
        role: 'admin',
        action: 'LOGIN_FAILED',
        account: email,
        reason: '2fa_code',
      });
      return NextResponse.json(
        {
          error:
            typeof rawTotp === 'string' && rawTotp.trim().length > 0
              ? 'Invalid 2FA authenticator code.'
              : '2FA authenticator code is required.',
          totpRequired: true,
          ...guard.nextTry,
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

  await guard.clear();
  await recordAuthEvent(request, {
    role: 'admin',
    action: 'LOGIN',
    account: email,
    actorId: result.session.sub,
  });

  const response = NextResponse.json({
    ok: true,
    user: result.session.sub,
    provider: result.session.provider,
  });

  response.cookies.set(ADMIN_COOKIE_NAME, token, getSessionCookieOptions(sessionTtl));

  return response;
}

/** POST /api/admin/auth/logout: ends the sessions of both admin cookies and clears them. */
export async function adminLogout(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const cookieStore = await cookies();
  await endAdminSession(cookieStore.get(HOST_ADMIN_COOKIE_NAME)?.value);
  await endAdminSession(cookieStore.get(ADMIN_COOKIE_NAME)?.value);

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
  const rate = await consumeRateLimit('admin-password-change', ip, 5, 15 * 60 * 1000);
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

    await recordAuthEvent(request, {
      role: 'admin',
      action: 'PASSWORD_CHANGED',
      actorId: session.sub,
    });

    // Force immediate invalidation of all existing sessions & clear current cookie
    const response = NextResponse.json({ ok: true, sessionInvalidated: true });
    response.cookies.set(ADMIN_COOKIE_NAME, '', getSessionCookieOptions(0));
    return response;
  } catch {
    return jsonError('Failed to update admin password.', 500);
  }
}
