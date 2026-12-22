import 'server-only';
import { after, NextResponse } from 'next/server';
import { clearCustomerFromOrdersRecord, listCustomerOrdersRecord } from '@backend/lib/cms-store';
import { verifySameOrigin } from '@backend/lib/csrf';
import {
  authenticateCustomerCredentials,
  canSendPasswordReset,
  canSkipCurrentPassword,
  confirmCustomerPassword,
  deleteCustomerAccount,
  endCustomerSession,
  getCustomerSession,
  readOpenedCustomerLink,
  registerCustomerAccount,
  resolveSafeAuthRedirectUrl,
  sendPasswordResetEmail,
  updateCustomerPassword,
  verifyCustomerLink,
} from '@backend/lib/customer-auth';
import { getCustomerPasswordError, getValidatedServerEnv } from '@backend/lib/env';
import { consumeRateLimit, extractClientIp, resetRateLimit } from '@backend/lib/rate-limit';
import { isPlainObject, sanitizePlainText } from '@backend/lib/validation';
import { recordAuthEvent } from '@backend/services/auth-log';
import { passesBotCheck } from '@backend/services/bot-check';
import {
  respondWithClearedCustomerSession,
  respondWithConfirmedLink,
  respondWithCustomerSession,
  respondWithOpenedLink,
  setCustomerSessionCookie,
  toPublicCustomerUser,
} from '@backend/services/customer-session';
import { guardLogin, tooManyTries } from '@backend/services/login-guard';
import { answerNotBefore, jsonError, readJsonBody } from '@backend/handlers/http';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,22}$/;

/** Limits a public route per address. Returns the 429 answer once `max` calls per 15 minutes are used. */
async function limitPerAddress(request: Request, bucket: string, max: number) {
  const rate = await consumeRateLimit(bucket, extractClientIp(request), max, 15 * 60 * 1000);
  return rate.allowed ? null : tooManyTries(rate.retryAfterSeconds);
}

/**
 * Checks the current password before a sensitive change. Its limit belongs to the signed-in customer, so
 * strangers who guess at the login form cannot use it up.
 */
async function requireCurrentPassword(
  request: Request,
  session: NonNullable<Awaited<ReturnType<typeof getCustomerSession>>>,
  password: unknown
) {
  if (typeof password !== 'string' || !password) {
    return jsonError('Please enter your current password.', 400);
  }
  const rate = await consumeRateLimit('customer-confirm', session.sub, 10, 15 * 60 * 1000);
  if (!rate.allowed) return tooManyTries(rate.retryAfterSeconds);

  const result =
    password.length > 128
      ? { ok: false as const, status: 401, error: '' }
      : await confirmCustomerPassword(session, password, extractClientIp(request));
  if (!result.ok) {
    if (result.status !== 401) return jsonError(result.error, result.status);
    await recordAuthEvent(request, {
      role: 'customer',
      action: 'PASSWORD_CHECK_FAILED',
      account: session.email,
      actorId: session.sub,
    });
    return jsonError('Current password is incorrect.', 400);
  }
  await resetRateLimit('customer-confirm', session.sub);
  return null;
}

/**
 * POST /api/auth/login. After 3 failures, tries are slowed down and need the bot check (see
 * `beginLogin`); refusals carry `retryAfterSeconds` and `botCheckRequired`.
 */
export async function customerLogin(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;
  const limited = await limitPerAddress(request, 'customer-login', 12);
  if (limited) {
    await recordAuthEvent(request, { role: 'customer', action: 'LOGIN_BLOCKED' });
    return limited;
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

  const guard = await guardLogin(request, 'customer', email, rawBody.turnstile_token);
  if (guard.refused) return guard.refused;

  const startedAt = Date.now();
  const result = await authenticateCustomerCredentials({
    email,
    password,
    clientIp: extractClientIp(request),
  });
  if (!result.ok || result.requiresEmailConfirmation) {
    await recordAuthEvent(request, { role: 'customer', action: 'LOGIN_FAILED', account: email });
    if (getValidatedServerEnv().supabase.enabled) await answerNotBefore(startedAt, 600);
    return NextResponse.json(
      { error: !result.ok ? result.error : 'Email confirmation required.', ...guard.nextTry },
      { status: !result.ok ? (result.status ?? 401) : 401 }
    );
  }

  await guard.clear();
  return respondWithCustomerSession(result.session);
}

/** POST /api/auth/logout */
export async function customerLogout(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  await endCustomerSession();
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

  await endCustomerSession();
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

/**
 * POST /api/auth/password: needs the current password, except shortly after opening a reset link.
 * Signs out every other device.
 */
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
  const passwordError = getCustomerPasswordError(password, session.email);
  if (passwordError) return jsonError(passwordError, 400);

  if (!canSkipCurrentPassword(session)) {
    const refused = await requireCurrentPassword(request, session, rawBody.current_password);
    if (refused) return refused;
  }

  const updated = await updateCustomerPassword(session, password, extractClientIp(request));
  if (!updated.ok) return jsonError(updated.error, updated.status);

  await recordAuthEvent(request, {
    role: 'customer',
    action: 'PASSWORD_CHANGED',
    account: session.email,
    actorId: session.sub,
  });
  return setCustomerSessionCookie(NextResponse.json({ ok: true }), updated.session);
}

/**
 * POST /api/auth/forgot-password: same answer, equally fast, whether or not the account exists and
 * whether or not this email has had its 3 reset links for the hour.
 */
export async function forgotCustomerPassword(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;
  const limited = await limitPerAddress(request, 'customer-forgot', 5);
  if (limited) return limited;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const email =
    isPlainObject(parsed.body) && typeof parsed.body.email === 'string'
      ? parsed.body.email.trim().toLowerCase()
      : '';
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return jsonError('Please enter a valid email address.', 400);
  }

  const canSend = canSendPasswordReset();
  const perEmail = await consumeRateLimit('customer-forgot-email', email, 3, 60 * 60 * 1000);
  await recordAuthEvent(request, {
    role: 'customer',
    action: perEmail.allowed ? 'RESET_REQUESTED' : 'RESET_BLOCKED',
    account: email,
  });
  if (canSend && perEmail.allowed) {
    const redirectTo = resolveSafeAuthRedirectUrl(request, '/auth/callback');
    after(() => sendPasswordResetEmail(email, redirectTo, extractClientIp(request)));
  }
  return NextResponse.json({
    ok: true,
    message: canSend
      ? 'If this email has an account, a reset link is on its way.'
      : 'Reset by email is not available yet. Please message our support to reset your password.',
  });
}

