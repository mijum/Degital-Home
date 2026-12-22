import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed session tokens: `base64url(payload).base64url(hmac)`.
 *
 * Admin and customer sessions must never be interchangeable. Each kind has its own key, derived from
 * the session secret, and names its kind inside the payload. A customer's token used as an admin
 * cookie fails both checks. `customer-link` is an opened email link that the visitor has not confirmed
 * yet, which signs nobody in.
 */
export type SessionKind = 'admin' | 'customer' | 'customer-link';

function sessionKey(kind: SessionKind, secret: string): Buffer {
  return createHmac('sha256', secret).update(`dh-session:${kind}:v2`).digest();
}

function sign(kind: SessionKind, encodedPayload: string, secret: string): Buffer {
  return createHmac('sha256', sessionKey(kind, secret)).update(encodedPayload).digest();
}

export function sealSessionToken(kind: SessionKind, payload: object, secret: string): string {
  const encoded = Buffer.from(JSON.stringify({ ...payload, kind }), 'utf8').toString('base64url');
  return `${encoded}.${sign(kind, encoded, secret).toString('base64url')}`;
}

/** The payload of a token of exactly this kind, or null. Expiry and claims are the caller's job. */
export function openSessionToken(
  kind: SessionKind,
  token: string,
  secret: string
): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const expected = sign(kind, parts[0], secret);
  const actual = Buffer.from(parts[1], 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
    return (payload as Record<string, unknown>).kind === kind
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
