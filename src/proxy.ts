import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  DEFAULT_TTL_SECONDS,
  getSessionCookieOptions,
  shouldRefreshRollingSession,
  signAdminSession,
  verifyAdminSession,
} from '@backend/lib/auth';
import { verifySameOrigin } from '@backend/lib/csrf';
import { logRedactedError } from '@backend/lib/logger';
import {
  canonicalizeRequestPath,
  validateRequestHostAndHeaders,
} from '@backend/lib/url-canonical';
import { buildCspHeader } from '@/lib/csp';

function generateCspNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64');
}

function isHttpsOriginRequest(request: NextRequest): boolean {
  if (request.nextUrl.protocol === 'https:') return true;
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  return forwardedProto === 'https';
}

function applySecurityHeaders(
  response: NextResponse,
  nonce: string,
  cspHeader: string
): NextResponse {
  response.headers.set('x-nonce', nonce);
  response.headers.set('Content-Security-Policy', cspHeader);
  response.headers.set(
    'Strict-Transport-Security',
    'max-age=63072000; includeSubDomains; preload'
  );
  response.headers.set('X-Content-Type-Options', 'nosniff');
  // Fixed value, never taken from the request (Semgrep cannot tell the two apart here).
  // nosemgrep: javascript.express.security.x-frame-options-misconfiguration.x-frame-options-misconfiguration
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  response.headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()'
  );
  return response;
}

