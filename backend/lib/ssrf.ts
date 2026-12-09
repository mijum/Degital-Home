import { lookup as dnsLookupNative } from 'node:dns/promises';
import { isIP } from 'node:net';

export class SsrfBlockedError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
    this.code = code;
  }
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'broadcasthost',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
  'kubernetes.default',
  'kubernetes.default.svc',
]);

const BLOCKED_HOST_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.home.arpa',
  '.lan',
  '.corp',
  '.localdomain',
];

function isPrivateOrReservedIpv4Octets(
  a: number,
  b: number,
  c: number,
  d: number
): boolean {
  if (
    [a, b, c, d].some(
      (n) => !Number.isInteger(n) || n < 0 || n > 255
    )
  ) {
    return true;
  }
  // 0.0.0.0/8 ("this" network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC 1918 private)
  if (a === 10) return true;
  // 100.64.0.0/10 (Carrier-grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-local + cloud metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC 1918 private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 & 192.0.2.0/24 (IETF / TEST-NET-1)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  // 192.168.0.0/16 (RFC 1918 private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (Benchmarking) & 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) {
    return true;
  }
  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved / Broadcast)
  if (a >= 224) return true;

  return false;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const nums = parts.map((p) =>
    /^(?:0|[1-9]\d{0,2})$/.test(p) ? Number(p) : Number.NaN
  );
  if (nums.some((n) => Number.isNaN(n))) return true;
  return isPrivateOrReservedIpv4Octets(nums[0], nums[1], nums[2], nums[3]);
}

function isPrivateOrReservedIpv6(rawHost: string): boolean {
  const unwrapped = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  // Zone index (e.g. fe80::1%eth0)
  if (unwrapped.includes('%')) return true;

  if (unwrapped === '::' || unwrapped === '::1') return true;
  if (/^(?:0+:){7}0*[01]$/.test(unwrapped)) return true;

  // IPv4-mapped or IPv4-compatible IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:0001)
  if (unwrapped.startsWith('::ffff:') || unwrapped.startsWith('0:0:0:0:0:ffff:')) {
    const tail = unwrapped.split(':').slice(-2);
    if (tail.length === 1 || unwrapped.includes('.')) {
      const dotPart = unwrapped.slice(unwrapped.lastIndexOf(':') + 1);
      return isPrivateOrReservedIpv4(dotPart);
    }
    const hi = Number.parseInt(tail[0], 16);
    const lo = Number.parseInt(tail[1], 16);
    if (Number.isNaN(hi) || Number.isNaN(lo)) return true;
    return isPrivateOrReservedIpv4Octets(
      (hi >> 8) & 0xff,
      hi & 0xff,
      (lo >> 8) & 0xff,
      lo & 0xff
    );
  }

  // Unique local fc00::/7 (fc.. or fd..)
  if (/^f[cd][0-9a-f]{0,2}:/.test(unwrapped)) return true;
  // Link-local fe80::/10 (fe8., fe9., fea., feb.)
  if (/^fe[89ab][0-9a-f]?:/.test(unwrapped)) return true;
  // Multicast ff00::/8
  if (unwrapped.startsWith('ff')) return true;
  // Documentation 2001:db8::/32
  if (unwrapped.startsWith('2001:db8:') || unwrapped.startsWith('2001:0db8:')) {
    return true;
  }

  return false;
}

export function isBlockedOrPrivateHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return true;

  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return true;
  }

  // Bracketed IPv6 literal from URL.hostname
  if (host.startsWith('[') || host.includes(':')) {
    return isPrivateOrReservedIpv6(host);
  }

  // Reject single-label hostnames (no public TLD) and integer/hex/octal IP encodings
  if (!host.includes('.')) return true;
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) return true;
  if (
    host
      .split('.')
      .every((label) => /^(?:0x[0-9a-f]+|0\d+|\d+)$/i.test(label))
  ) {
    // Pure numeric labels -> must be canonical dotted decimal IPv4 and public
    if (isIP(host) !== 4) return true;
    return isPrivateOrReservedIpv4(host);
  }

  const ipVersion = isIP(host);
  if (ipVersion === 4) return isPrivateOrReservedIpv4(host);
  if (ipVersion === 6) return isPrivateOrReservedIpv6(host);

  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const trimmed = ip.trim().replace(/^\[|\]$/g, '');
  const ipVersion = isIP(trimmed);
  if (ipVersion === 4) return isPrivateOrReservedIpv4(trimmed);
  if (ipVersion === 6) return isPrivateOrReservedIpv6(trimmed);
  return true;
}

