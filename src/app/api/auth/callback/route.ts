import { NextResponse } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  getCustomerCookieOptions,
  signCustomerSession,
  verifySupabaseCustomerAccessToken,
  verifySupabaseCustomerOtpTokenHash,
} from '../../../../../backend/lib/customer-auth';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';
import { isPlainObject } from '../../../../../backend/lib/validation';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!isPlainObject(rawBody)) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const accessToken =
    typeof rawBody.access_token === 'string' ? rawBody.access_token.trim() : '';
  const tokenHash =
    typeof rawBody.token_hash === 'string' ? rawBody.token_hash.trim() : '';
  const type = typeof rawBody.type === 'string' ? rawBody.type.trim() : 'signup';

  const result = accessToken
    ? await verifySupabaseCustomerAccessToken(accessToken)
    : tokenHash
      ? await verifySupabaseCustomerOtpTokenHash(tokenHash, type)
      : { ok: false as const, status: 400, error: 'Missing verification token.' };

  if (!result.ok || result.requiresEmailConfirmation) {
    return NextResponse.json(
      { error: !result.ok ? result.error : 'Verification incomplete.' },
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
