import { z } from 'zod';
import { couponSchema } from './coupon';
import { orderSchema } from './order';
import {
  isPlainObject,
  isSafeRecordId,
  MAX_SLUG_LENGTH,
  recordIdSchema,
  SAFE_SLUG_REGEX,
  safeString,
  stripPrototypePollutionKeys,
  TAILWIND_GRADIENT_REGEX,
  toValidationResult,
  type ValidationResult,
} from './primitives';
import { productSchema } from './product';
import { siteSettingsSchema } from './settings';

export const reviewSchema = z.object({
  id: z.string(),
  customer_name: z.string(),
  initials: z.string(),
  city: z.string(),
  rating: z.union([z.literal(5), z.literal(4)]),
  plan_tag: z.string(),
  product_slug: z.string(),
  comment: z.string(),
  verified: z.boolean(),
  avatar_gradient: z.string(),
  created_at: z.string(),
});

export const faqItemSchema = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string(),
  sort_order: z.number(),
  is_active: z.boolean(),
});

export const cmsSnapshotSchema = z.object({
  site_settings: siteSettingsSchema,
  products: z.array(productSchema),
  orders: z.array(orderSchema),
  reviews: z.array(reviewSchema),
  faqs: z.array(faqItemSchema),
  coupons: z.array(couponSchema).optional(),
});

export type Review = z.infer<typeof reviewSchema>;
export type FaqItem = z.infer<typeof faqItemSchema>;
export type CmsSnapshot = z.infer<typeof cmsSnapshotSchema>;

export function validateReviewInput(
  rawInput: unknown
): ValidationResult<Review> {
  if (!isPlainObject(rawInput)) {
    return { ok: false, error: 'Review payload must be a JSON object.' };
  }
  const raw = stripPrototypePollutionKeys(rawInput);

  let id = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = toValidationResult(recordIdSchema.safeParse(raw.id));
    if (!idCheck.ok) return idCheck;
    id = idCheck.data;
  }

  const schema = z.object({
    customer_name: safeString('Customer name', 80),
    comment: safeString('Review comment', 1000),
    rating: z
      .union([z.literal(4), z.literal(5)], {
        message: 'Review rating must be numeric 4 or 5.',
      })
      .default(5),
    city: safeString('City', 60, { required: false }).nullable().optional(),
    plan_tag: safeString('Plan tag', 100, { required: false })
      .nullable()
      .optional(),
    product_slug: safeString('Product slug', 90, { required: false })
      .nullable()
      .optional(),
    avatar_gradient: safeString('Avatar gradient', 80, { required: false })
      .nullable()
      .optional(),
    initials: safeString('Initials', 4, { required: false })
      .nullable()
      .optional(),
    verified: z
      .boolean({ message: 'verified must be a boolean.' })
      .optional(),
    created_at: z.string().optional(),
  });

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid review payload.',
    };
  }

  const d = parsed.data;
  const normalizedProductSlug = (d.product_slug ?? 'netflix-premium').toLowerCase();
  if (normalizedProductSlug && !SAFE_SLUG_REGEX.test(normalizedProductSlug)) {
    return {
      ok: false,
      error:
        'Product slug must contain only lowercase alphanumeric characters and single hyphens.',
    };
  }

  const avatarGradient =
    d.avatar_gradient || 'from-indigo-500 to-violet-600';
  if (d.avatar_gradient && !TAILWIND_GRADIENT_REGEX.test(d.avatar_gradient)) {
    return {
      ok: false,
      error: 'Avatar gradient must contain valid Tailwind gradient classes.',
    };
  }

  const parts = d.customer_name.split(/\s+/).filter(Boolean);
  const computedInitials =
    d.initials ||
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') ||
    'DH';

  let createdAt = new Date().toISOString();
  if (typeof d.created_at === 'string' && d.created_at.trim()) {
    const parsedTime = Date.parse(d.created_at);
    if (!Number.isNaN(parsedTime)) {
      createdAt = new Date(parsedTime).toISOString();
    }
  }

  return {
    ok: true,
    data: {
      id,
      customer_name: d.customer_name,
      initials: computedInitials.slice(0, 3),
      city: d.city || 'Dhaka',
      rating: d.rating,
      plan_tag: d.plan_tag || 'Digital Home Subscriber',
      product_slug: normalizedProductSlug || 'netflix-premium',
      comment: d.comment,
      verified: d.verified ?? true,
      avatar_gradient: avatarGradient,
      created_at: createdAt,
    },
  };
}

