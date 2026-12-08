import { z } from 'zod';
import { isSafeExternalHttpsUrl } from '../ssrf';
import { SAFE_RELATIVE_LINK_REGEX } from './primitives';

const SAFE_LOCAL_UPLOAD_REGEX =
  /^\/(?:api\/uploads|brands|products)\/[A-Za-z0-9._-]{1,120}$/;

export function isSafeHttpsUrl(
  raw: unknown,
  maxLength = 500
): raw is string {
  return isSafeExternalHttpsUrl(raw, maxLength);
}

export function isSafeProductMediaUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^(?:javascript|data|vbscript|file|blob):/i.test(trimmed)) return false;
  if (trimmed.includes('..') || trimmed.includes('\\')) return false;
  if (SAFE_LOCAL_UPLOAD_REGEX.test(trimmed)) return true;
  return isSafeHttpsUrl(trimmed, 500);
}

export function sanitizeHttpsUrl(raw: unknown, fallback: string): string {
  if (isSafeHttpsUrl(raw)) {
    return raw.trim();
  }
  return isSafeHttpsUrl(fallback) ? fallback.trim() : 'https://digitalhome.bd';
}

export function sanitizeAnnouncementLink(
  raw: unknown,
  fallback = '/products'
): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (SAFE_RELATIVE_LINK_REGEX.test(trimmed)) return trimmed;
  if (isSafeHttpsUrl(trimmed, 300)) return trimmed;
  return fallback;
}

export const safeHttpsUrlSchema = z
  .string()
  .trim()
  .refine((val) => isSafeHttpsUrl(val), {
    message: 'Must be a valid https:// URL.',
  });

export const safeProductMediaUrlSchema = z
  .string()
  .trim()
  .refine((val) => isSafeProductMediaUrl(val), {
    message:
      'Must be an uploaded image path, safe data image, or valid https:// URL.',
  });