/**
 * DELETE /api/auth/account: deletes the login and clears the customer's details from their orders.
 * Refused while an order is waiting, because delivering it needs those details.
 */
export async function deleteCurrentCustomerAccount(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const session = await getCustomerSession();
  if (!session) return jsonError('Authentication required.', 401);

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  if (!isPlainObject(parsed.body)) return jsonError('Invalid request body.', 400);

  const refused = await requireCurrentPassword(request, session, parsed.body.current_password);
  if (refused) return refused;

  try {
    const orders = await listCustomerOrdersRecord({ customerId: session.sub });
    if (orders.some((order) => order.status === 'pending')) {
      return jsonError(
        'You have an order in progress. Please wait until it is delivered, or ask support to cancel it.',
        409
      );
    }
    await clearCustomerFromOrdersRecord(session.sub);
    if (!(await deleteCustomerAccount(session))) throw new Error('Account was not deleted.');
  } catch {
    return jsonError('Could not delete your account right now. Please try again.', 500);
  }
  await recordAuthEvent(request, {
    role: 'customer',
    action: 'ACCOUNT_DELETED',
    account: session.email,
  });
  return respondWithClearedCustomerSession();
}

/** POST /api/auth/signup: 201 with a session, or 201 asking the customer to confirm their email. */
export async function customerSignup(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const limited = await limitPerAddress(request, 'customer-signup', 10);
  if (limited) return limited;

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
  const passwordError = getCustomerPasswordError(password, email);
  if (passwordError) return jsonError(passwordError, 400);

  const whatsappNumber =
    typeof rawBody.whatsapp_number === 'string' ? rawBody.whatsapp_number.trim() : '';
  if (whatsappNumber && !PHONE_REGEX.test(whatsappNumber)) {
    return jsonError('Please enter a valid WhatsApp number.', 400);
  }

  if (!(await passesBotCheck(rawBody.turnstile_token))) {
    return jsonError('Please complete the "I am human" check and try again.', 400);
  }

  const emailRedirectTo = resolveSafeAuthRedirectUrl(request, '/auth/callback');

  const startedAt = Date.now();
  const result = await registerCustomerAccount({
    fullName,
    email,
    password,
    whatsappNumber: whatsappNumber || undefined,
    emailRedirectTo,
    clientIp: extractClientIp(request),
  });
  // Sending the confirmation email takes Supabase a moment, and it only does so for new accounts
  if (getValidatedServerEnv().supabase.enabled) await answerNotBefore(startedAt, 1500);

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

/**
 * POST /api/auth/callback: an opened email link, in two steps, because anybody can send somebody a link
 * to their own account.
 * 1. `access_token`, or `token_hash` and `type`: checks the link and answers whose account it is.
 * 2. `confirm_email`: signs in, once the visitor has seen that email and agreed.
 */
export async function completeCustomerAuthCallback(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;
  const limited = await limitPerAddress(request, 'customer-callback', 40);
  if (limited) return limited;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) return jsonError('Invalid request body.', 400);

  const text = (key: string) => {
    const value = rawBody[key];
    return typeof value === 'string' ? value.trim() : '';
  };
  const confirmEmail = text('confirm_email').toLowerCase();
  const accessToken = confirmEmail ? await readOpenedCustomerLink() : text('access_token');
  const tokenHash = text('token_hash');
  if (confirmEmail && !accessToken) {
    return jsonError('Please open the link in your email again.', 401);
  }
  if (!accessToken && !tokenHash) return jsonError('Missing verification token.', 400);

  const result = await verifyCustomerLink(
    accessToken ? { accessToken } : { tokenHash, type: text('type') || 'signup' },
    extractClientIp(request)
  );
  if (!result.ok || result.requiresEmailConfirmation) {
    return jsonError(
      !result.ok ? result.error : 'Verification incomplete.',
      !result.ok ? (result.status ?? 401) : 401
    );
  }

  if (!confirmEmail) return respondWithOpenedLink(result.session);
  // Another link may have been opened in another tab since this email was shown
  if (result.session.email.toLowerCase() !== confirmEmail) {
    return jsonError('Please open the link in your email again.', 401);
  }
  return respondWithConfirmedLink(result.session);
}
