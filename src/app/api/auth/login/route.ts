import { NextResponse } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  authenticateCustomerCredentials,
  getCustomerCookieOptions,
  signCustomerSession,
} from '../../../../../backend/lib/customer-auth';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import {
  consumeRateLimit,
  extractClientIp,
} from '../../../../../backend/lib/rate-limit';
import { isPlainObject } from '../../../../../backend/lib/validation';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('customer-login', ip, 12, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait a few minutes.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 60) },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!isPlainObject(rawBody)) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const email =
    typeof rawBody.email === 'string' ? rawBody.email.trim().toLowerCase() : '';
  const password = typeof rawBody.password === 'string' ? rawBody.password : '';

  if (!email || !password) {
    return NextResponse.json(
      { error: 'Email and password are required.' },
      { status: 400 }
    );
  }

  const result = await authenticateCustomerCredentials({ email, password });
  if (!result.ok || result.requiresEmailConfirmation) {
    return NextResponse.json(
      { error: !result.ok ? result.error : 'Email confirmation required.' },
      { status: !result.ok ? (result.status ?? 401) : 401 }
    );
  }

  const token = await signCustomerSession(result.session);
  const response = NextResponse.json({
    ok: true,
    user: {
      id: result.session.sub,
      email: result.session.email,
      fullName: result.session.fullName,
      ...(result.session.whatsappNumber
        ? { whatsappNumber: result.session.whatsappNumber }
        : {}),
    },
  });
  response.cookies.set(CUSTOMER_COOKIE_NAME, token, getCustomerCookieOptions());
  return response;
}
