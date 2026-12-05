import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  DEFAULT_TTL_SECONDS,
  authenticateAdminCredentials,
  getSessionCookieOptions,
  getSessionTtlSeconds,
  signAdminSession,
} from '../../../../../../backend/lib/auth';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  extractClientIp,
  recordLoginFailure,
} from '../../../../../../backend/lib/rate-limit';
import {
  getConfiguredTotpSecret,
  isAdminTotpEnabled,
  verifyTotpCode,
} from '../../../../../../backend/lib/totp';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const ip = extractClientIp(request);
  const rateLimit = checkLoginRateLimit(ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: 'Too many failed login attempts. Please try again later.',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rateLimit.retryAfterSeconds ?? 900),
        },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  if (
    typeof rawBody !== 'object' ||
    rawBody === null ||
    Array.isArray(rawBody)
  ) {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 }
    );
  }

  const body = rawBody as Record<string, unknown>;
  if (body.email !== undefined && typeof body.email !== 'string') {
    return NextResponse.json(
      { error: 'Email must be a string.' },
      { status: 400 }
    );
  }

  if (typeof body.password !== 'string') {
    return NextResponse.json(
      { error: 'Password must be a string.' },
      { status: 400 }
    );
  }

  const email = body.email?.trim();
  if (email && email.length > 254) {
    return NextResponse.json(
      { error: 'Email is too long.' },
      { status: 400 }
    );
  }

  const password = body.password;
  if (!password) {
    return NextResponse.json(
      { error: 'Password is required.' },
      { status: 400 }
    );
  }

  if (password.length > 256) {
    return NextResponse.json(
      { error: 'Password is too long.' },
      { status: 400 }
    );
  }

  let result: Awaited<ReturnType<typeof authenticateAdminCredentials>>;
  try {
    result = await authenticateAdminCredentials({
      email,
      password,
    });
  } catch {
    return NextResponse.json(
      { error: 'Authentication service error.' },
      { status: 500 }
    );
  }

  if (!result.ok) {
    recordLoginFailure(ip);
    return NextResponse.json({ error: result.error }, { status: 401 });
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
    return NextResponse.json(
      { error: 'Server 2FA configuration error.' },
      { status: 500 }
    );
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

  const sessionTtl = getSessionTtlSeconds(
    result.session,
    DEFAULT_TTL_SECONDS
  );
  if (sessionTtl <= 0) {
    return NextResponse.json(
      { error: 'Upstream authentication token expired.' },
      { status: 401 }
    );
  }

  let token: string;
  try {
    token = await signAdminSession(result.session, sessionTtl);
  } catch {
    return NextResponse.json(
      { error: 'Server authentication configuration error.' },
      { status: 500 }
    );
  }

  clearLoginFailures(ip);

  const response = NextResponse.json({
    ok: true,
    user: result.session.sub,
    provider: result.session.provider,
  });

  response.cookies.set(
    ADMIN_COOKIE_NAME,
    token,
    getSessionCookieOptions(sessionTtl)
  );

  return response;
}