function createNextWithNonce(
  request: NextRequest,
  nonce: string,
  cspHeader: string
): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  return applySecurityHeaders(response, nonce, cspHeader);
}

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
  const nonce = generateCspNonce();
  const upgradeInsecureRequests =
    process.env.CSP_UPGRADE_INSECURE === 'true' ||
    (isHttpsOriginRequest(request) &&
      process.env.CSP_UPGRADE_INSECURE !== 'false');
  const cspHeader = buildCspHeader({
    nonce,
    upgradeInsecureRequests,
  });

  // 0. Block spoofed internal x-middleware-subrequest headers immediately (CVE-2025-29927 defense-in-depth)
  if (request.headers.has('x-middleware-subrequest')) {
    return applySecurityHeaders(
      applyApiCorsLockdown(
        NextResponse.json(
          { error: 'Forbidden: internal subrequest header rejected.' },
          { status: 403 }
        )
      ),
      nonce,
      cspHeader
    );
  }

  // 1. Validate canonical Host & block X-Original-URL / X-Rewrite-URL spoofing immediately
  const hostCheck = validateRequestHostAndHeaders(request);
  if (!hostCheck.ok) {
    return applySecurityHeaders(
      applyApiCorsLockdown(
        NextResponse.json({ error: hostCheck.error }, { status: 400 })
      ),
      nonce,
      cspHeader
    );
  }

  // 2. Canonicalize & decode raw URL path BEFORE evaluating any protected prefixes
  const pathCheck = canonicalizeRequestPath(
    request.url,
    request.nextUrl.pathname
  );
  if (!pathCheck.ok) {
    return applySecurityHeaders(
      applyApiCorsLockdown(
        NextResponse.json({ error: pathCheck.error }, { status: 400 })
      ),
      nonce,
      cspHeader
    );
  }

  const { canonicalPath, canonicalLower, isApi, isApiAdmin, isAdminPage } =
    pathCheck;
  const isPublicAssetRead = canonicalLower.startsWith('/api/uploads/');

  // Public storefront pages (not /admin* and not /api*) proceed cleanly with CSP3 nonce
  if (!isApi && !isAdminPage) {
    return createNextWithNonce(request, nonce, cspHeader);
  }

  // 3. Lock down cross-origin preflights, cross-origin reads, and CSRF on /api/*
  if (isApi && !isPublicAssetRead) {
    if (request.method.toUpperCase() === 'OPTIONS') {
      if (isCrossOriginApiRequest(request, hostCheck.host)) {
        return applySecurityHeaders(
          applyApiCorsLockdown(
            NextResponse.json(
              { error: 'Forbidden: cross-origin preflight rejected.' },
              { status: 403 }
            )
          ),
          nonce,
          cspHeader
        );
      }
      return applySecurityHeaders(
        applyApiCorsLockdown(new NextResponse(null, { status: 204 })),
        nonce,
        cspHeader
      );
    }

    if (isCrossOriginApiRequest(request, hostCheck.host)) {
      return applySecurityHeaders(
        applyApiCorsLockdown(
          NextResponse.json(
            { error: 'Forbidden: cross-origin API access denied.' },
            { status: 403 }
          )
        ),
        nonce,
        cspHeader
      );
    }

    const csrfError = verifySameOrigin(request);
    if (csrfError) {
      return applySecurityHeaders(
        applyApiCorsLockdown(csrfError),
        nonce,
        cspHeader
      );
    }
  }

  // Non-admin API routes (e.g. /api/orders, /api/uploads) proceed to their route handlers
  if (isApi && !isApiAdmin) {
    const response = applyApiCorsLockdown(
      createNextWithNonce(request, nonce, cspHeader)
    );
    if (isPublicAssetRead) {
      // A header set here wins over the route handler's. Uploads (SVGs included) must keep the
      // handler's own locked-down `default-src 'none'` policy, not the page policy.
      response.headers.delete('Content-Security-Policy');
      response.headers.delete('x-nonce');
    }
    return response;
  }

  if (
    canonicalLower === '/api/admin/auth/login' ||
    canonicalLower === '/api/admin/auth/logout'
  ) {
    return applyApiCorsLockdown(
      createNextWithNonce(request, nonce, cspHeader)
    );
  }

  // 4. Verify cryptographic admin session cookie (never trusting query params or client headers)
  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  let session: Awaited<ReturnType<typeof verifyAdminSession>> = null;
  try {
    session = await verifyAdminSession(token);
  } catch (err) {
    logRedactedError('proxy-session-verify', err);
    if (isApiAdmin) {
      return applySecurityHeaders(
        applyApiCorsLockdown(
          NextResponse.json(
            { error: 'Server authentication configuration error.' },
            { status: 500 }
          )
        ),
        nonce,
        cspHeader
      );
    }
    session = null;
  }

  if (canonicalLower === '/admin/login') {
    if (session) {
      const safeNext = sanitizeAdminNextPath(
        request.nextUrl.searchParams.get('next')
      );
      return applySecurityHeaders(
        NextResponse.redirect(new URL(safeNext, hostCheck.canonicalOrigin)),
        nonce,
        cspHeader
      );
    }
    return createNextWithNonce(request, nonce, cspHeader);
  }

  if (!session) {
    if (isApiAdmin) {
      return applySecurityHeaders(
        applyApiCorsLockdown(
          NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        ),
        nonce,
        cspHeader
      );
    }
    const loginUrl = new URL('/admin/login', hostCheck.canonicalOrigin);
    const safeNext = sanitizeAdminNextPath(canonicalPath);
    loginUrl.searchParams.set('next', safeNext);
    return applySecurityHeaders(
      NextResponse.redirect(loginUrl),
      nonce,
      cspHeader
    );
  }

  const response = createNextWithNonce(request, nonce, cspHeader);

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

/**
 * Skips only Next.js build assets and the artwork shipped in `public/brands` and `public/products`.
 * Never exclude by file extension alone: `/api/admin/media/x.png`, `/api/uploads/x.svg` and
 * `/admin/x.png` would then bypass the host, path, CSRF and session checks and the CSP above.
 */
export const config = {
  matcher: [
    '/((?!_next/static/|_next/image|favicon\\.ico$|icon\\.svg$|brands/[\\w-]+\\.svg$|products/[\\w-]+-banner\\.png$).*)',
  ],
};
