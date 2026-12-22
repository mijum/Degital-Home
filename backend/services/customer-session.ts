import 'server-only';
import { NextResponse } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  getCustomerCookieOptions,
  signCustomerSession,
  type CustomerSessionPayload,
} from '@backend/lib/customer-auth';

type SessionClaims = Parameters<typeof signCustomerSession>[0];

/** The customer fields the API returns to the browser (never tokens or internal claims). */
export function toPublicCustomerUser(
  session: Pick<CustomerSessionPayload, 'sub' | 'email' | 'fullName' | 'whatsappNumber'>
) {
  return {
    id: session.sub,
    email: session.email,
    fullName: session.fullName,
    ...(session.whatsappNumber ? { whatsappNumber: session.whatsappNumber } : {}),
  };
}

/**
 * Signs a customer session and answers `{ ok: true, user }` with the session cookie set.
 * Used after login, signup and email verification.
 */
export async function respondWithCustomerSession(
  session: SessionClaims,
  init?: ResponseInit
): Promise<NextResponse> {
  const token = await signCustomerSession(session);
  const response = NextResponse.json(
    { ok: true, user: toPublicCustomerUser(session) },
    init
  );
  response.cookies.set(CUSTOMER_COOKIE_NAME, token, getCustomerCookieOptions());
  return response;
}

/** `{ ok: true }` with the customer cookie cleared. */
export function respondWithClearedCustomerSession(): NextResponse {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(CUSTOMER_COOKIE_NAME, '', getCustomerCookieOptions(0));
  return response;
}
