import 'server-only';
import { NextResponse } from 'next/server';
import { listCustomerOrdersRecord } from '@backend/lib/cms-store';
import { verifySameOrigin } from '@backend/lib/csrf';
import {
  authenticateCustomerCredentials,
  getCustomerSession,
  registerCustomerAccount,
  resolveSafeAuthRedirectUrl,
  updateCustomerPassword,
  verifySupabaseCustomerAccessToken,
  verifySupabaseCustomerOtpTokenHash,
} from '@backend/lib/customer-auth';
import { consumeRateLimit, extractClientIp } from '@backend/lib/rate-limit';
import { isPlainObject, sanitizePlainText } from '@backend/lib/validation';
import {
  respondWithClearedCustomerSession,
  respondWithCustomerSession,
  toPublicCustomerUser,
} from '@backend/services/customer-session';
import { jsonError, readJsonBody } from '@backend/handlers/http';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,22}$/;

/** POST /api/auth/login */
export async function customerLogin(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('customer-login', ip, 12, 15 * 60 * 1000);
  if (!rate.allowed) {
    return jsonError('Too many login attempts. Please wait a few minutes.', 429, {
      headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 60) },
    });
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) return jsonError('Invalid request body.', 400);

  const email = typeof rawBody.email === 'string' ? rawBody.email.trim().toLowerCase() : '';
  const password = typeof rawBody.password === 'string' ? rawBody.password : '';

  if (!email || !password) {
    return jsonError('Email and password are required.', 400);
  }

  const result = await authenticateCustomerCredentials({ email, password });
  if (!result.ok || result.requiresEmailConfirmation) {
    return jsonError(
      !result.ok ? result.error : 'Email confirmation required.',
      !result.ok ? (result.status ?? 401) : 401
    );
  }

  return respondWithCustomerSession(result.session);
}

/** POST /api/auth/logout */
export async function customerLogout(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  return respondWithClearedCustomerSession();
}

/** GET /api/auth/me */
export async function getCurrentCustomer() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user: toPublicCustomerUser(session),
  });
}

/** DELETE /api/auth/me: the same as logging out. */
export async function deleteCurrentCustomerSession(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  return respondWithClearedCustomerSession();
}

/** GET /api/auth/orders: the signed-in customer's own orders, without admin-only fields. */
export async function listCurrentCustomerOrders() {
  const session = await getCustomerSession();
  if (!session) return jsonError('Authentication required.', 401);

  let orders: Awaited<ReturnType<typeof listCustomerOrdersRecord>>;
  try {
    orders = await listCustomerOrdersRecord({
      customerId: session.sub,
      customerEmail: session.email,
    });
  } catch {
    return jsonError('Failed to load your orders.', 500);
  }
  return NextResponse.json({
    ok: true,
    orders: orders.map((o) => ({
      id: o.id,
      order_number: o.order_number,
      plan_summary: o.plan_summary,
      total_bdt: o.total_bdt,
      payment_method: o.payment_method,
      transaction_id: o.transaction_id,
      status: o.status,
      created_at: o.created_at,
    })),
  });
}

/** POST /api/auth/password: also used after a password-reset link. */
export async function changeCustomerPassword(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const session = await getCustomerSession();
  if (!session) {
    return jsonError('Please sign in or open your reset link first.', 401);
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) return jsonError('Invalid request body.', 400);

  const password = typeof rawBody.password === 'string' ? rawBody.password : '';
  if (password.length < 8 || password.length > 128) {
    return jsonError('New password must be between 8 and 128 characters.', 400);
  }

  const updated = await updateCustomerPassword(session, password);
  if (!updated.ok) {
    return jsonError(updated.error, updated.status ?? 400);
  }

  return NextResponse.json({ ok: true });
}

/** POST /api/auth/signup: 201 with a session, or 201 asking the customer to confirm their email. */
export async function customerSignup(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('customer-signup', ip, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return jsonError('Too many signup attempts. Please try again later.', 429, {
      headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 60) },
    });
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) return jsonError('Invalid request body.', 400);

  const fullName =
    typeof rawBody.full_name === 'string' ? sanitizePlainText(rawBody.full_name, 80) : '';
  if (fullName.length < 2) {
    return jsonError('Full name is required (2–80 characters).', 400);
  }

  const email = typeof rawBody.email === 'string' ? rawBody.email.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return jsonError('Please enter a valid email address.', 400);
  }

  const password = typeof rawBody.password === 'string' ? rawBody.password : '';
  if (password.length < 8 || password.length > 128) {
    return jsonError('Password must be between 8 and 128 characters.', 400);
  }

  const whatsappNumber =
    typeof rawBody.whatsapp_number === 'string' ? rawBody.whatsapp_number.trim() : '';
  if (whatsappNumber && !PHONE_REGEX.test(whatsappNumber)) {
    return jsonError('Please enter a valid WhatsApp number.', 400);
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
    return jsonError(result.error, result.status ?? 400);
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

  return respondWithCustomerSession(result.session, { status: 201 });
}

/** POST /api/auth/callback: finishes an email link with an access token or an OTP token hash. */
export async function completeCustomerAuthCallback(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) return jsonError('Invalid request body.', 400);

  const accessToken =
    typeof rawBody.access_token === 'string' ? rawBody.access_token.trim() : '';
  const tokenHash = typeof rawBody.token_hash === 'string' ? rawBody.token_hash.trim() : '';
  const type = typeof rawBody.type === 'string' ? rawBody.type.trim() : 'signup';

  const result = accessToken
    ? await verifySupabaseCustomerAccessToken(accessToken)
    : tokenHash
      ? await verifySupabaseCustomerOtpTokenHash(tokenHash, type)
      : { ok: false as const, status: 400, error: 'Missing verification token.' };

  if (!result.ok || result.requiresEmailConfirmation) {
    return jsonError(
      !result.ok ? result.error : 'Verification incomplete.',
      !result.ok ? (result.status ?? 401) : 401
    );
  }

  return respondWithCustomerSession(result.session);
}