export function sanitizeReview(raw: unknown): Review | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) {
    return null;
  }
  const id = raw.id.trim();
  if (typeof raw.customer_name !== 'string' || !raw.customer_name.trim()) {
    return null;
  }
  if (typeof raw.comment !== 'string' || !raw.comment.trim()) {
    return null;
  }
  const customer_name = raw.customer_name.trim().slice(0, 80);
  const comment = raw.comment.trim().slice(0, 1000);
  const parts = customer_name.split(/\s+/).filter(Boolean);
  const initials =
    typeof raw.initials === 'string' && raw.initials.trim()
      ? raw.initials.trim().slice(0, 3)
      : parts
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? '')
          .join('') || 'DH';
  const city =
    typeof raw.city === 'string' && raw.city.trim()
      ? raw.city.trim().slice(0, 60)
      : 'Dhaka';
  const rating: 4 | 5 = raw.rating === 4 ? 4 : 5;
  const plan_tag =
    typeof raw.plan_tag === 'string' && raw.plan_tag.trim()
      ? raw.plan_tag.trim().slice(0, 100)
      : 'Digital Home Subscriber';
  const slugCandidate =
    typeof raw.product_slug === 'string'
      ? raw.product_slug.trim().toLowerCase()
      : '';
  const product_slug =
    slugCandidate &&
    slugCandidate.length <= MAX_SLUG_LENGTH &&
    SAFE_SLUG_REGEX.test(slugCandidate)
      ? slugCandidate
      : 'netflix-premium';
  const verified = typeof raw.verified === 'boolean' ? raw.verified : true;
  const gradCandidate =
    typeof raw.avatar_gradient === 'string' ? raw.avatar_gradient.trim() : '';
  const avatar_gradient =
    gradCandidate && TAILWIND_GRADIENT_REGEX.test(gradCandidate)
      ? gradCandidate.slice(0, 80)
      : 'from-indigo-500 to-violet-600';
  const created_at =
    typeof raw.created_at === 'string' && raw.created_at.trim()
      ? raw.created_at.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    id,
    customer_name,
    initials,
    city,
    rating,
    plan_tag,
    product_slug,
    comment,
    verified,
    avatar_gradient,
    created_at,
  };
}

export function stripReview(raw: unknown): Review {
  const sanitized = sanitizeReview(raw);
  if (sanitized) return sanitized;

  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && isSafeRecordId(obj.id.trim())
      ? obj.id.trim()
      : `rev_${Date.now()}`;
  const customer_name =
    typeof obj.customer_name === 'string' && obj.customer_name.trim()
      ? obj.customer_name.trim().slice(0, 80)
      : 'Verified Subscriber';
  const parts = customer_name.split(/\s+/).filter(Boolean);
  const initials =
    typeof obj.initials === 'string' && obj.initials.trim()
      ? obj.initials.trim().slice(0, 3)
      : parts
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? '')
          .join('') || 'DH';
  const city =
    typeof obj.city === 'string' && obj.city.trim()
      ? obj.city.trim().slice(0, 60)
      : 'Dhaka';
  const rating: 4 | 5 = obj.rating === 4 ? 4 : 5;
  const plan_tag =
    typeof obj.plan_tag === 'string' && obj.plan_tag.trim()
      ? obj.plan_tag.trim().slice(0, 100)
      : 'Digital Home Subscriber';
  const slugCandidate =
    typeof obj.product_slug === 'string'
      ? obj.product_slug.trim().toLowerCase()
      : '';
  const product_slug =
    slugCandidate &&
    slugCandidate.length <= MAX_SLUG_LENGTH &&
    SAFE_SLUG_REGEX.test(slugCandidate)
      ? slugCandidate
      : 'netflix-premium';
  const comment =
    typeof obj.comment === 'string' && obj.comment.trim()
      ? obj.comment.trim().slice(0, 1000)
      : '';
  const verified = typeof obj.verified === 'boolean' ? obj.verified : true;
  const gradCandidate =
    typeof obj.avatar_gradient === 'string' ? obj.avatar_gradient.trim() : '';
  const avatar_gradient =
    gradCandidate && TAILWIND_GRADIENT_REGEX.test(gradCandidate)
      ? gradCandidate.slice(0, 80)
      : 'from-indigo-500 to-violet-600';
  const created_at =
    typeof obj.created_at === 'string' && obj.created_at.trim()
      ? obj.created_at.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    id,
    customer_name,
    initials,
    city,
    rating,
    plan_tag,
    product_slug,
    comment,
    verified,
    avatar_gradient,
    created_at,
  };
}

