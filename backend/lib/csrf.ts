import { NextResponse } from 'next/server';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function safeUrlHost(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).host || null;
  } catch {
    return null;
  }
}

function forbiddenResponse(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function verifySameOrigin(request: Request): NextResponse | null {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  const secFetchSite = request.headers
    .get('sec-fetch-site')
    ?.trim()
    .toLowerCase();
  if (secFetchSite === 'cross-site') {
    return forbiddenResponse('Forbidden: cross-site request blocked.');
  }

  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const expectedHost =
    forwardedHost ||
    request.headers.get('host')?.trim() ||
    safeUrlHost(request.url);

  if (!expectedHost) {
    return forbiddenResponse('Forbidden: missing host header.');
  }

  const origin = request.headers.get('origin');
  if (origin !== null) {
    const trimmedOrigin = origin.trim();
    if (!trimmedOrigin || trimmedOrigin.toLowerCase() === 'null') {
      return forbiddenResponse('Forbidden: invalid request origin.');
    }

    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(trimmedOrigin);
    } catch {
      return forbiddenResponse('Forbidden: malformed origin header.');
    }

    if (
      parsedOrigin.protocol !== 'http:' &&
      parsedOrigin.protocol !== 'https:'
    ) {
      return forbiddenResponse('Forbidden: invalid origin protocol.');
    }

    if (parsedOrigin.host.toLowerCase() !== expectedHost.toLowerCase()) {
      return forbiddenResponse('Forbidden: cross-origin request rejected.');
    }

    return null;
  }

  const referer = request.headers.get('referer');
  if (referer !== null) {
    const trimmedReferer = referer.trim();
    if (!trimmedReferer) {
      return forbiddenResponse('Forbidden: malformed referer header.');
    }

    let parsedReferer: URL;
    try {
      parsedReferer = new URL(trimmedReferer);
    } catch {
      return forbiddenResponse('Forbidden: malformed referer header.');
    }

    if (
      parsedReferer.protocol !== 'http:' &&
      parsedReferer.protocol !== 'https:'
    ) {
      return forbiddenResponse('Forbidden: invalid referer protocol.');
    }

    if (parsedReferer.host.toLowerCase() !== expectedHost.toLowerCase()) {
      return forbiddenResponse('Forbidden: cross-origin referer rejected.');
    }

    return null;
  }

  // Programmatic clients without Origin/Referer (and Sec-Fetch-Site !== 'cross-site')
  return null;
}
