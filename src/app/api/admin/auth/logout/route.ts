import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  HOST_ADMIN_COOKIE_NAME,
  getHostSessionCookieOptions,
  getSessionCookieOptions,
  revokeAdminSessionToken,
} from '../../../../../../backend/lib/auth';
import { verifySameOrigin } from '../../../../../../backend/lib/csrf';

export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const cookieStore = await cookies();
  const activeHostToken = cookieStore.get(HOST_ADMIN_COOKIE_NAME)?.value;
  const activeLegacyToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  revokeAdminSessionToken(activeHostToken);
  revokeAdminSessionToken(activeLegacyToken);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE_NAME, '', getSessionCookieOptions(0));
  response.cookies.set(
    HOST_ADMIN_COOKIE_NAME,
    '',
    getHostSessionCookieOptions(0)
  );
  return response;
}
