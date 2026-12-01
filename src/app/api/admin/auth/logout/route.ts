import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  getSessionCookieOptions,
} from '../../../../../../backend/lib/auth';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, '', getSessionCookieOptions(0));
  return response;
}
