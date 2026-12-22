import 'server-only';
import { NextResponse } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_LINK_COOKIE_NAME,
  getCustomerCookieOptions,
  getCustomerLinkCookieOptions,
  sealCustomerLink,
  signCustomerSession,
  type CustomerSessionClaims,
  type CustomerSessionPayload,
} from '@backend/lib/customer-auth';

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
 * Used after login and signup, and for a confirmed email link.
 */
export async function respondWithCustomerSession(
  session: CustomerSessionClaims,
  init?: ResponseInit
): Promise<NextResponse> {
  return setCustomerSessionCookie(
    NextResponse.json({ ok: true, user: toPublicCustomerUser(session) }, init),
    session
  );
}

/** `{ ok: true, email }` for an opened email link. Remembers the link, but signs nobody in. */
export function respondWithOpenedLink(session: CustomerSessionClaims): NextResponse {
  const response = NextResponse.json({ ok: true, email: session.email });
  response.cookies.set(
    CUSTOMER_LINK_COOKIE_NAME,
    sealCustomerLink(session.supabaseAccessToken ?? ''),
    getCustomerLinkCookieOptions()
  );
  return response;
}

/** Signs the visitor in with the link they opened and confirmed. */
export async function respondWithConfirmedLink(
  session: CustomerSessionClaims
): Promise<NextResponse> {
  const response = await respondWithCustomerSession(session);
  response.cookies.set(CUSTOMER_LINK_COOKIE_NAME, '', getCustomerLinkCookieOptions(0));
  return response;
}

/** Adds a freshly signed session cookie to a response. */
export async function setCustomerSessionCookie(
  response: NextResponse,
  session: CustomerSessionClaims
): Promise<NextResponse> {
  const token = await signCustomerSession(session);
  response.cookies.set(CUSTOMER_COOKIE_NAME, token, getCustomerCookieOptions());
  return response;
}

/** `{ ok: true }` with the customer cookie cleared. */
export function respondWithClearedCustomerSession(): NextResponse {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(CUSTOMER_COOKIE_NAME, '', getCustomerCookieOptions(0));
  return response;
}
