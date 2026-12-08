import { NextResponse } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  getCustomerCookieOptions,
  getCustomerSession,
} from '../../../../../backend/lib/customer-auth';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user: {
      id: session.sub,
      email: session.email,
      fullName: session.fullName,
      ...(session.whatsappNumber
        ? { whatsappNumber: session.whatsappNumber }
        : {}),
    },
  });
}

export async function DELETE(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const response = NextResponse.json({ ok: true });
  response.cookies.set(CUSTOMER_COOKIE_NAME, '', getCustomerCookieOptions(0));
  return response;
}
