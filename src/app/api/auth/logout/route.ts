import { NextResponse } from 'next/server';
import {
  CUSTOMER_COOKIE_NAME,
  getCustomerCookieOptions,
} from '../../../../../backend/lib/customer-auth';
import { verifySameOrigin } from '../../../../../backend/lib/csrf';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const response = NextResponse.json({ ok: true });
  response.cookies.set(CUSTOMER_COOKIE_NAME, '', getCustomerCookieOptions(0));
  return response;
}
