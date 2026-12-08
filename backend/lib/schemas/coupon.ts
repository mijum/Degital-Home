import { z } from 'zod';
import {
  COUPON_CODE_REGEX,
  isPlainObject,
  isSafeRecordId,
  recordIdSchema,
  stripPrototypePollutionKeys,
  toValidationResult,
  type ValidationResult,
} from './primitives';

export const discountTypeSchema = z.enum(['percent', 'fixed_bdt']);

export const couponSchema = z.object({
  id: z.string(),
  code: z.string(),
  discount_type: discountTypeSchema,
  discount_value: z.number(),
  min_order_bdt: z.number(),
  expires_at: z.string().optional(),
  max_uses: z.number().int().positive().optional(),
  used_count: z.number().int().min(0).optional(),
  is_active: z.boolean(),
  created_at: z.string(),
});

export type Coupon = z.infer<typeof couponSchema>;

export function sanitizeCoupon(raw: unknown): Coupon | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) {
    return null;
  }
  const id = raw.id.trim();
  const codeRaw =
    typeof raw.code === 'string' ? raw.code.trim().toUpperCase() : '';
  if (!COUPON_CODE_REGEX.test(codeRaw)) return null;
  const discount_type =
    raw.discount_type === 'fixed_bdt' ? 'fixed_bdt' : 'percent';
  const rawVal = raw.discount_value;
  if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal < 1) {
    return null;
  }
  const discount_value =
    discount_type === 'percent'
      ? Math.min(90, Math.round(rawVal))
      : Math.min(100_000, Math.round(rawVal));
  const min_order_bdt =
    typeof raw.min_order_bdt === 'number' &&
    Number.isFinite(raw.min_order_bdt) &&
    raw.min_order_bdt >= 0
      ? Math.min(1_000_000, Math.round(raw.min_order_bdt))
      : 0;
  const expires_at =
    typeof raw.expires_at === 'string' && raw.expires_at.trim()
      ? raw.expires_at.trim().slice(0, 40)
      : undefined;
  const max_uses =
    typeof raw.max_uses === 'number' &&
    Number.isInteger(raw.max_uses) &&
    raw.max_uses > 0
      ? Math.min(1_000_000, raw.max_uses)
      : undefined;
  const used_count =
    typeof raw.used_count === 'number' &&
    Number.isInteger(raw.used_count) &&
    raw.used_count >= 0
      ? raw.used_count
      : undefined;
  const is_active = typeof raw.is_active === 'boolean' ? raw.is_active : true;
  const created_at =
    typeof raw.created_at === 'string' && raw.created_at.trim()
      ? raw.created_at.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    id,
    code: codeRaw,
    discount_type,
    discount_value,
    min_order_bdt,
    ...(expires_at ? { expires_at } : {}),
    ...(max_uses !== undefined ? { max_uses } : {}),
    ...(used_count !== undefined ? { used_count } : {}),
    is_active,
    created_at,
  };
}

export function validateCouponInput(
  rawInput: unknown
): ValidationResult<Coupon> {
  if (!isPlainObject(rawInput)) {
    return { ok: false, error: 'Coupon payload must be a JSON object.' };
  }
  const raw = stripPrototypePollutionKeys(rawInput);
  let id = `cpn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = toValidationResult(recordIdSchema.safeParse(raw.id));
    if (!idCheck.ok) return idCheck;
    id = idCheck.data;
  }

  const schema = z
    .object({
      code: z
        .string({
          message:
            'Coupon code must be 2–32 uppercase letters, numbers, hyphens, or underscores.',
        })
        .trim()
        .toUpperCase()
        .regex(
          COUPON_CODE_REGEX,
          'Coupon code must be 2–32 uppercase letters, numbers, hyphens, or underscores.'
        ),
      discount_type: discountTypeSchema.refine(() => true, {
        message: 'Invalid discount_type.',
      }),
      discount_value: z
        .number({ message: 'discount_value must be a positive number.' })
        .finite('discount_value must be a positive number.')
        .min(1, 'discount_value must be a positive number.'),
      min_order_bdt: z
        .number({
          message: 'min_order_bdt must be between 0 and 1,000,000.',
        })
        .finite('min_order_bdt must be between 0 and 1,000,000.')
        .min(0, 'min_order_bdt must be between 0 and 1,000,000.')
        .max(1_000_000, 'min_order_bdt must be between 0 and 1,000,000.')
        .default(0),
      expires_at: z.string().optional(),
      max_uses: z
        .union([
          z
            .number({ message: 'max_uses must be a positive integer.' })
            .int('max_uses must be a positive integer.')
            .min(1, 'max_uses must be a positive integer.')
            .max(1_000_000, 'max_uses must be at most 1,000,000.'),
          z.null(),
        ])
        .optional(),
      used_count: z
        .number({ message: 'used_count must be a non-negative integer.' })
        .int('used_count must be a non-negative integer.')
        .min(0)
        .optional(),
      is_active: z
        .boolean({ message: 'is_active must be a boolean.' })
        .optional(),
      created_at: z.string().optional(),
    })
    .superRefine((val, ctx) => {
      if (val.discount_type === 'percent' && val.discount_value > 90) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Percentage discount cannot exceed 90%.',
        });
      }
      if (val.discount_type === 'fixed_bdt' && val.discount_value > 100_000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Fixed discount cannot exceed 100,000 BDT.',
        });
      }
    });

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === 'discount_type') {
      return { ok: false, error: 'Invalid discount_type.' };
    }
    return { ok: false, error: issue?.message || 'Invalid coupon payload.' };
  }

  const d = parsed.data;
  const expiresAt =
    typeof d.expires_at === 'string' && d.expires_at.trim()
      ? d.expires_at.trim().slice(0, 40)
      : undefined;

  return {
    ok: true,
    data: {
      id,
      code: d.code,
      discount_type: d.discount_type,
      discount_value: Math.round(d.discount_value),
      min_order_bdt: Math.round(d.min_order_bdt),
      ...(expiresAt ? { expires_at: expiresAt } : {}),
      ...(typeof d.max_uses === 'number' ? { max_uses: d.max_uses } : {}),
      ...(typeof d.used_count === 'number' ? { used_count: d.used_count } : {}),
      is_active: d.is_active ?? true,
      created_at:
        typeof d.created_at === 'string' && d.created_at.trim()
          ? d.created_at.trim().slice(0, 64)
          : new Date().toISOString(),
    },
  };
}
