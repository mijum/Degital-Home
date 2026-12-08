import { z } from 'zod';

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const STRICT_HEX_6_REGEX = /^#[0-9a-fA-F]{6}$/;
export const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
export const TAILWIND_GRADIENT_REGEX =
  /^(?:from|via|to)-[a-z0-9-]+(?:\/\d{1,3})?(?:\s+(?:from|via|to)-[a-z0-9-]+(?:\/\d{1,3})?){0,5}$/;
export const RGBA_COLOR_REGEX =
  /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;
export const PHONE_NUMBER_REGEX = /^\+?[0-9][0-9\s-]{5,24}$/;
export const ORDER_PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,22}$/;
export const TRX_ID_REGEX = /^[A-Za-z0-9_-]{6,40}$/;
export const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{1,80}$/;
export const SAFE_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SLUG_LENGTH = 90;
export const COUPON_CODE_REGEX = /^[A-Z0-9_-]{2,32}$/;
export const SAFE_RELATIVE_LINK_REGEX = /^\/[a-zA-Z0-9/_#?=&-]{0,200}$/;

export const FORBIDDEN_RECORD_IDS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export const FORBIDDEN_OBJECT_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

export function hasPrototypePollutionKeys(
  val: unknown,
  depth = 0
): boolean {
  if (depth > 12 || val === null || typeof val !== 'object') {
    return false;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i += 1) {
      if (hasPrototypePollutionKeys(val[i], depth + 1)) {
        return true;
      }
    }
    return false;
  }
  const proto = Object.getPrototypeOf(val);
  if (proto !== null && proto !== Object.prototype) {
    return true;
  }
  const keys = Object.keys(val as Record<string, unknown>);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (FORBIDDEN_OBJECT_KEYS.has(key)) {
      return true;
    }
    if (
      hasPrototypePollutionKeys(
        (val as Record<string, unknown>)[key],
        depth + 1
      )
    ) {
      return true;
    }
  }
  // Also check non-enumerable own __proto__ defined via Object.defineProperty / JSON.parse
  if (Object.prototype.hasOwnProperty.call(val, '__proto__')) {
    return true;
  }
  return false;
}

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) {
    return false;
  }
  const proto = Object.getPrototypeOf(val);
  return proto === null || proto === Object.prototype;
}

export function stripPrototypePollutionKeys<T = unknown>(
  val: T,
  depth = 0
): T {
  if (depth > 12 || val === null || typeof val !== 'object') {
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) =>
      stripPrototypePollutionKeys(item, depth + 1)
    ) as unknown as T;
  }
  const proto = Object.getPrototypeOf(val);
  if (proto !== null && proto !== Object.prototype) {
    return val;
  }
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(val as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) {
      continue;
    }
    clean[key] = stripPrototypePollutionKeys(
      (val as Record<string, unknown>)[key],
      depth + 1
    );
  }
  return clean as T;
}

export function assertNoPrototypePollution<T extends z.ZodType>(
  schema: T,
  objectError = 'Payload must be a JSON object.'
) {
  return z.preprocess((raw, ctx) => {
    if (!isPlainObject(raw)) {
      ctx.addIssue({
        code: 'custom',
        message: objectError,
      });
      return z.NEVER;
    }
    return stripPrototypePollutionKeys(raw);
  }, schema);
}

export function isSafeRecordId(id: string): boolean {
  return SAFE_ID_REGEX.test(id) && !FORBIDDEN_RECORD_IDS.has(id.toLowerCase());
}

export const recordIdSchema = z
  .string({ message: 'Invalid record ID.' })
  .trim()
  .refine((val) => !FORBIDDEN_RECORD_IDS.has(val.toLowerCase()), {
    message: 'Record ID uses a reserved keyword.',
  })
  .refine((val) => SAFE_ID_REGEX.test(val), {
    message:
      'Record ID must be 1–80 alphanumeric, underscore, or hyphen characters.',
  });

export function sanitizePlainText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/<\s*\/?\s*script\b[^>]*>/gi, '')
    .trim()
    .slice(0, maxLength);
}

export function safeString(
  fieldLabel: string,
  maxLength: number,
  options?: { required?: boolean }
) {
  const required = options?.required ?? true;
  return z
    .string({ message: `${fieldLabel} must be a string.` })
    .superRefine((val, ctx) => {
      if (/<\s*script\b|javascript\s*:/i.test(val)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${fieldLabel} contains disallowed script content.`,
        });
      }
    })
    .transform((val) => sanitizePlainText(val, maxLength + 1))
    .superRefine((trimmed, ctx) => {
      if (required && !trimmed) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${fieldLabel} is required.`,
        });
      } else if (trimmed.length > maxLength) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${fieldLabel} must not exceed ${maxLength} characters.`,
        });
      }
    });
}

export const strictHex6Schema = z
  .string()
  .trim()
  .regex(STRICT_HEX_6_REGEX, 'Must be a strict #RRGGBB hex color.')
  .transform((val) => val.toUpperCase());

export const hexColorSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR_REGEX, 'Must be a valid hex color (e.g. #4F46E5).');

export const rgbaColorSchema = z
  .string()
  .trim()
  .regex(RGBA_COLOR_REGEX, 'Must be a valid rgb()/rgba() color.');

export const tailwindGradientSchema = z
  .string()
  .trim()
  .regex(
    TAILWIND_GRADIENT_REGEX,
    'Must contain valid Tailwind gradient classes.'
  );

export const slugSchema = z
  .string({ message: 'Product slug is required.' })
  .trim()
  .toLowerCase()
  .min(1, 'Product slug is required.')
  .max(
    MAX_SLUG_LENGTH,
    'Product slug must contain only lowercase alphanumeric characters and single hyphens.'
  )
  .regex(
    SAFE_SLUG_REGEX,
    'Product slug must contain only lowercase alphanumeric characters and single hyphens.'
  );

export const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_NUMBER_REGEX, 'Must be a valid phone number.');

export const orderPhoneSchema = z
  .string()
  .trim()
  .regex(ORDER_PHONE_REGEX, 'Valid WhatsApp number is required.');

export const trxIdSchema = z
  .string()
  .trim()
  .regex(TRX_ID_REGEX, 'Valid transaction reference ID is required.');

export function isValidHex6(value: unknown): value is string {
  return typeof value === 'string' && STRICT_HEX_6_REGEX.test(value.trim());
}

export type SafeParseLike<T> =
  | { success: true; data: T }
  | { success: false; error: { issues: ReadonlyArray<{ message: string }> } };

export function toValidationResult<T>(
  parsed: SafeParseLike<T>
): ValidationResult<T> {
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }
  const first = parsed.error.issues[0];
  return {
    ok: false,
    error: first?.message || 'Validation failed.',
  };
}