export interface SafeUrlOptions {
  maxLength?: number;
  allowHttp?: boolean;
}

export function isSafeExternalHttpsUrl(
  raw: unknown,
  maxLengthOrOptions: number | SafeUrlOptions = 500
): raw is string {
  if (typeof raw !== 'string') return false;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return false;

  const opts: SafeUrlOptions =
    typeof maxLengthOrOptions === 'number'
      ? { maxLength: maxLengthOrOptions }
      : maxLengthOrOptions ?? {};

  const trimmed = raw.trim();
  const limit =
    typeof opts.maxLength === 'number' &&
    Number.isFinite(opts.maxLength) &&
    opts.maxLength > 0
      ? opts.maxLength
      : 500;
  if (!trimmed || trimmed.length > limit) return false;

  try {
    const parsed = new URL(trimmed);
    const allowedProtocol = opts.allowHttp
      ? parsed.protocol === 'https:' || parsed.protocol === 'http:'
      : parsed.protocol === 'https:';
    if (!allowedProtocol) return false;
    if (!parsed.hostname || parsed.hostname.includes('..')) return false;
    if (parsed.username || parsed.password) return false;
    if (
      parsed.port !== '' &&
      parsed.port !== '443' &&
      !(opts.allowHttp && parsed.port === '80')
    ) {
      return false;
    }
    if (isBlockedOrPrivateHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export interface SafeFetchOptions extends RequestInit {
  allowedHosts?: string[];
  allowHttp?: boolean;
  maxRedirects?: number;
  timeoutMs?: number;
  dnsLookup?: (
    hostname: string
  ) => Promise<Array<{ address: string; family: number }>>;
  fetchImpl?: typeof fetch;
}

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

export async function safeFetch(
  inputUrl: string,
  options: SafeFetchOptions = {}
): Promise<Response> {
  const {
    allowedHosts,
    allowHttp = false,
    maxRedirects = 5,
    timeoutMs = 8000,
    dnsLookup = async (hostname: string) =>
      dnsLookupNative(hostname, { all: true }),
    fetchImpl = globalThis.fetch,
    headers: initialHeaders,
    ...fetchRest
  } = options;

  let currentUrl = inputUrl;
  let currentHeaders = new Headers(initialHeaders);

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (!isSafeExternalHttpsUrl(currentUrl, { allowHttp })) {
      throw new SsrfBlockedError(
        'SSRF_BLOCKED_URL',
        `Blocked unsafe URL: ${currentUrl}`
      );
    }

    const parsed = new URL(currentUrl);
    if (
      Array.isArray(allowedHosts) &&
      allowedHosts.length > 0 &&
      !allowedHosts.some((h) => h.toLowerCase() === parsed.hostname.toLowerCase())
    ) {
      throw new SsrfBlockedError(
        'SSRF_HOST_NOT_ALLOWED',
        `Host not in allowlist: ${parsed.hostname}`
      );
    }

    if (isIP(parsed.hostname) === 0) {
      // Pre-flight DNS resolution + connect-time re-resolution to mitigate DNS rebinding
      for (let pass = 0; pass < 2; pass += 1) {
        const records = await dnsLookup(parsed.hostname);
        if (!Array.isArray(records) || records.length === 0) {
          throw new SsrfBlockedError(
            'SSRF_DNS_BLOCKED_IP',
            `DNS resolution returned no records for ${parsed.hostname}`
          );
        }
        for (const rec of records) {
          if (isBlockedIpAddress(rec.address)) {
            throw new SsrfBlockedError(
              'SSRF_DNS_BLOCKED_IP',
              `DNS resolved to blocked IP ${rec.address}`
            );
          }
        }
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(currentUrl, {
        ...fetchRest,
        headers: currentHeaders,
        redirect: 'manual',
        signal: options.signal ?? controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!REDIRECT_STATUS_CODES.has(response.status)) {
      return response;
    }

    const location = response.headers.get('location');
    if (!location) {
      return response;
    }

    if (hop === maxRedirects) {
      throw new SsrfBlockedError(
        'SSRF_TOO_MANY_REDIRECTS',
        `Exceeded maximum redirects (${maxRedirects})`
      );
    }

    const nextParsed = new URL(location, parsed);
    if (nextParsed.host !== parsed.host) {
      const stripped = new Headers(currentHeaders);
      stripped.delete('authorization');
      stripped.delete('cookie');
      currentHeaders = stripped;
    }
    currentUrl = nextParsed.toString();
  }

  throw new SsrfBlockedError(
    'SSRF_TOO_MANY_REDIRECTS',
    `Exceeded maximum redirects (${maxRedirects})`
  );
}
