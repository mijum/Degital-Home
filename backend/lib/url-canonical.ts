const VALID_HOST_HEADER_REGEX =
  /^(?:\[[0-9a-fA-F:]+\]|[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)(?::\d{1,5})?$/;

const ENCODED_SLASH_OR_NULL_REGEX = /%(?:25)?(?:2f|5c|00)/i;
const BAD_PERCENT_SEQUENCE_REGEX = /%(?![0-9a-fA-F]{2})/;

export interface CanonicalPathResult {
  ok: true;
  rawPath: string;
  canonicalPath: string;
  canonicalLower: string;
  isApi: boolean;
  isApiAdmin: boolean;
  isAdminPage: boolean;
}

export interface InvalidPathResult {
  ok: false;
  error: string;
  likelyApi: boolean;
}

export function extractRawPathnameFromUrl(rawUrl: string): string {
  if (!rawUrl) return '/';
  // Handle full URL (http://host:port/raw/path?query#hash) without collapsing segments
  const schemeIdx = rawUrl.indexOf('://');
  let pathStart = 0;
  if (schemeIdx !== -1) {
    const slashAfterHost = rawUrl.indexOf('/', schemeIdx + 3);
    if (slashAfterHost === -1) return '/';
    pathStart = slashAfterHost;
  }
  let pathEnd = rawUrl.length;
  const qIdx = rawUrl.indexOf('?', pathStart);
  if (qIdx !== -1 && qIdx < pathEnd) pathEnd = qIdx;
  const hIdx = rawUrl.indexOf('#', pathStart);
  if (hIdx !== -1 && hIdx < pathEnd) pathEnd = hIdx;

  const slice = rawUrl.slice(pathStart, pathEnd);
  return slice || '/';
}

function hasTraversalOrInvalidSegments(pathStr: string): boolean {
  if (!pathStr.startsWith('/')) return true;
  if (/[\u0000-\u001f\u007f\\]/.test(pathStr)) return true;
  if (pathStr.includes('//')) return true;

  const segments = pathStr.split('/');
  for (let i = 1; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg === '.' || seg === '..') {
      return true;
    }
  }
  return false;
}

export function canonicalizeRequestPath(
  rawUrlOrPath: string,
  nextUrlPathname?: string
): CanonicalPathResult | InvalidPathResult {
  const rawPath = rawUrlOrPath.startsWith('http://') || rawUrlOrPath.startsWith('https://')
    ? extractRawPathnameFromUrl(rawUrlOrPath)
    : extractRawPathnameFromUrl(rawUrlOrPath.startsWith('/') ? rawUrlOrPath : `/${rawUrlOrPath}`);

  const roughLower = (nextUrlPathname || rawPath).toLowerCase();
  const likelyApi =
    roughLower.startsWith('/api/') ||
    roughLower === '/api' ||
    rawPath.toLowerCase().includes('api');

  if (
    /[\u0000-\u001f\u007f\\]/.test(rawPath) ||
    ENCODED_SLASH_OR_NULL_REGEX.test(rawPath) ||
    BAD_PERCENT_SEQUENCE_REGEX.test(rawPath)
  ) {
    return {
      ok: false,
      error: 'Malformed or unsafe URL path encoding.',
      likelyApi,
    };
  }

  if (rawPath.includes('//')) {
    return {
      ok: false,
      error: 'Repeated slashes in URL path are not allowed.',
      likelyApi,
    };
  }

  let decodedOnce: string;
  let decodedTwice: string;
  try {
    decodedOnce = decodeURIComponent(rawPath);
    if (BAD_PERCENT_SEQUENCE_REGEX.test(decodedOnce)) {
      return {
        ok: false,
        error: 'Malformed double-encoded URL path.',
        likelyApi,
      };
    }
    decodedTwice = decodedOnce.includes('%')
      ? decodeURIComponent(decodedOnce)
      : decodedOnce;
  } catch {
    return {
      ok: false,
      error: 'Malformed percent-encoding in URL path.',
      likelyApi,
    };
  }

  if (
    hasTraversalOrInvalidSegments(rawPath) ||
    hasTraversalOrInvalidSegments(decodedOnce) ||
    hasTraversalOrInvalidSegments(decodedTwice)
  ) {
    return {
      ok: false,
      error: 'Path traversal segments are forbidden.',
      likelyApi:
        likelyApi ||
        decodedTwice.toLowerCase().startsWith('/api/') ||
        decodedTwice.toLowerCase() === '/api',
    };
  }

  const normalized =
    decodedTwice.length > 1 && decodedTwice.endsWith('/')
      ? decodedTwice.slice(0, -1)
      : decodedTwice;
  const canonicalLower = normalized.toLowerCase();

  const isApi = canonicalLower === '/api' || canonicalLower.startsWith('/api/');
  const isApiAdmin =
    canonicalLower === '/api/admin' || canonicalLower.startsWith('/api/admin/');
  const isAdminPage =
    canonicalLower === '/admin' || canonicalLower.startsWith('/admin/');

  // Reject percent-obfuscated /admin or /api prefixes (e.g. /%61dmin or /api/%61dmin)
  if ((isApi || isAdminPage) && rawPath !== decodedTwice) {
    const rawPrefixSegments = rawPath.split('/').slice(0, 3).join('/');
    const decodedPrefixSegments = decodedTwice.split('/').slice(0, 3).join('/');
    if (rawPrefixSegments !== decodedPrefixSegments) {
      return {
        ok: false,
        error: 'Percent-encoded route prefixes are not permitted.',
        likelyApi: isApi,
      };
    }
  }

  // Also cross-check NextURL pathname if provided to prevent parser desync
  if (nextUrlPathname) {
    const nextTrimmed =
      nextUrlPathname.length > 1 && nextUrlPathname.endsWith('/')
        ? nextUrlPathname.slice(0, -1)
        : nextUrlPathname;
    const nextLower = nextTrimmed.toLowerCase();
    const nextIsAdmin =
      nextLower === '/admin' ||
      nextLower.startsWith('/admin/') ||
      nextLower === '/api/admin' ||
      nextLower.startsWith('/api/admin/');
    if (nextIsAdmin && !isAdminPage && !isApiAdmin) {
      return {
        ok: false,
        error: 'Ambiguous normalized route path rejected.',
        likelyApi: isApi || nextLower.startsWith('/api'),
      };
    }
  }

  return {
    ok: true,
    rawPath,
    canonicalPath: normalized,
    canonicalLower,
    isApi,
    isApiAdmin,
    isAdminPage,
  };
}

