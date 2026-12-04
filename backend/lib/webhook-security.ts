import { createHmac, timingSafeEqual } from 'node:crypto';

export const WEBHOOK_SIGNATURE_HEADER = 'x-signature-256';
export const WEBHOOK_TIMESTAMP_HEADER = 'x-webhook-timestamp';
const DEFAULT_TOLERANCE_SECONDS = 300; // 5-minute anti-replay window

export interface VerifyWebhookParams {
  rawBody: string | Buffer;
  signatureHeader: string | null | undefined;
  timestampHeader: string | null | undefined;
  secret: string;
  toleranceSeconds?: number;
  nowMs?: number;
}

export type WebhookVerificationResult =
  | { ok: true; timestampSeconds: number }
  | { ok: false; error: string };

export function signWebhookPayload(
  rawBody: string | Buffer,
  secret: string,
  timestampSeconds = Math.floor(Date.now() / 1000)
): { signature: string; timestamp: string } {
  if (!secret || secret.trim().length < 16) {
    throw new Error('Webhook signing secret must be at least 16 characters.');
  }
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const canonical = `${timestampSeconds}.${bodyStr}`;
  const digest = createHmac('sha256', secret)
    .update(canonical, 'utf8')
    .digest('hex');

  return {
    signature: `sha256=${digest}`,
    timestamp: String(timestampSeconds),
  };
}

export function verifyWebhookSignature(
  params: VerifyWebhookParams
): WebhookVerificationResult {
  const {
    rawBody,
    signatureHeader,
    timestampHeader,
    secret,
    toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
    nowMs = Date.now(),
  } = params;

  if (!secret || secret.trim().length < 16) {
    return { ok: false, error: 'Webhook secret is not configured securely.' };
  }

  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return { ok: false, error: 'Missing X-Signature-256 header.' };
  }

  if (!timestampHeader || typeof timestampHeader !== 'string') {
    return { ok: false, error: 'Missing X-Webhook-Timestamp header.' };
  }

  const tsTrimmed = timestampHeader.trim();
  if (!/^\d{9,12}$/.test(tsTrimmed)) {
    return { ok: false, error: 'Malformed webhook timestamp header.' };
  }

  const timestampSeconds = Number.parseInt(tsTrimmed, 10);
  const nowSeconds = Math.floor(nowMs / 1000);
  const drift = Math.abs(nowSeconds - timestampSeconds);
  if (!Number.isFinite(drift) || drift > toleranceSeconds) {
    return {
      ok: false,
      error: 'Webhook timestamp is outside the allowed replay window.',
    };
  }

  const normalizedSig = signatureHeader.trim();
  const hexMatch = /^(?:sha256=)?([0-9a-fA-F]{64})$/.exec(normalizedSig);
  if (!hexMatch) {
    return { ok: false, error: 'Malformed X-Signature-256 header format.' };
  }

  const providedBytes = Buffer.from(hexMatch[1].toLowerCase(), 'hex');
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const canonical = `${timestampSeconds}.${bodyStr}`;
  const expectedBytes = createHmac('sha256', secret)
    .update(canonical, 'utf8')
    .digest();

  if (
    providedBytes.length !== expectedBytes.length ||
    !timingSafeEqual(providedBytes, expectedBytes)
  ) {
    return { ok: false, error: 'Invalid webhook HMAC-SHA256 signature.' };
  }

  return { ok: true, timestampSeconds };
}

export async function verifyIncomingWebhookRequest(
  request: Request,
  secret: string,
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS
): Promise<
  | { ok: true; rawBody: string; timestampSeconds: number }
  | { ok: false; error: string }
> {
  const signatureHeader = request.headers.get(WEBHOOK_SIGNATURE_HEADER);
  const timestampHeader = request.headers.get(WEBHOOK_TIMESTAMP_HEADER);
  const rawBody = await request.text();

  const check = verifyWebhookSignature({
    rawBody,
    signatureHeader,
    timestampHeader,
    secret,
    toleranceSeconds,
  });

  if (!check.ok) {
    return check;
  }

  return {
    ok: true,
    rawBody,
    timestampSeconds: check.timestampSeconds,
  };
}
