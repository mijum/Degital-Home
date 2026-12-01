import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_COOKIE_NAME, verifyAdminSession } from '../backend/lib/auth';
import { verifySameOrigin } from '../backend/lib/csrf';

function sanitizeAdminNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/')) return '/admin';
  if (
    raw.startsWith('//') ||
    raw.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(raw)
  ) {
    return '/admin';
  }
  try {
    const parsed = new URL(raw, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return '/admin';
    }
    const { pathname, search } = parsed;
    if (pathname !== '/admin' && !pathname.startsWith('/admin/')) {
      return '/admin';
    }
    if (
      pathname === '/admin/login' ||
      pathname.startsWith('/admin/login/')
    ) {
      return '/admin';
    }
    return `${pathname}${search}`;
  } catch {
    return '/admin';
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiAdmin =
    pathname === '/api/admin' || pathname.startsWith('/api/admin/');

  if (isApiAdmin) {
    const csrfError = verifySameOrigin(request);
    if (csrfError) {
      return csrfError;
    }
  }

  if (
    pathname === '/api/admin/auth/login' ||
    pathname === '/api/admin/auth/logout'
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSession(token);

  if (pathname === '/admin/login') {
    if (session) {
      const safeNext = sanitizeAdminNextPath(
        request.nextUrl.searchParams.get('next')
      );
      return NextResponse.redirect(new URL(safeNext, request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    if (isApiAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/admin/login', request.url);
    const safeNext = sanitizeAdminNextPath(
      `${pathname}${request.nextUrl.search}`
    );
    loginUrl.searchParams.set('next', safeNext);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};