function extractHostOnly(hostWithOptionalPort: string): string {
  const trimmed = hostWithOptionalPort.trim().toLowerCase();
  if (trimmed.startsWith('[')) {
    const endBracket = trimmed.indexOf(']');
    return endBracket !== -1 ? trimmed.slice(0, endBracket + 1) : trimmed;
  }
  const colonIdx = trimmed.indexOf(':');
  return colonIdx !== -1 ? trimmed.slice(0, colonIdx) : trimmed;
}

export function getAllowedHostsForEnv(
  env: NodeJS.ProcessEnv = process.env
): Set<string> {
  const allowed = new Set<string>();

  const urlCandidates = [
    env.APP_URL,
    env.NEXT_PUBLIC_APP_URL,
    env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined,
    env.VERCEL_BRANCH_URL ? `https://${env.VERCEL_BRANCH_URL}` : undefined,
    env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
  ];

  for (const candidate of urlCandidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.host) {
        allowed.add(parsed.host.toLowerCase());
        allowed.add(extractHostOnly(parsed.host));
      }
    } catch {
      // ignore malformed env candidate
    }
  }

  if (env.ALLOWED_HOSTS) {
    for (const entry of env.ALLOWED_HOSTS.split(',')) {
      const clean = entry.trim().toLowerCase();
      if (clean && VALID_HOST_HEADER_REGEX.test(clean)) {
        allowed.add(clean);
        allowed.add(extractHostOnly(clean));
      }
    }
  }

  if (env.DISABLE_LOCALHOST_HOST_ALLOWLIST !== 'true') {
    allowed.add('localhost');
    allowed.add('127.0.0.1');
    allowed.add('[::1]');
  }

  return allowed;
}

export function validateRequestHostAndHeaders(
  request: Request,
  env: NodeJS.ProcessEnv = process.env
): { ok: true; canonicalOrigin: string; host: string } | { ok: false; error: string } {
  // Never honor spoofable URL-rewrite headers; reject immediately if supplied
  if (
    request.headers.has('x-original-url') ||
    request.headers.has('x-rewrite-url')
  ) {
    return {
      ok: false,
      error: 'Disallowed URL rewrite header present on request.',
    };
  }

  const rawHost = request.headers.get('host')?.trim() ?? '';
  let resolvedHost = rawHost;
  if (!resolvedHost) {
    try {
      resolvedHost = new URL(request.url).host;
    } catch {
      resolvedHost = '';
    }
  }

  if (!resolvedHost || !VALID_HOST_HEADER_REGEX.test(resolvedHost)) {
    return { ok: false, error: 'Missing or malformed Host header.' };
  }

  // Reject untrusted X-Forwarded-Host spoofing if it conflicts with Host when proxy headers are not explicitly trusted
  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();

  if (forwardedHost && !VALID_HOST_HEADER_REGEX.test(forwardedHost)) {
    return { ok: false, error: 'Malformed X-Forwarded-Host header.' };
  }

  const isProduction = env.NODE_ENV === 'production';
  const allowedHosts = getAllowedHostsForEnv(env);

  if (isProduction) {
    const bareHost = extractHostOnly(resolvedHost);
    if (
      !allowedHosts.has(resolvedHost.toLowerCase()) &&
      !allowedHosts.has(bareHost)
    ) {
      return {
        ok: false,
        error: 'Untrusted Host header rejected by canonical domain policy.',
      };
    }

    if (env.TRUST_PROXY_HEADERS === 'true' && forwardedHost) {
      const bareForwarded = extractHostOnly(forwardedHost);
      if (
        !allowedHosts.has(forwardedHost.toLowerCase()) &&
        !allowedHosts.has(bareForwarded)
      ) {
        return {
          ok: false,
          error: 'Untrusted X-Forwarded-Host header rejected.',
        };
      }
      resolvedHost = forwardedHost;
    }
  }

  let protocol = 'http:';
  try {
    protocol = new URL(request.url).protocol || 'http:';
  } catch {
    protocol = isProduction ? 'https:' : 'http:';
  }

  return {
    ok: true,
    host: resolvedHost,
    canonicalOrigin: `${protocol}//${resolvedHost}`,
  };
}
