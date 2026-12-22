import 'server-only';
import { verifyTurnstileToken } from '@backend/lib/turnstile';

/**
 * Cloudflare Turnstile on public forms. On when both keys are set: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
 * (shown in the form) and `TURNSTILE_SECRET_KEY` (server only). With neither, forms work without it.
 * With only the secret key, every check fails: a half-finished setup must not look protected.
 */
export function isBotCheckConfigured(): boolean {
  return Boolean(
    process.env.TURNSTILE_SECRET_KEY?.trim() || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  );
}

export async function passesBotCheck(token: unknown): Promise<boolean> {
  if (!isBotCheckConfigured()) return true;
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secretKey) return false;
  return (await verifyTurnstileToken({ token, secretKey })).ok;
}
