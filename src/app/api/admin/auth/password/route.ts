import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  getSessionCookieOptions,
  updateLocalAdminPassword,
} from '../../../../../../backend/lib/auth';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';
import {
  consumeRateLimit,
  extractClientIp,
} from '../../../../../../backend/lib/rate-limit';
import { isPlainObject } from '../../../../../../backend/lib/validation';
import { requireAdminSession } from '@/lib/cms';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const ip = extractClientIp(request);
  const rate = consumeRateLimit(
    'admin-password-change',
    ip,
    5,
    15 * 60 * 1000
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: 'Too many password update attempts. Please try again later.',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 900) },
      }
    );
  }

  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }

  if (session.provider !== 'local') {
    return NextResponse.json(
      {
        error:
          'Password is managed in Supabase Auth for Supabase-authenticated sessions.',
      },
      { status: 400 }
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

  if (!isPlainObject(rawBody)) {
    return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
  }

  const currentPassword =
    typeof rawBody.currentPassword === 'string' ? rawBody.currentPassword : '';
  const newPassword =
    typeof rawBody.newPassword === 'string' ? rawBody.newPassword : '';

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: 'Both currentPassword and newPassword are required.' },
      { status: 400 }
    );
  }

  if (newPassword.length > 256 || currentPassword.length > 256) {
    return NextResponse.json(
      { error: 'Password exceeds maximum allowed length.' },
      { status: 400 }
    );
  }

  try {
    const result = await updateLocalAdminPassword({
      currentPassword,
      newPassword,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    // Force immediate invalidation of all existing sessions & clear current cookie
    const response = NextResponse.json({
      ok: true,
      sessionInvalidated: true,
    });
    response.cookies.set(ADMIN_COOKIE_NAME, '', getSessionCookieOptions(0));
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Failed to update admin password.' },
      { status: 500 }
    );
  }
}