export function validateFaqInput(
  rawInput: unknown
): ValidationResult<FaqItem> {
  if (!isPlainObject(rawInput)) {
    return { ok: false, error: 'FAQ payload must be a JSON object.' };
  }
  const raw = stripPrototypePollutionKeys(rawInput);

  let id = `faq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = toValidationResult(recordIdSchema.safeParse(raw.id));
    if (!idCheck.ok) return idCheck;
    id = idCheck.data;
  }

  const schema = z.object({
    question: safeString('FAQ question', 300),
    answer: safeString('FAQ answer', 2000),
    sort_order: z
      .number({
        message: 'FAQ sort_order must be an integer between 1 and 1000.',
      })
      .finite('FAQ sort_order must be an integer between 1 and 1000.')
      .int('FAQ sort_order must be an integer between 1 and 1000.')
      .min(1, 'FAQ sort_order must be an integer between 1 and 1000.')
      .max(1000, 'FAQ sort_order must be an integer between 1 and 1000.')
      .default(1),
    is_active: z
      .boolean({ message: 'FAQ is_active must be a boolean.' })
      .default(true),
  });

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid FAQ payload.',
    };
  }

  return {
    ok: true,
    data: {
      id,
      question: parsed.data.question,
      answer: parsed.data.answer,
      sort_order: parsed.data.sort_order,
      is_active: parsed.data.is_active,
    },
  };
}

export function sanitizeFaq(raw: unknown): FaqItem | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) {
    return null;
  }
  if (typeof raw.question !== 'string' || !raw.question.trim()) {
    return null;
  }
  if (typeof raw.answer !== 'string' || !raw.answer.trim()) {
    return null;
  }
  const sort_order =
    typeof raw.sort_order === 'number' &&
    Number.isFinite(raw.sort_order) &&
    raw.sort_order >= 1
      ? Math.min(1000, Math.round(raw.sort_order))
      : 1;
  const is_active = typeof raw.is_active === 'boolean' ? raw.is_active : true;

  return {
    id: raw.id.trim(),
    question: raw.question.trim().slice(0, 300),
    answer: raw.answer.trim().slice(0, 2000),
    sort_order,
    is_active,
  };
}

export function stripFaq(raw: unknown): FaqItem {
  const sanitized = sanitizeFaq(raw);
  if (sanitized) return sanitized;

  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && isSafeRecordId(obj.id.trim())
      ? obj.id.trim()
      : `faq_${Date.now()}`;
  const question =
    typeof obj.question === 'string' ? obj.question.trim().slice(0, 300) : '';
  const answer =
    typeof obj.answer === 'string' ? obj.answer.trim().slice(0, 2000) : '';
  const sort_order =
    typeof obj.sort_order === 'number' &&
    Number.isFinite(obj.sort_order) &&
    obj.sort_order >= 1
      ? Math.min(1000, Math.round(obj.sort_order))
      : 1;
  const is_active = typeof obj.is_active === 'boolean' ? obj.is_active : true;

  return {
    id,
    question,
    answer,
    sort_order,
    is_active,
  };
}
