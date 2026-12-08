import { NextResponse } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  getCustomerCookieOptions,
  registerCustomerAccount,
  resolveSafeAuthRedirectUrl,
  signCustomerSession,
} from '../../../../../backend/lib/customer-auth';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import {
  consumeRateLimit,
  extractClientIp,
} from '../../../../../backend/lib/rate-limit';
import { isPlainObject, sanitizePlainText } from '../../../../../backend/lib/validation';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,22}$/;

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('customer-signup', ip, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many signup attempts. Please try again later.' },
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

  const fullName =
    typeof rawBody.full_name === 'string'
      ? sanitizePlainText(rawBody.full_name, 80)
      : '';
  if (fullName.length < 2) {
    return NextResponse.json(
      { error: 'Full name is required (2–80 characters).' },
      { status: 400 }
    );
  }

  const email =
    typeof rawBody.email === 'string' ? rawBody.email.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return NextResponse.json(
      { error: 'Please enter a valid email address.' },
      { status: 400 }
    );
  }

  const password = typeof rawBody.password === 'string' ? rawBody.password : '';
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: 'Password must be between 8 and 128 characters.' },
      { status: 400 }
    );
  }

  const whatsappNumber =
    typeof rawBody.whatsapp_number === 'string'
      ? rawBody.whatsapp_number.trim()
      : '';
  if (whatsappNumber && !PHONE_REGEX.test(whatsappNumber)) {
    return NextResponse.json(
      { error: 'Please enter a valid WhatsApp number.' },
      { status: 400 }
    );
  }

  const emailRedirectTo = resolveSafeAuthRedirectUrl(request, '/auth/callback');

  const result = await registerCustomerAccount({
    fullName,
    email,
    password,
    whatsappNumber: whatsappNumber || undefined,
    emailRedirectTo,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status ?? 400 }
    );
  }

  if (result.requiresEmailConfirmation) {
    return NextResponse.json(
      {
        ok: true,
        requiresEmailConfirmation: true,
        message: result.message,
      },
      { status: 201 }
    );
  }

  const token = await signCustomerSession(result.session);
  const response = NextResponse.json(
    {
      ok: true,
      user: {
        id: result.session.sub,
        email: result.session.email,
        fullName: result.session.fullName,
        ...(result.session.whatsappNumber
          ? { whatsappNumber: result.session.whatsappNumber }
          : {}),
      },
    },
    { status: 201 }
  );
  response.cookies.set(CUSTOMER_COOKIE_NAME, token, getCustomerCookieOptions());
  return response;
}
