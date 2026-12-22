import crypto from 'node:crypto';
import { getTestAdminPassword } from './env.mjs';

/**
 * Generates per-run isolated RFC 5737 test IP addresses so repeated E2E runs
 * against a persistent server never collide on in-memory rate-limit buckets.
 */
export function createRunIpAllocator(prefix = '198.51.100', startOctet = 10) {
  const baseOctet = Math.max(1, Math.min(254, Math.floor(startOctet)));
  // `^` yields a signed 32-bit value: without `>>> 0` it can be negative, which makes invalid IPs
  // (e.g. "x.x.x.-40") that the server buckets together as one "unknown" client.
  const seedOffset = (((process.pid ^ Date.now()) >>> 0) % 180) + 1;
  let step = 0;
  return function nextIp() {
    const octet = ((baseOctet + seedOffset + step - 1) % 254) + 1;
    step += 1;
    return `${prefix}.${octet}`;
  };
}

/**
 * Parses Set-Cookie headers from a Fetch Headers object.
 */
export function parseSetCookies(headers) {
  const rawList =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : headers.get('set-cookie')
        ? [headers.get('set-cookie')]
        : [];

  return rawList.filter(Boolean).map((raw) => {
    const parts = raw.split(';').map((p) => p.trim());
    const [nameVal, ...attrs] = parts;
    const eqIdx = nameVal.indexOf('=');
    const name = eqIdx >= 0 ? nameVal.slice(0, eqIdx) : nameVal;
    const value = eqIdx >= 0 ? nameVal.slice(eqIdx + 1) : '';

    const entry = {
      name,
      value,
      raw,
      httpOnly: false,
      secure: false,
      sameSite: null,
      path: null,
      maxAge: null,
      expires: null,
    };

    for (const attr of attrs) {
      const lower = attr.toLowerCase();
      if (lower === 'httponly') {
        entry.httpOnly = true;
      } else if (lower === 'secure') {
        entry.secure = true;
      } else if (lower.startsWith('samesite=')) {
        entry.sameSite = attr.slice('samesite='.length).trim();
      } else if (lower.startsWith('path=')) {
        entry.path = attr.slice('path='.length).trim();
      } else if (lower.startsWith('max-age=')) {
        const n = Number(attr.slice('max-age='.length).trim());
        entry.maxAge = Number.isFinite(n) ? n : null;
      } else if (lower.startsWith('expires=')) {
        entry.expires = attr.slice('expires='.length).trim();
      }
    }
    return entry;
  });
}

/**
 * HTTP request wrapper with explicit CSRF/IP/cookie controls and manual redirects.
 */
export async function request(baseUrl, routePath, options = {}) {
  const url = routePath.startsWith('http')
    ? routePath
    : `${baseUrl.replace(/\/+$/, '')}${routePath.startsWith('/') ? '' : '/'}${routePath}`;

  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (options.cookie) {
    headers.set('cookie', options.cookie);
  }
  if (options.ip) {
    headers.set('x-forwarded-for', options.ip);
  }
  if (options.sameOrigin) {
    const parsed = new URL(url);
    headers.set('origin', parsed.origin);
    headers.set('sec-fetch-site', 'same-origin');
  }
  if (Object.hasOwn(options, 'origin')) {
    if (options.origin === null) {
      headers.set('origin', 'null');
    } else if (options.origin === undefined) {
      headers.delete('origin');
    } else {
      headers.set('origin', options.origin);
    }
  }
  if (Object.hasOwn(options, 'referer')) {
    if (options.referer === undefined || options.referer === null) {
      headers.delete('referer');
    } else {
      headers.set('referer', options.referer);
    }
  }
  if (Object.hasOwn(options, 'secFetchSite')) {
    if (options.secFetchSite === undefined || options.secFetchSite === null) {
      headers.delete('sec-fetch-site');
    } else {
      headers.set('sec-fetch-site', options.secFetchSite);
    }
  }

  let bodyPayload = undefined;
  if (options.body !== undefined) {
    if (typeof options.body === 'string') {
      bodyPayload = options.body;
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/json');
      }
    } else {
      bodyPayload = JSON.stringify(options.body);
      if (!headers.has('content-type')) {
        headers.set('content-type', 'application/json');
      }
    }
  }

  const res = await fetch(url, {
    method,
    headers,
    body: bodyPayload,
    redirect: options.redirect ?? 'manual',
    signal: options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  return {
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    setCookies: parseSetCookies(res.headers),
    text,
    json,
  };
}

/**
 * Performs a same-origin admin login and returns parsed session cookie + response.
 */
export async function loginAsAdmin(baseUrl, opts = {}) {
  const password = opts.password ?? getTestAdminPassword(opts);
  const email = opts.email ?? 'admin@digitalhome.local';
  const ip = opts.ip ?? '198.51.100.10';

  const response = await request(baseUrl, '/api/admin/auth/login', {
    method: 'POST',
    sameOrigin: true,
    ip,
    body: { email, password },
  });

  const setCookie = response.setCookies.find((c) => c.name === 'dh_admin_session') || null;
  const token = setCookie?.value || '';
  const cookiePair = setCookie ? `${setCookie.name}=${setCookie.value}` : '';

  return {
    cookieHeader: cookiePair,
    cookiePair,
    token,
    setCookie,
    response,
    json: response.json,
  };
}

export function toBase64Url(input) {
  return Buffer.from(input).toString('base64url');
}

export function fromBase64Url(b64u) {
  return Buffer.from(b64u, 'base64url').toString('utf8');
}

/**
 * Mints a session token in the format of backend/lib/session-token.ts: each kind has its own key.
 */
export function mintSessionToken(payloadObj, secret, kind = 'admin') {
  const payloadB64 = toBase64Url(JSON.stringify({ ...payloadObj, kind }));
  const key = crypto.createHmac('sha256', secret).update(`dh-session:${kind}:v2`).digest();
  const sigB64 = crypto
    .createHmac('sha256', key)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

export function decodeSessionToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) {
    return { parts, payloadB64: parts[0] || '', sigB64: parts[1] || '', payloadJson: null };
  }
  let payloadJson = null;
  try {
    payloadJson = JSON.parse(fromBase64Url(parts[0]));
  } catch {
    payloadJson = null;
  }
  return {
    parts,
    payloadB64: parts[0],
    sigB64: parts[1],
    payloadJson,
  };
}
