import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { cache } from 'react';
import {
  ADMIN_COOKIE_NAME,
  HOST_ADMIN_COOKIE_NAME,
  type AdminSessionPayload,
  verifyAdminSession,
} from './auth';

/**
 * Reads and verifies the admin session cookie (`__Host-` cookie first, then the legacy name).
 * This file is the only definition; `src/lib/cms.ts` re-exports these for the admin pages.
 * `cache`: a page and its layout both ask, but Supabase is asked once per page view.
 */
export const getAdminSession = cache(async (): Promise<AdminSessionPayload | null> => {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(HOST_ADMIN_COOKIE_NAME)?.value ??
    cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSession(token);
});

export type RequireAdminSessionResult =
  | { session: AdminSessionPayload; errorResponse?: never }
  | { session?: never; errorResponse: NextResponse };

/** For API handlers: the session, or a ready 401 `{ error: 'Unauthorized' }` response. */
export async function requireAdminSession(): Promise<RequireAdminSessionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  return { session };
}
