import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  DEFAULT_TTL_SECONDS,
  getSessionCookieOptions,
  shouldRefreshRollingSession,
  signAdminSession,
  verifyAdminSession,
} from '../backend/lib/auth';
import { verifySameOrigin } from '../backend/lib/csrf';
import { logRedactedError } from '../backend/lib/logger';
import {
  canonicalizeRequestPath,
  validateRequestHostAndHeaders,
} from '../backend/lib/url-canonical';

function sanitizeAdminNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/')) return '/admin';
  if (
    raw.startsWith('//') ||
    raw.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(raw)
  ) {
    return '/admin';
  }
  const pathCheck = canonicalizeRequestPath(raw);
  if (!pathCheck.ok || !pathCheck.isAdminPage) {
    return '/admin';
  }
  if (
    pathCheck.canonicalLower === '/admin/login' ||
    pathCheck.canonicalLower.startsWith('/admin/login/')
  ) {
    return '/admin';
  }
  try {
    const parsed = new URL(raw, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return '/admin';
    }
    return `${pathCheck.canonicalPath}${parsed.search}`;
  } catch {
    return '/admin';
  }
}

function isCrossOriginApiRequest(
  request: NextRequest,
  expectedHost: string
): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const parsed = new URL(origin.trim());
    return parsed.host.toLowerCase() !== expectedHost.toLowerCase();
  } catch {
    return true;
  }
}

function applyApiCorsLockdown(response: NextResponse): NextResponse {
  response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  response.headers.set('Vary', 'Origin');
  response.headers.delete('Access-Control-Allow-Origin');
  response.headers.delete('Access-Control-Allow-Credentials');
  return response;
}

export async function proxy(request: NextRequest) {
  // 1. Validate canonical Host & block X-Original-URL / X-Rewrite-URL spoofing immediately
  const hostCheck = validateRequestHostAndHeaders(request);
  if (!hostCheck.ok) {
    return applyApiCorsLockdown(
      NextResponse.json({ error: hostCheck.error }, { status: 400 })
    );
  }

  // 2. Canonicalize & decode raw URL path BEFORE evaluating any protected prefixes
  const pathCheck = canonicalizeRequestPath(
    request.url,
    request.nextUrl.pathname
  );
  if (!pathCheck.ok) {
    return applyApiCorsLockdown(
      NextResponse.json({ error: pathCheck.error }, { status: 400 })
    );
  }

  const { canonicalPath, canonicalLower, isApi, isApiAdmin, isAdminPage } =
    pathCheck;
  const isPublicAssetRead = canonicalLower.startsWith('/api/uploads/');

  // Public storefront pages (not /admin* and not /api*) proceed cleanly
  if (!isApi && !isAdminPage) {
    return NextResponse.next();
  }

  // 3. Lock down cross-origin preflights, cross-origin reads, and CSRF on /api/*
  if (isApi && !isPublicAssetRead) {
    if (request.method.toUpperCase() === 'OPTIONS') {
      if (isCrossOriginApiRequest(request, hostCheck.host)) {
        return applyApiCorsLockdown(
          NextResponse.json(
            { error: 'Forbidden: cross-origin preflight rejected.' },
            { status: 403 }
          )
        );
      }
      return applyApiCorsLockdown(new NextResponse(null, { status: 204 }));
    }

    if (isCrossOriginApiRequest(request, hostCheck.host)) {
      return applyApiCorsLockdown(
        NextResponse.json(
          { error: 'Forbidden: cross-origin API access denied.' },
          { status: 403 }
        )
      );
    }

    const csrfError = verifySameOrigin(request);
    if (csrfError) {
      return applyApiCorsLockdown(csrfError);
    }
  }

  // Non-admin API routes (e.g. /api/orders, /api/uploads) proceed to their route handlers
  if (isApi && !isApiAdmin) {
    return applyApiCorsLockdown(NextResponse.next());
  }

  if (
    canonicalLower === '/api/admin/auth/login' ||
    canonicalLower === '/api/admin/auth/logout'
  ) {
    return applyApiCorsLockdown(NextResponse.next());
  }

  // 4. Verify cryptographic admin session cookie (never trusting query params or client headers)
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  let session: Awaited<ReturnType<typeof verifyAdminSession>> = null;
  try {
    session = await verifyAdminSession(token);
  } catch (err) {
    logRedactedError('proxy-session-verify', err);
    if (isApiAdmin) {
      return applyApiCorsLockdown(
        NextResponse.json(
          { error: 'Server authentication configuration error.' },
          { status: 500 }
        )
      );
    }
    session = null;
  }

  if (canonicalLower === '/admin/login') {
    if (session) {
      const safeNext = sanitizeAdminNextPath(
        request.nextUrl.searchParams.get('next')
      );
      return NextResponse.redirect(
        new URL(safeNext, hostCheck.canonicalOrigin)
      );
    }
    return NextResponse.next();
  }

  if (!session) {
    if (isApiAdmin) {
      return applyApiCorsLockdown(
        NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      );
    }
    const loginUrl = new URL('/admin/login', hostCheck.canonicalOrigin);
    const safeNext = sanitizeAdminNextPath(canonicalPath);
    loginUrl.searchParams.set('next', safeNext);
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.next();

  // Short rolling session refresh when remaining lifetime drops below threshold
  if (shouldRefreshRollingSession(session)) {
    try {
      const refreshed = await signAdminSession(
        {
          sub: session.sub,
          provider: session.provider,
          supabaseAccessToken: session.supabaseAccessToken,
          ver: session.ver,
        },
        DEFAULT_TTL_SECONDS
      );
      response.cookies.set(
        ADMIN_COOKIE_NAME,
        refreshed,
        getSessionCookieOptions(DEFAULT_TTL_SECONDS)
      );
    } catch (err) {
      logRedactedError('proxy-rolling-refresh', err);
    }
  }

  return isApiAdmin ? applyApiCorsLockdown(response) : response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|brands/|products/).*)',
  ],
};
