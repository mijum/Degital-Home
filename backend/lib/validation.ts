import {
  BUILTIN_THEMES,
  DEFAULT_THEME_ID,
  STRICT_HEX_6_REGEX,
} from '@/lib/themes';
import { isSafeExternalHttpsUrl } from './ssrf';
import type {
  AccessTierCopy,
  BrandIconKey,
  CartItem,
  Coupon,
  DeliveryType,
  FaqItem,
  HowItWorksStepCopy,
  Order,
  OrderStatus,
  PaymentMethod,
  PlanVariant,
  Product,
  ProductCategory,
  Review,
  SiteSettings,
  StorefrontThemeBaseMode,
  StorefrontThemeGlassIntensity,
  StorefrontThemePreset,
  WhyChooseCardCopy,
} from '@/types/store';

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

const BRAND_ICON_KEYS = new Set<BrandIconKey>([
  'netflix',
  'crunchyroll',
  'prime',
  'chatgpt',
  'claude',
  'gemini',
  'spotify',
]);

const PRODUCT_CATEGORIES = new Set<ProductCategory>([
  'Streaming',
  'AI & Productivity',
  'Music & Audio',
]);

const DELIVERY_TYPES = new Set<DeliveryType>([
  'Shared Profile',
  'Private Account',
  'Personal Invite',
  'Family Slot',
]);

const STOCK_STATUSES = new Set<'in_stock' | 'low_stock'>([
  'in_stock',
  'low_stock',
]);

const ORDER_STATUSES = new Set<OrderStatus>([
  'pending',
  'delivered',
  'cancelled',
]);

const PAYMENT_METHODS = new Set<PaymentMethod>(['bkash', 'nagad']);

const SAFE_ID_REGEX = /^[A-Za-z0-9_-]{1,80}$/;
const FORBIDDEN_RECORD_IDS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);
const SAFE_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 90;
const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const TAILWIND_GRADIENT_REGEX =
  /^(?:from|via|to)-[a-z0-9-]+(?:\/\d{1,3})?(?:\s+(?:from|via|to)-[a-z0-9-]+(?:\/\d{1,3})?){0,5}$/;
const RGBA_COLOR_REGEX =
  /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;
const PHONE_NUMBER_REGEX = /^\+?[0-9][0-9\s-]{5,24}$/;

function isSafeRecordId(id: string): boolean {
  return SAFE_ID_REGEX.test(id) && !FORBIDDEN_RECORD_IDS.has(id.toLowerCase());
}

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) {
    return false;
  }
  const proto = Object.getPrototypeOf(val);
  return proto === null || proto === Object.prototype;
}

export function validateRecordId(id: unknown): ValidationResult<string> {
  if (typeof id !== 'string') {
    return { ok: false, error: 'Invalid record ID.' };
  }
  const trimmed = id.trim();
  if (FORBIDDEN_RECORD_IDS.has(trimmed.toLowerCase())) {
    return { ok: false, error: 'Record ID uses a reserved keyword.' };
  }
  if (!SAFE_ID_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'Record ID must be 1–80 alphanumeric, underscore, or hyphen characters.',
    };
  }
  return { ok: true, data: trimmed };
}

export function isSafeHttpsUrl(
  raw: unknown,
  maxLength = 500
): raw is string {
  return isSafeExternalHttpsUrl(raw, maxLength);
}

const SAFE_LOCAL_UPLOAD_REGEX =
  /^\/(?:api\/uploads|brands|products)\/[A-Za-z0-9._-]{1,120}$/;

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

export function sanitizePlainText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/<\s*\/?\s*script\b[^>]*>/gi, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeHttpsUrl(raw: unknown, fallback: string): string {
  if (isSafeHttpsUrl(raw)) {
    return raw.trim();
  }
  return isSafeHttpsUrl(fallback) ? fallback.trim() : 'https://digitalhome.bd';
}

function validateNonEmptyString(
  val: unknown,
  fieldLabel: string,
  maxLength: number
): ValidationResult<string> {
  if (typeof val !== 'string') {
    return { ok: false, error: `${fieldLabel} must be a string.` };
  }
  if (/<\s*script\b|javascript\s*:/i.test(val)) {
    return {
      ok: false,
      error: `${fieldLabel} contains disallowed script content.`,
    };
  }
  const trimmed = sanitizePlainText(val, maxLength + 1);
  if (!trimmed) {
    return { ok: false, error: `${fieldLabel} is required.` };
  }
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      error: `${fieldLabel} must not exceed ${maxLength} characters.`,
    };
  }
  return { ok: true, data: trimmed };
}

function validateOptionalString(
  val: unknown,
  fieldLabel: string,
  maxLength: number,
  defaultValue = ''
): ValidationResult<string> {
  if (val === undefined || val === null) {
    return { ok: true, data: defaultValue };
  }
  if (typeof val !== 'string') {
    return { ok: false, error: `${fieldLabel} must be a string.` };
  }
  if (/<\s*script\b|javascript\s*:/i.test(val)) {
    return {
      ok: false,
      error: `${fieldLabel} contains disallowed script content.`,
    };
  }
  const trimmed = sanitizePlainText(val, maxLength + 1);
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      error: `${fieldLabel} must not exceed ${maxLength} characters.`,
    };
  }
  return { ok: true, data: trimmed };
}

function validatePositivePriceBdt(
  val: unknown,
  fieldLabel: string
): ValidationResult<number> {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return { ok: false, error: `${fieldLabel} must be a finite number.` };
  }
  if (val <= 0 || val > 10_000_000) {
    return {
      ok: false,
      error: `${fieldLabel} must be greater than 0 and at most 10,000,000 BDT.`,
    };
  }
  return { ok: true, data: Math.round(val) };
}

function sanitizeAccessTierCopy(raw: unknown): AccessTierCopy | undefined {
  if (!isPlainObject(raw)) return undefined;
  const description =
    typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim().slice(0, 1000)
      : undefined;
  const devices =
    typeof raw.devices === 'string' && raw.devices.trim()
      ? raw.devices.trim().slice(0, 140)
      : undefined;
  const delivery_note =
    typeof raw.delivery_note === 'string' && raw.delivery_note.trim()
      ? raw.delivery_note.trim().slice(0, 400)
      : undefined;
  const features = Array.isArray(raw.features)
    ? raw.features
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        .slice(0, 15)
        .map((f) => f.trim().slice(0, 200))
    : undefined;

  if (
    !description &&
    !devices &&
    !delivery_note &&
    (!features || features.length === 0)
  ) {
    return undefined;
  }

  return {
    ...(description ? { description } : {}),
    ...(features && features.length > 0 ? { features } : {}),
    ...(devices ? { devices } : {}),
    ...(delivery_note ? { delivery_note } : {}),
  };
}

export function validatePlanVariantInput(
  raw: unknown,
  productId: string,
  idx: number
): ValidationResult<PlanVariant> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Variant #${idx + 1} must be an object.` };
  }

  let variantId = `var_${productId}_${idx + 1}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = validateRecordId(raw.id);
    if (!idCheck.ok) {
      return { ok: false, error: `Variant #${idx + 1}: ${idCheck.error}` };
    }
    variantId = idCheck.data;
  }

  const labelCheck = validateNonEmptyString(
    raw.label,
    `Variant #${idx + 1} label`,
    80
  );
  if (!labelCheck.ok) return labelCheck;

  const duration = raw.duration_months;
  if (
    typeof duration !== 'number' ||
    !Number.isFinite(duration) ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 120
  ) {
    return {
      ok: false,
      error: `Variant #${idx + 1} duration_months must be an integer between 1 and 120.`,
    };
  }

  const priceCheck = validatePositivePriceBdt(
    raw.price_bdt,
    `Variant #${idx + 1} price_bdt`
  );
  if (!priceCheck.ok) return priceCheck;

  let originalPrice: number | undefined;
  if (raw.original_price_bdt !== undefined && raw.original_price_bdt !== null) {
    const origCheck = validatePositivePriceBdt(
      raw.original_price_bdt,
      `Variant #${idx + 1} original_price_bdt`
    );
    if (!origCheck.ok) return origCheck;
    originalPrice = origCheck.data;
  }

  const deliveryType = raw.delivery_type;
  if (
    typeof deliveryType !== 'string' ||
    !DELIVERY_TYPES.has(deliveryType as DeliveryType)
  ) {
    return {
      ok: false,
      error: `Variant #${idx + 1} has an invalid delivery_type.`,
    };
  }

  const badgeCheck = validateOptionalString(
    raw.badge,
    `Variant #${idx + 1} badge`,
    40
  );
  if (!badgeCheck.ok) return badgeCheck;

  if (raw.is_default !== undefined && typeof raw.is_default !== 'boolean') {
    return {
      ok: false,
      error: `Variant #${idx + 1} is_default must be a boolean.`,
    };
  }

  const cleanVariant: PlanVariant = {
    id: variantId,
    product_id: productId,
    label: labelCheck.data,
    duration_months: duration,
    price_bdt: priceCheck.data,
    ...(originalPrice !== undefined ? { original_price_bdt: originalPrice } : {}),
    delivery_type: deliveryType as DeliveryType,
    ...(badgeCheck.data ? { badge: badgeCheck.data } : {}),
    ...(raw.is_default !== undefined ? { is_default: raw.is_default } : {}),
  };

  return { ok: true, data: cleanVariant };
}

export function validateProductInput(raw: unknown): ValidationResult<Product> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Product payload must be a JSON object.' };
  }

  let id = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = validateRecordId(raw.id);
    if (!idCheck.ok) return idCheck;
    id = idCheck.data;
  }

  const nameCheck = validateNonEmptyString(raw.name, 'Product name', 120);
  if (!nameCheck.ok) return nameCheck;

  if (typeof raw.slug !== 'string' || !raw.slug.trim()) {
    return { ok: false, error: 'Product slug is required.' };
  }
  const slug = raw.slug.trim().toLowerCase();
  if (slug.length > MAX_SLUG_LENGTH || !SAFE_SLUG_REGEX.test(slug)) {
    return {
      ok: false,
      error:
        'Product slug must contain only lowercase alphanumeric characters and single hyphens.',
    };
  }

  const shortNameCheck = validateOptionalString(
    raw.short_name,
    'Short name',
    60,
    nameCheck.data.slice(0, 60)
  );
  if (!shortNameCheck.ok) return shortNameCheck;
  const shortName = shortNameCheck.data || nameCheck.data.slice(0, 60);

  const category = raw.category ?? 'Streaming';
  if (
    typeof category !== 'string' ||
    !PRODUCT_CATEGORIES.has(category as ProductCategory)
  ) {
    return { ok: false, error: 'Invalid product category.' };
  }

  const iconKey = raw.icon_key ?? 'netflix';
  if (
    typeof iconKey !== 'string' ||
    !BRAND_ICON_KEYS.has(iconKey as BrandIconKey)
  ) {
    return { ok: false, error: 'Invalid product icon_key.' };
  }

  const stockStatus = raw.stock_status ?? 'in_stock';
  if (
    typeof stockStatus !== 'string' ||
    !STOCK_STATUSES.has(stockStatus as 'in_stock' | 'low_stock')
  ) {
    return { ok: false, error: 'Invalid stock_status.' };
  }

  const taglineCheck = validateOptionalString(raw.tagline, 'Tagline', 240, '');
  if (!taglineCheck.ok) return taglineCheck;

  const descCheck = validateOptionalString(
    raw.description,
    'Description',
    2000,
    ''
  );
  if (!descCheck.ok) return descCheck;

  const cycleCheck = validateOptionalString(
    raw.billing_cycle_label,
    'Billing cycle label',
    20,
    '/mo'
  );
  if (!cycleCheck.ok) return cycleCheck;

  const colorCheck = validateOptionalString(
    raw.brand_color,
    'Brand color',
    40,
    '#4F46E5'
  );
  if (!colorCheck.ok) return colorCheck;
  if (colorCheck.data && !HEX_COLOR_REGEX.test(colorCheck.data)) {
    return {
      ok: false,
      error: 'Brand color must be a valid hex color (e.g. #4F46E5).',
    };
  }

  const gradCheck = validateOptionalString(
    raw.brand_gradient,
    'Brand gradient',
    120,
    'from-indigo-500 via-violet-600 to-purple-700'
  );
  if (!gradCheck.ok) return gradCheck;
  if (gradCheck.data && !TAILWIND_GRADIENT_REGEX.test(gradCheck.data)) {
    return {
      ok: false,
      error: 'Brand gradient must contain valid Tailwind gradient classes.',
    };
  }

  const glowCheck = validateOptionalString(
    raw.glow_color,
    'Glow color',
    80,
    'rgba(79, 70, 229, 0.32)'
  );
  if (!glowCheck.ok) return glowCheck;
  if (glowCheck.data && !RGBA_COLOR_REGEX.test(glowCheck.data)) {
    return {
      ok: false,
      error: 'Glow color must be a valid rgb()/rgba() color.',
    };
  }

  const badgeCheck = validateOptionalString(raw.badge, 'Badge', 40, '');
  if (!badgeCheck.ok) return badgeCheck;

  let iconUrl: string | undefined;
  if (raw.icon_url !== undefined && raw.icon_url !== null && String(raw.icon_url).trim() !== '') {
    if (!isSafeProductMediaUrl(raw.icon_url)) {
      return {
        ok: false,
        error: 'Product icon_url must be an uploaded image path, safe data image, or HTTPS URL.',
      };
    }
    iconUrl = String(raw.icon_url).trim();
  }

  let thumbnailUrl: string | undefined;
  if (
    raw.thumbnail_url !== undefined &&
    raw.thumbnail_url !== null &&
    String(raw.thumbnail_url).trim() !== ''
  ) {
    if (!isSafeProductMediaUrl(raw.thumbnail_url)) {
      return {
        ok: false,
        error: 'Product thumbnail_url must be an uploaded image path, safe data image, or HTTPS URL.',
      };
    }
    thumbnailUrl = String(raw.thumbnail_url).trim();
  }

  const features: string[] = [];
  if (raw.features !== undefined) {
    if (!Array.isArray(raw.features) || raw.features.length > 25) {
      return {
        ok: false,
        error: 'Product features must be an array of at most 25 items.',
      };
    }
    for (const item of raw.features) {
      if (typeof item !== 'string') {
        return { ok: false, error: 'Each product feature must be a string.' };
      }
      const trimmed = item.trim();
      if (trimmed.length > 200) {
        return {
          ok: false,
          error: 'Each product feature must not exceed 200 characters.',
        };
      }
      if (trimmed) features.push(trimmed);
    }
  }

  if (!Array.isArray(raw.variants) || raw.variants.length === 0) {
    return {
      ok: false,
      error: 'Product must have at least one duration variant.',
    };
  }
  if (raw.variants.length > 20) {
    return {
      ok: false,
      error: 'Product cannot have more than 20 variants.',
    };
  }

  const variants: PlanVariant[] = [];
  for (let i = 0; i < raw.variants.length; i++) {
    const vRes = validatePlanVariantInput(raw.variants[i], id, i);
    if (!vRes.ok) return vRes;
    variants.push(vRes.data);
  }

  if (raw.starting_price_bdt !== undefined) {
    const startPriceCheck = validatePositivePriceBdt(
      raw.starting_price_bdt,
      'starting_price_bdt'
    );
    if (!startPriceCheck.ok) return startPriceCheck;
  }

  const computedStartingPrice = Math.min(...variants.map((v) => v.price_bdt));

  if (raw.is_featured !== undefined && typeof raw.is_featured !== 'boolean') {
    return { ok: false, error: 'is_featured must be a boolean.' };
  }
  if (raw.is_active !== undefined && typeof raw.is_active !== 'boolean') {
    return { ok: false, error: 'is_active must be a boolean.' };
  }

  const sharedCopy = sanitizeAccessTierCopy(raw.shared_copy);
  const privateCopy = sanitizeAccessTierCopy(raw.private_copy);
  const sortOrder =
    typeof raw.sort_order === 'number' &&
    Number.isFinite(raw.sort_order) &&
    raw.sort_order >= 0
      ? Math.min(10_000, Math.round(raw.sort_order))
      : undefined;

  const cleanProduct: Product = {
    id,
    slug,
    name: nameCheck.data,
    short_name: shortName,
    category: category as ProductCategory,
    tagline: taglineCheck.data,
    description: descCheck.data,
    starting_price_bdt: computedStartingPrice,
    billing_cycle_label: cycleCheck.data || '/mo',
    brand_color: colorCheck.data || '#4F46E5',
    brand_gradient:
      gradCheck.data || 'from-indigo-500 via-violet-600 to-purple-700',
    glow_color: glowCheck.data || 'rgba(79, 70, 229, 0.32)',
    icon_key: iconKey as BrandIconKey,
    ...(iconUrl ? { icon_url: iconUrl } : {}),
    ...(thumbnailUrl ? { thumbnail_url: thumbnailUrl } : {}),
    ...(badgeCheck.data ? { badge: badgeCheck.data } : {}),
    features,
    variants,
    ...(sharedCopy ? { shared_copy: sharedCopy } : {}),
    ...(privateCopy ? { private_copy: privateCopy } : {}),
    ...(sortOrder !== undefined ? { sort_order: sortOrder } : {}),
    is_featured: raw.is_featured ?? true,
    is_active: raw.is_active ?? true,
    stock_status: stockStatus as 'in_stock' | 'low_stock',
  };

  return { ok: true, data: cleanProduct };
}

export function validateProductPatchInput(
  existing: Product,
  rawPatch: unknown
): ValidationResult<Product> {
  if (!isPlainObject(rawPatch)) {
    return { ok: false, error: 'Product patch must be a JSON object.' };
  }

  if (rawPatch.starting_price_bdt !== undefined) {
    const priceCheck = validatePositivePriceBdt(
      rawPatch.starting_price_bdt,
      'starting_price_bdt'
    );
    if (!priceCheck.ok) return priceCheck;
  }

  const merged: Record<string, unknown> = {
    ...existing,
    ...rawPatch,
    id: existing.id,
  };

  return validateProductInput(merged);
}

export function validateOrderStatusInput(
  raw: unknown
): ValidationResult<OrderStatus> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const status = raw.status;
  if (
    typeof status !== 'string' ||
    !ORDER_STATUSES.has(status as OrderStatus)
  ) {
    return { ok: false, error: 'Invalid order status.' };
  }
  return { ok: true, data: status as OrderStatus };
}

export function validateReviewInput(raw: unknown): ValidationResult<Review> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Review payload must be a JSON object.' };
  }

  let id = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = validateRecordId(raw.id);
    if (!idCheck.ok) return idCheck;
    id = idCheck.data;
  }

  const nameCheck = validateNonEmptyString(
    raw.customer_name,
    'Customer name',
    80
  );
  if (!nameCheck.ok) return nameCheck;

  const commentCheck = validateNonEmptyString(
    raw.comment,
    'Review comment',
    1000
  );
  if (!commentCheck.ok) return commentCheck;

  const rating = raw.rating === undefined ? 5 : raw.rating;
  if (typeof rating !== 'number' || (rating !== 4 && rating !== 5)) {
    return { ok: false, error: 'Review rating must be numeric 4 or 5.' };
  }

  const cityCheck = validateOptionalString(raw.city, 'City', 60, 'Dhaka');
  if (!cityCheck.ok) return cityCheck;

  const planTagCheck = validateOptionalString(
    raw.plan_tag,
    'Plan tag',
    100,
    'Digital Home Subscriber'
  );
  if (!planTagCheck.ok) return planTagCheck;

  const slugCheck = validateOptionalString(
    raw.product_slug,
    'Product slug',
    90,
    'netflix-premium'
  );
  if (!slugCheck.ok) return slugCheck;
  const normalizedProductSlug = slugCheck.data.toLowerCase();
  if (
    normalizedProductSlug &&
    !SAFE_SLUG_REGEX.test(normalizedProductSlug)
  ) {
    return {
      ok: false,
      error:
        'Product slug must contain only lowercase alphanumeric characters and single hyphens.',
    };
  }

  const gradCheck = validateOptionalString(
    raw.avatar_gradient,
    'Avatar gradient',
    80,
    'from-indigo-500 to-violet-600'
  );
  if (!gradCheck.ok) return gradCheck;
  if (gradCheck.data && !TAILWIND_GRADIENT_REGEX.test(gradCheck.data)) {
    return {
      ok: false,
      error: 'Avatar gradient must contain valid Tailwind gradient classes.',
    };
  }

  const initialsCheck = validateOptionalString(
    raw.initials,
    'Initials',
    4,
    ''
  );
  if (!initialsCheck.ok) return initialsCheck;

  if (raw.verified !== undefined && typeof raw.verified !== 'boolean') {
    return { ok: false, error: 'verified must be a boolean.' };
  }

  const parts = nameCheck.data.split(/\s+/).filter(Boolean);
  const computedInitials =
    initialsCheck.data ||
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') ||
    'DH';

  let createdAt = new Date().toISOString();
  if (typeof raw.created_at === 'string' && raw.created_at.trim()) {
    const parsedTime = Date.parse(raw.created_at);
    if (!Number.isNaN(parsedTime)) {
      createdAt = new Date(parsedTime).toISOString();
    }
  }

  const cleanReview: Review = {
    id,
    customer_name: nameCheck.data,
    initials: computedInitials.slice(0, 3),
    city: cityCheck.data || 'Dhaka',
    rating,
    plan_tag: planTagCheck.data || 'Digital Home Subscriber',
    product_slug: normalizedProductSlug || 'netflix-premium',
    comment: commentCheck.data,
    verified: raw.verified ?? true,
    avatar_gradient: gradCheck.data || 'from-indigo-500 to-violet-600',
    created_at: createdAt,
  };

  return { ok: true, data: cleanReview };
}

export function validateFaqInput(raw: unknown): ValidationResult<FaqItem> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'FAQ payload must be a JSON object.' };
  }

  let id = `faq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = validateRecordId(raw.id);
    if (!idCheck.ok) return idCheck;
    id = idCheck.data;
  }

  const questionCheck = validateNonEmptyString(
    raw.question,
    'FAQ question',
    300
  );
  if (!questionCheck.ok) return questionCheck;

  const answerCheck = validateNonEmptyString(raw.answer, 'FAQ answer', 2000);
  if (!answerCheck.ok) return answerCheck;

  let sortOrder = 1;
  if (raw.sort_order !== undefined) {
    if (
      typeof raw.sort_order !== 'number' ||
      !Number.isFinite(raw.sort_order) ||
      !Number.isInteger(raw.sort_order) ||
      raw.sort_order < 1 ||
      raw.sort_order > 1000
    ) {
      return {
        ok: false,
        error: 'FAQ sort_order must be an integer between 1 and 1000.',
      };
    }
    sortOrder = raw.sort_order;
  }

  if (raw.is_active !== undefined && typeof raw.is_active !== 'boolean') {
    return { ok: false, error: 'FAQ is_active must be a boolean.' };
  }

  const cleanFaq: FaqItem = {
    id,
    question: questionCheck.data,
    answer: answerCheck.data,
    sort_order: sortOrder,
    is_active: raw.is_active ?? true,
  };

  return { ok: true, data: cleanFaq };
}

const COUPON_CODE_REGEX = /^[A-Z0-9_-]{2,32}$/;
const SAFE_RELATIVE_LINK_REGEX = /^\/[a-zA-Z0-9/_#?=&-]{0,200}$/;

function sanitizeAnnouncementLink(raw: unknown, fallback = '/products'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (SAFE_RELATIVE_LINK_REGEX.test(trimmed)) return trimmed;
  if (isSafeHttpsUrl(trimmed, 300)) return trimmed;
  return fallback;
}

function sanitizeWhyChooseCards(
  raw: unknown,
  fallback?: WhyChooseCardCopy[]
): WhyChooseCardCopy[] | undefined {
  if (!Array.isArray(raw)) return fallback;
  const cleaned: WhyChooseCardCopy[] = [];
  for (let i = 0; i < Math.min(raw.length, 6); i++) {
    const item = raw[i];
    if (!isPlainObject(item)) continue;
    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 80)
        : '';
    const description =
      typeof item.description === 'string' && item.description.trim()
        ? item.description.trim().slice(0, 260)
        : '';
    const badge =
      typeof item.badge === 'string' && item.badge.trim()
        ? item.badge.trim().slice(0, 60)
        : '';
    if (!title || !description) continue;
    const id =
      typeof item.id === 'string' && isSafeRecordId(item.id.trim())
        ? item.id.trim()
        : `card_${i + 1}`;
    cleaned.push({ id, title, description, badge: badge || 'Verified' });
  }
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeHowItWorksSteps(
  raw: unknown,
  fallback?: HowItWorksStepCopy[]
): HowItWorksStepCopy[] | undefined {
  if (!Array.isArray(raw)) return fallback;
  const cleaned: HowItWorksStepCopy[] = [];
  for (let i = 0; i < Math.min(raw.length, 6); i++) {
    const item = raw[i];
    if (!isPlainObject(item)) continue;
    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 80)
        : '';
    const description =
      typeof item.description === 'string' && item.description.trim()
        ? item.description.trim().slice(0, 300)
        : '';
    const badge =
      typeof item.badge === 'string' && item.badge.trim()
        ? item.badge.trim().slice(0, 60)
        : '';
    const step =
      typeof item.step === 'string' && item.step.trim()
        ? item.step.trim().slice(0, 10)
        : String(i + 1).padStart(2, '0');
    if (!title || !description) continue;
    cleaned.push({ step, title, description, badge: badge || 'Step' });
  }
  return cleaned.length > 0 ? cleaned : fallback;
}

export function validateSiteSettingsInput(
  raw: unknown,
  defaults: SiteSettings
): ValidationResult<SiteSettings> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Site settings payload must be a JSON object.' };
  }

  const headlineCheck = validateNonEmptyString(
    raw.hero_headline,
    'Hero headline',
    180
  );
  if (!headlineCheck.ok) return headlineCheck;

  const highlightCheck = validateOptionalString(
    raw.hero_highlight,
    'Hero highlight',
    120,
    defaults.hero_highlight
  );
  if (!highlightCheck.ok) return highlightCheck;

  const subtitleCheck = validateOptionalString(
    raw.hero_subtitle,
    'Hero subtitle',
    500,
    defaults.hero_subtitle
  );
  if (!subtitleCheck.ok) return subtitleCheck;

  const bkashCheck = validateOptionalString(
    raw.bkash_number,
    'bKash number',
    40,
    defaults.bkash_number
  );
  if (!bkashCheck.ok) return bkashCheck;
  if (bkashCheck.data && !PHONE_NUMBER_REGEX.test(bkashCheck.data)) {
    return { ok: false, error: 'bKash number must be a valid phone number.' };
  }

  const nagadCheck = validateOptionalString(
    raw.nagad_number,
    'Nagad number',
    40,
    defaults.nagad_number
  );
  if (!nagadCheck.ok) return nagadCheck;
  if (nagadCheck.data && !PHONE_NUMBER_REGEX.test(nagadCheck.data)) {
    return { ok: false, error: 'Nagad number must be a valid phone number.' };
  }

  const whatsappRaw =
    raw.whatsapp_url !== undefined ? raw.whatsapp_url : defaults.whatsapp_url;
  if (!isSafeHttpsUrl(whatsappRaw)) {
    return {
      ok: false,
      error: 'WhatsApp support URL must be a valid https:// URL.',
    };
  }

  const telegramRaw =
    raw.telegram_url !== undefined ? raw.telegram_url : defaults.telegram_url;
  if (!isSafeHttpsUrl(telegramRaw)) {
    return {
      ok: false,
      error: 'Telegram support URL must be a valid https:// URL.',
    };
  }

  const facebookRaw =
    raw.facebook_url !== undefined ? raw.facebook_url : defaults.facebook_url;
  if (!isSafeHttpsUrl(facebookRaw)) {
    return {
      ok: false,
      error: 'Facebook support URL must be a valid https:// URL.',
    };
  }

  if (
    raw.logo_url !== undefined &&
    raw.logo_url !== null &&
    String(raw.logo_url).trim() !== '' &&
    !isSafeProductMediaUrl(raw.logo_url)
  ) {
    return { ok: false, error: 'Logo URL must be a valid uploaded path or https:// URL.' };
  }

  if (
    raw.favicon_url !== undefined &&
    raw.favicon_url !== null &&
    String(raw.favicon_url).trim() !== '' &&
    !isSafeProductMediaUrl(raw.favicon_url)
  ) {
    return { ok: false, error: 'Favicon URL must be a valid uploaded path or https:// URL.' };
  }

  if (
    raw.announcement_link !== undefined &&
    raw.announcement_link !== null &&
    String(raw.announcement_link).trim() !== ''
  ) {
    const linkStr = String(raw.announcement_link).trim();
    if (!SAFE_RELATIVE_LINK_REGEX.test(linkStr) && !isSafeHttpsUrl(linkStr, 300)) {
      return {
        ok: false,
        error: 'Announcement link must be a relative /path or valid https:// URL.',
      };
    }
  }

  let validatedCustomThemes: StorefrontThemePreset[] = [];
  if (raw.customThemes !== undefined) {
    if (!Array.isArray(raw.customThemes)) {
      return {
        ok: false,
        error: 'customThemes must be an array of theme presets.',
      };
    }
    if (raw.customThemes.length > 24) {
      return {
        ok: false,
        error: 'At most 24 custom themes can be stored.',
      };
    }
    const seenIds = new Set<string>(BUILTIN_THEMES.map((t) => t.id));
    for (let i = 0; i < raw.customThemes.length; i += 1) {
      const check = validateThemePresetInput(raw.customThemes[i], i);
      if (!check.ok) return check;
      if (seenIds.has(check.data.id)) {
        return {
          ok: false,
          error: `Duplicate theme ID "${check.data.id}".`,
        };
      }
      seenIds.add(check.data.id);
      validatedCustomThemes.push(check.data);
    }
  } else if (Array.isArray(defaults.customThemes)) {
    validatedCustomThemes = defaults.customThemes;
  }

  let validatedActiveThemeId = defaults.activeThemeId ?? DEFAULT_THEME_ID;
  if (raw.activeThemeId !== undefined && raw.activeThemeId !== null) {
    const idCheck = validateRecordId(raw.activeThemeId);
    if (!idCheck.ok) {
      return { ok: false, error: `Active theme ID: ${idCheck.error}` };
    }
    const validIds = new Set([
      ...BUILTIN_THEMES.map((t) => t.id),
      ...validatedCustomThemes.map((t) => t.id),
    ]);
    if (!validIds.has(idCheck.data)) {
      return {
        ok: false,
        error: `Active theme "${idCheck.data}" does not exist.`,
      };
    }
    validatedActiveThemeId = idCheck.data;
  }

  const sanitized = sanitizeSiteSettings(
    {
      ...raw,
      hero_headline: headlineCheck.data,
      hero_highlight: highlightCheck.data || defaults.hero_highlight,
      hero_subtitle: subtitleCheck.data || defaults.hero_subtitle,
      bkash_number: bkashCheck.data || defaults.bkash_number,
      nagad_number: nagadCheck.data || defaults.nagad_number,
      whatsapp_url: whatsappRaw.trim(),
      telegram_url: telegramRaw.trim(),
      facebook_url: facebookRaw.trim(),
      activeThemeId: validatedActiveThemeId,
      customThemes: validatedCustomThemes,
    },
    defaults
  );

  return { ok: true, data: sanitized };
}

function validateThemePresetInput(
  raw: unknown,
  idx: number
): ValidationResult<StorefrontThemePreset> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `Theme #${idx + 1} must be an object.` };
  }
  const idCheck = validateRecordId(raw.id);
  if (!idCheck.ok) {
    return { ok: false, error: `Theme #${idx + 1}: ${idCheck.error}` };
  }
  const nameCheck = validateNonEmptyString(
    raw.name,
    `Theme #${idx + 1} name`,
    60
  );
  if (!nameCheck.ok) return nameCheck;

  if (raw.baseMode !== 'light' && raw.baseMode !== 'dark') {
    return {
      ok: false,
      error: `Theme "${nameCheck.data}" baseMode must be "light" or "dark".`,
    };
  }

  if (
    typeof raw.primaryColor !== 'string' ||
    !STRICT_HEX_6_REGEX.test(raw.primaryColor.trim())
  ) {
    return {
      ok: false,
      error: `Theme "${nameCheck.data}" primaryColor must be a strict #RRGGBB hex color.`,
    };
  }

  if (
    typeof raw.secondaryColor !== 'string' ||
    !STRICT_HEX_6_REGEX.test(raw.secondaryColor.trim())
  ) {
    return {
      ok: false,
      error: `Theme "${nameCheck.data}" secondaryColor must be a strict #RRGGBB hex color.`,
    };
  }

  if (!Array.isArray(raw.auroraColors) || raw.auroraColors.length !== 3) {
    return {
      ok: false,
      error: `Theme "${nameCheck.data}" auroraColors must contain exactly 3 #RRGGBB hex colors.`,
    };
  }

  const auroraTuple: string[] = [];
  for (let a = 0; a < 3; a += 1) {
    const color = raw.auroraColors[a];
    if (typeof color !== 'string' || !STRICT_HEX_6_REGEX.test(color.trim())) {
      return {
        ok: false,
        error: `Theme "${nameCheck.data}" aurora color #${a + 1} must be a strict #RRGGBB hex color.`,
      };
    }
    auroraTuple.push(color.trim().toUpperCase());
  }

  if (
    raw.glassIntensity !== 'subtle' &&
    raw.glassIntensity !== 'balanced' &&
    raw.glassIntensity !== 'deep'
  ) {
    return {
      ok: false,
      error: `Theme "${nameCheck.data}" glassIntensity must be "subtle", "balanced", or "deep".`,
    };
  }

  return {
    ok: true,
    data: {
      id: idCheck.data,
      name: nameCheck.data,
      baseMode: raw.baseMode,
      primaryColor: raw.primaryColor.trim().toUpperCase(),
      secondaryColor: raw.secondaryColor.trim().toUpperCase(),
      auroraColors: [auroraTuple[0], auroraTuple[1], auroraTuple[2]],
      glassIntensity: raw.glassIntensity,
      isBuiltin: false,
    },
  };
}

function sanitizeThemePreset(raw: unknown): StorefrontThemePreset | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  const baseMode: StorefrontThemeBaseMode =
    raw.baseMode === 'dark' ? 'dark' : 'light';
  const glassIntensity: StorefrontThemeGlassIntensity =
    raw.glassIntensity === 'subtle' || raw.glassIntensity === 'deep'
      ? raw.glassIntensity
      : 'balanced';
  if (
    typeof raw.primaryColor !== 'string' ||
    !STRICT_HEX_6_REGEX.test(raw.primaryColor.trim()) ||
    typeof raw.secondaryColor !== 'string' ||
    !STRICT_HEX_6_REGEX.test(raw.secondaryColor.trim()) ||
    !Array.isArray(raw.auroraColors) ||
    raw.auroraColors.length !== 3 ||
    !raw.auroraColors.every(
      (c): c is string =>
        typeof c === 'string' && STRICT_HEX_6_REGEX.test(c.trim())
    )
  ) {
    return null;
  }

  return {
    id: raw.id.trim(),
    name: raw.name.trim().slice(0, 60),
    baseMode,
    primaryColor: raw.primaryColor.trim().toUpperCase(),
    secondaryColor: raw.secondaryColor.trim().toUpperCase(),
    auroraColors: [
      raw.auroraColors[0].trim().toUpperCase(),
      raw.auroraColors[1].trim().toUpperCase(),
      raw.auroraColors[2].trim().toUpperCase(),
    ],
    glassIntensity,
    isBuiltin: false,
  };
}

export function sanitizeSiteSettings(
  raw: unknown,
  defaults: SiteSettings
): SiteSettings {
  if (!isPlainObject(raw)) return { ...defaults, id: 'default' };
  const bkashCandidate =
    typeof raw.bkash_number === 'string' ? raw.bkash_number.trim() : '';
  const nagadCandidate =
    typeof raw.nagad_number === 'string' ? raw.nagad_number.trim() : '';
  const defaultTheme =
    raw.default_theme === 'light' ||
    raw.default_theme === 'dark' ||
    raw.default_theme === 'system'
      ? raw.default_theme
      : (defaults.default_theme ?? 'system');

  const logoUrl = isSafeProductMediaUrl(raw.logo_url)
    ? raw.logo_url.trim()
    : undefined;
  const faviconUrl = isSafeProductMediaUrl(raw.favicon_url)
    ? raw.favicon_url.trim()
    : undefined;

  return {
    id: 'default',
    hero_headline:
      typeof raw.hero_headline === 'string' && raw.hero_headline.trim()
        ? raw.hero_headline.trim().slice(0, 180)
        : defaults.hero_headline,
    hero_highlight:
      typeof raw.hero_highlight === 'string' && raw.hero_highlight.trim()
        ? raw.hero_highlight.trim().slice(0, 120)
        : defaults.hero_highlight,
    hero_subtitle:
      typeof raw.hero_subtitle === 'string' && raw.hero_subtitle.trim()
        ? raw.hero_subtitle.trim().slice(0, 500)
        : defaults.hero_subtitle,
    bkash_number:
      bkashCandidate && PHONE_NUMBER_REGEX.test(bkashCandidate)
        ? bkashCandidate.slice(0, 40)
        : defaults.bkash_number,
    nagad_number:
      nagadCandidate && PHONE_NUMBER_REGEX.test(nagadCandidate)
        ? nagadCandidate.slice(0, 40)
        : defaults.nagad_number,
    whatsapp_url: sanitizeHttpsUrl(raw.whatsapp_url, defaults.whatsapp_url),
    telegram_url: sanitizeHttpsUrl(raw.telegram_url, defaults.telegram_url),
    facebook_url: sanitizeHttpsUrl(raw.facebook_url, defaults.facebook_url),
    site_name:
      typeof raw.site_name === 'string' && raw.site_name.trim()
        ? raw.site_name.trim().slice(0, 80)
        : (defaults.site_name ?? 'Digital Home'),
    site_tagline:
      typeof raw.site_tagline === 'string' && raw.site_tagline.trim()
        ? raw.site_tagline.trim().slice(0, 140)
        : (defaults.site_tagline ?? 'Instant Digital Subscriptions in Bangladesh'),
    ...(logoUrl ? { logo_url: logoUrl } : {}),
    ...(faviconUrl ? { favicon_url: faviconUrl } : {}),
    default_theme: defaultTheme,
    announcement_enabled:
      typeof raw.announcement_enabled === 'boolean'
        ? raw.announcement_enabled
        : Boolean(defaults.announcement_enabled),
    announcement_text:
      typeof raw.announcement_text === 'string'
        ? raw.announcement_text.trim().slice(0, 200)
        : (defaults.announcement_text ?? ''),
    announcement_link: sanitizeAnnouncementLink(
      raw.announcement_link,
      defaults.announcement_link ?? '/products'
    ),
    show_floating_support:
      typeof raw.show_floating_support === 'boolean'
        ? raw.show_floating_support
        : (defaults.show_floating_support ?? true),
    hero_badge_delivery:
      typeof raw.hero_badge_delivery === 'string' && raw.hero_badge_delivery.trim()
        ? raw.hero_badge_delivery.trim().slice(0, 80)
        : (defaults.hero_badge_delivery ?? 'Instant 2–10 Min Delivery'),
    hero_badge_payments:
      typeof raw.hero_badge_payments === 'string' && raw.hero_badge_payments.trim()
        ? raw.hero_badge_payments.trim().slice(0, 80)
        : (defaults.hero_badge_payments ?? 'bKash & Nagad Accepted'),
    hero_cta_primary:
      typeof raw.hero_cta_primary === 'string' && raw.hero_cta_primary.trim()
        ? raw.hero_cta_primary.trim().slice(0, 50)
        : (defaults.hero_cta_primary ?? 'Explore Plans'),
    hero_cta_secondary:
      typeof raw.hero_cta_secondary === 'string' && raw.hero_cta_secondary.trim()
        ? raw.hero_cta_secondary.trim().slice(0, 50)
        : (defaults.hero_cta_secondary ?? 'How It Works'),
    why_choose_cards: sanitizeWhyChooseCards(
      raw.why_choose_cards,
      defaults.why_choose_cards
    ),
    how_it_works_steps: sanitizeHowItWorksSteps(
      raw.how_it_works_steps,
      defaults.how_it_works_steps
    ),
    show_why_choose_us:
      typeof raw.show_why_choose_us === 'boolean'
        ? raw.show_why_choose_us
        : (defaults.show_why_choose_us ?? true),
    show_how_it_works:
      typeof raw.show_how_it_works === 'boolean'
        ? raw.show_how_it_works
        : (defaults.show_how_it_works ?? true),
    show_reviews:
      typeof raw.show_reviews === 'boolean'
        ? raw.show_reviews
        : (defaults.show_reviews ?? true),
    show_popular_strip:
      typeof raw.show_popular_strip === 'boolean'
        ? raw.show_popular_strip
        : (defaults.show_popular_strip ?? true),
    show_faq:
      typeof raw.show_faq === 'boolean'
        ? raw.show_faq
        : (defaults.show_faq ?? true),
    footer_about:
      typeof raw.footer_about === 'string' && raw.footer_about.trim()
        ? raw.footer_about.trim().slice(0, 400)
        : (defaults.footer_about ?? ''),
    footer_copyright:
      typeof raw.footer_copyright === 'string' && raw.footer_copyright.trim()
        ? raw.footer_copyright.trim().slice(0, 160)
        : (defaults.footer_copyright ?? ''),
    ...((): {
      activeThemeId: string;
      customThemes: StorefrontThemePreset[];
    } => {
      const customThemes = Array.isArray(raw.customThemes)
        ? raw.customThemes
            .map((t) => sanitizeThemePreset(t))
            .filter((t): t is StorefrontThemePreset => t !== null)
            .slice(0, 24)
        : (defaults.customThemes ?? []);
      const validIds = new Set([
        ...BUILTIN_THEMES.map((t) => t.id),
        ...customThemes.map((t) => t.id),
      ]);
      const requestedId =
        typeof raw.activeThemeId === 'string' ? raw.activeThemeId.trim() : '';
      const activeThemeId = validIds.has(requestedId)
        ? requestedId
        : (defaults.activeThemeId ?? DEFAULT_THEME_ID);
      return { activeThemeId, customThemes };
    })(),
  };
}

export function stripSiteSettings(
  raw: unknown,
  defaults: SiteSettings
): SiteSettings {
  return sanitizeSiteSettings(raw, defaults);
}

export function sanitizePlanVariant(
  raw: unknown,
  productId: string,
  idx = 0
): PlanVariant | null {
  if (!isPlainObject(raw)) return null;
  let id = `var_${productId}_${idx + 1}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) {
      return null;
    }
    id = raw.id.trim();
  }
  if (typeof raw.label !== 'string' || !raw.label.trim()) {
    return null;
  }
  const label = raw.label.trim().slice(0, 80);
  if (
    typeof raw.duration_months !== 'number' ||
    !Number.isFinite(raw.duration_months) ||
    raw.duration_months < 1
  ) {
    return null;
  }
  const duration_months = Math.min(120, Math.round(raw.duration_months));
  if (
    typeof raw.price_bdt !== 'number' ||
    !Number.isFinite(raw.price_bdt) ||
    raw.price_bdt <= 0
  ) {
    return null;
  }
  const price_bdt = Math.min(10_000_000, Math.round(raw.price_bdt));
  const original_price_bdt =
    typeof raw.original_price_bdt === 'number' &&
    Number.isFinite(raw.original_price_bdt) &&
    raw.original_price_bdt > 0
      ? Math.min(10_000_000, Math.round(raw.original_price_bdt))
      : undefined;
  if (
    typeof raw.delivery_type !== 'string' ||
    !DELIVERY_TYPES.has(raw.delivery_type as DeliveryType)
  ) {
    return null;
  }
  const delivery_type = raw.delivery_type as DeliveryType;
  const badge =
    typeof raw.badge === 'string' && raw.badge.trim()
      ? raw.badge.trim().slice(0, 40)
      : undefined;
  const is_default =
    typeof raw.is_default === 'boolean' ? raw.is_default : undefined;

  return {
    id,
    product_id: productId,
    label,
    duration_months,
    price_bdt,
    ...(original_price_bdt !== undefined ? { original_price_bdt } : {}),
    delivery_type,
    ...(badge !== undefined ? { badge } : {}),
    ...(is_default !== undefined ? { is_default } : {}),
  };
}

export function stripPlanVariant(
  raw: unknown,
  productId: string,
  idx = 0
): PlanVariant {
  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && isSafeRecordId(obj.id.trim())
      ? obj.id.trim()
      : `var_${productId}_${idx + 1}`;
  const label =
    typeof obj.label === 'string' && obj.label.trim()
      ? obj.label.trim().slice(0, 80)
      : '1 Month';
  const duration_months =
    typeof obj.duration_months === 'number' &&
    Number.isFinite(obj.duration_months) &&
    obj.duration_months >= 1
      ? Math.min(120, Math.round(obj.duration_months))
      : 1;
  const price_bdt =
    typeof obj.price_bdt === 'number' &&
    Number.isFinite(obj.price_bdt) &&
    obj.price_bdt > 0
      ? Math.min(10_000_000, Math.round(obj.price_bdt))
      : 100;
  const original_price_bdt =
    typeof obj.original_price_bdt === 'number' &&
    Number.isFinite(obj.original_price_bdt) &&
    obj.original_price_bdt > 0
      ? Math.min(10_000_000, Math.round(obj.original_price_bdt))
      : undefined;
  const delivery_type: DeliveryType =
    typeof obj.delivery_type === 'string' &&
    DELIVERY_TYPES.has(obj.delivery_type as DeliveryType)
      ? (obj.delivery_type as DeliveryType)
      : 'Shared Profile';
  const badge =
    typeof obj.badge === 'string' && obj.badge.trim()
      ? obj.badge.trim().slice(0, 40)
      : undefined;
  const is_default =
    typeof obj.is_default === 'boolean' ? obj.is_default : undefined;

  return {
    id,
    product_id: productId,
    label,
    duration_months,
    price_bdt,
    ...(original_price_bdt !== undefined ? { original_price_bdt } : {}),
    delivery_type,
    ...(badge !== undefined ? { badge } : {}),
    ...(is_default !== undefined ? { is_default } : {}),
  };
}

export function sanitizeProduct(raw: unknown): Product | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) {
    return null;
  }
  const id = raw.id.trim();
  const slugRaw =
    typeof raw.slug === 'string' ? raw.slug.trim().toLowerCase() : '';
  if (!slugRaw || slugRaw.length > MAX_SLUG_LENGTH || !SAFE_SLUG_REGEX.test(slugRaw)) {
    return null;
  }
  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    return null;
  }
  const name = raw.name.trim().slice(0, 120);
  if (!Array.isArray(raw.variants) || raw.variants.length === 0) {
    return null;
  }
  const variants = raw.variants
    .slice(0, 20)
    .map((v, idx) => sanitizePlanVariant(v, id, idx))
    .filter((v): v is PlanVariant => v !== null);
  if (variants.length === 0) {
    return null;
  }

  const short_name =
    typeof raw.short_name === 'string' && raw.short_name.trim()
      ? raw.short_name.trim().slice(0, 60)
      : name.slice(0, 60);
  const category: ProductCategory =
    typeof raw.category === 'string' &&
    PRODUCT_CATEGORIES.has(raw.category as ProductCategory)
      ? (raw.category as ProductCategory)
      : 'Streaming';
  const tagline =
    typeof raw.tagline === 'string' ? raw.tagline.trim().slice(0, 240) : '';
  const description =
    typeof raw.description === 'string'
      ? raw.description.trim().slice(0, 2000)
      : '';
  const billing_cycle_label =
    typeof raw.billing_cycle_label === 'string' &&
    raw.billing_cycle_label.trim()
      ? raw.billing_cycle_label.trim().slice(0, 20)
      : '/mo';
  const rawColor =
    typeof raw.brand_color === 'string' ? raw.brand_color.trim() : '';
  const brand_color =
    rawColor && HEX_COLOR_REGEX.test(rawColor)
      ? rawColor.slice(0, 40)
      : '#4F46E5';
  const rawGrad =
    typeof raw.brand_gradient === 'string' ? raw.brand_gradient.trim() : '';
  const brand_gradient =
    rawGrad && TAILWIND_GRADIENT_REGEX.test(rawGrad)
      ? rawGrad.slice(0, 120)
      : 'from-indigo-500 via-violet-600 to-purple-700';
  const rawGlow =
    typeof raw.glow_color === 'string' ? raw.glow_color.trim() : '';
  const glow_color =
    rawGlow && RGBA_COLOR_REGEX.test(rawGlow)
      ? rawGlow.slice(0, 80)
      : 'rgba(79, 70, 229, 0.32)';
  const icon_key: BrandIconKey =
    typeof raw.icon_key === 'string' &&
    BRAND_ICON_KEYS.has(raw.icon_key as BrandIconKey)
      ? (raw.icon_key as BrandIconKey)
      : 'netflix';
  const icon_url = isSafeProductMediaUrl(raw.icon_url)
    ? raw.icon_url.trim()
    : undefined;
  const thumbnail_url = isSafeProductMediaUrl(raw.thumbnail_url)
    ? raw.thumbnail_url.trim()
    : undefined;
  const badge =
    typeof raw.badge === 'string' && raw.badge.trim()
      ? raw.badge.trim().slice(0, 40)
      : undefined;
  const features = Array.isArray(raw.features)
    ? raw.features
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        .slice(0, 25)
        .map((f) => f.trim().slice(0, 200))
    : [];
  const starting_price_bdt = Math.min(...variants.map((v) => v.price_bdt));
  const is_featured =
    typeof raw.is_featured === 'boolean' ? raw.is_featured : true;
  const is_active = typeof raw.is_active === 'boolean' ? raw.is_active : true;
  const stock_status: 'in_stock' | 'low_stock' =
    typeof raw.stock_status === 'string' &&
    STOCK_STATUSES.has(raw.stock_status as 'in_stock' | 'low_stock')
      ? (raw.stock_status as 'in_stock' | 'low_stock')
      : 'in_stock';

  const shared_copy = sanitizeAccessTierCopy(raw.shared_copy);
  const private_copy = sanitizeAccessTierCopy(raw.private_copy);
  const sort_order =
    typeof raw.sort_order === 'number' &&
    Number.isFinite(raw.sort_order) &&
    raw.sort_order >= 0
      ? Math.min(10_000, Math.round(raw.sort_order))
      : undefined;

  return {
    id,
    slug: slugRaw,
    name,
    short_name,
    category,
    tagline,
    description,
    starting_price_bdt,
    billing_cycle_label,
    brand_color,
    brand_gradient,
    glow_color,
    icon_key,
    ...(icon_url !== undefined ? { icon_url } : {}),
    ...(thumbnail_url !== undefined ? { thumbnail_url } : {}),
    ...(badge !== undefined ? { badge } : {}),
    features,
    variants,
    ...(shared_copy !== undefined ? { shared_copy } : {}),
    ...(private_copy !== undefined ? { private_copy } : {}),
    ...(sort_order !== undefined ? { sort_order } : {}),
    is_featured,
    is_active,
    stock_status,
  };
}

export function stripProduct(raw: unknown): Product {
  const sanitized = sanitizeProduct(raw);
  if (sanitized) return sanitized;

  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && isSafeRecordId(obj.id.trim())
      ? obj.id.trim()
      : `prod_${Date.now()}`;
  const slugRaw =
    typeof obj.slug === 'string' ? obj.slug.trim().toLowerCase() : '';
  const slug = SAFE_SLUG_REGEX.test(slugRaw)
    ? slugRaw.slice(0, MAX_SLUG_LENGTH)
    : `plan-${id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 120)
      : 'Subscription Plan';
  const short_name =
    typeof obj.short_name === 'string' && obj.short_name.trim()
      ? obj.short_name.trim().slice(0, 60)
      : name.slice(0, 60);
  const category: ProductCategory =
    typeof obj.category === 'string' &&
    PRODUCT_CATEGORIES.has(obj.category as ProductCategory)
      ? (obj.category as ProductCategory)
      : 'Streaming';
  const tagline =
    typeof obj.tagline === 'string' ? obj.tagline.trim().slice(0, 240) : '';
  const description =
    typeof obj.description === 'string'
      ? obj.description.trim().slice(0, 2000)
      : '';
  const billing_cycle_label =
    typeof obj.billing_cycle_label === 'string' &&
    obj.billing_cycle_label.trim()
      ? obj.billing_cycle_label.trim().slice(0, 20)
      : '/mo';
  const rawColor =
    typeof obj.brand_color === 'string' ? obj.brand_color.trim() : '';
  const brand_color =
    rawColor && HEX_COLOR_REGEX.test(rawColor)
      ? rawColor.slice(0, 40)
      : '#4F46E5';
  const rawGrad =
    typeof obj.brand_gradient === 'string' ? obj.brand_gradient.trim() : '';
  const brand_gradient =
    rawGrad && TAILWIND_GRADIENT_REGEX.test(rawGrad)
      ? rawGrad.slice(0, 120)
      : 'from-indigo-500 via-violet-600 to-purple-700';
  const rawGlow =
    typeof obj.glow_color === 'string' ? obj.glow_color.trim() : '';
  const glow_color =
    rawGlow && RGBA_COLOR_REGEX.test(rawGlow)
      ? rawGlow.slice(0, 80)
      : 'rgba(79, 70, 229, 0.32)';
  const icon_key: BrandIconKey =
    typeof obj.icon_key === 'string' &&
    BRAND_ICON_KEYS.has(obj.icon_key as BrandIconKey)
      ? (obj.icon_key as BrandIconKey)
      : 'netflix';
  const icon_url = isSafeProductMediaUrl(obj.icon_url)
    ? obj.icon_url.trim()
    : undefined;
  const thumbnail_url = isSafeProductMediaUrl(obj.thumbnail_url)
    ? obj.thumbnail_url.trim()
    : undefined;
  const badge =
    typeof obj.badge === 'string' && obj.badge.trim()
      ? obj.badge.trim().slice(0, 40)
      : undefined;
  const features = Array.isArray(obj.features)
    ? obj.features
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        .slice(0, 25)
        .map((f) => f.trim().slice(0, 200))
    : [];
  const variants =
    Array.isArray(obj.variants) && obj.variants.length > 0
      ? obj.variants
          .slice(0, 20)
          .map((v, idx) => stripPlanVariant(v, id, idx))
      : [stripPlanVariant({}, id, 0)];
  const starting_price_bdt = Math.min(...variants.map((v) => v.price_bdt));
  const is_featured =
    typeof obj.is_featured === 'boolean' ? obj.is_featured : true;
  const is_active = typeof obj.is_active === 'boolean' ? obj.is_active : true;
  const stock_status: 'in_stock' | 'low_stock' =
    typeof obj.stock_status === 'string' &&
    STOCK_STATUSES.has(obj.stock_status as 'in_stock' | 'low_stock')
      ? (obj.stock_status as 'in_stock' | 'low_stock')
      : 'in_stock';

  const shared_copy = sanitizeAccessTierCopy(obj.shared_copy);
  const private_copy = sanitizeAccessTierCopy(obj.private_copy);
  const sort_order =
    typeof obj.sort_order === 'number' &&
    Number.isFinite(obj.sort_order) &&
    obj.sort_order >= 0
      ? Math.min(10_000, Math.round(obj.sort_order))
      : undefined;

  return {
    id,
    slug,
    name,
    short_name,
    category,
    tagline,
    description,
    starting_price_bdt,
    billing_cycle_label,
    brand_color,
    brand_gradient,
    glow_color,
    icon_key,
    ...(icon_url !== undefined ? { icon_url } : {}),
    ...(thumbnail_url !== undefined ? { thumbnail_url } : {}),
    ...(badge !== undefined ? { badge } : {}),
    features,
    variants,
    ...(shared_copy !== undefined ? { shared_copy } : {}),
    ...(private_copy !== undefined ? { private_copy } : {}),
    ...(sort_order !== undefined ? { sort_order } : {}),
    is_featured,
    is_active,
    stock_status,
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

function stripCartItem(raw: unknown): CartItem {
  const obj = isPlainObject(raw) ? raw : {};
  const gradCandidate =
    typeof obj.brand_gradient === 'string' ? obj.brand_gradient.trim() : '';
  return {
    id: typeof obj.id === 'string' ? obj.id.slice(0, 120) : '',
    product_id:
      typeof obj.product_id === 'string' ? obj.product_id.slice(0, 80) : '',
    slug: typeof obj.slug === 'string' ? obj.slug.slice(0, 90) : '',
    product_name:
      typeof obj.product_name === 'string'
        ? obj.product_name.slice(0, 120)
        : '',
    variant_id:
      typeof obj.variant_id === 'string' ? obj.variant_id.slice(0, 80) : '',
    variant_label:
      typeof obj.variant_label === 'string'
        ? obj.variant_label.slice(0, 80)
        : '',
    price_bdt:
      typeof obj.price_bdt === 'number' && Number.isFinite(obj.price_bdt)
        ? Math.max(0, Math.round(obj.price_bdt))
        : 0,
    quantity:
      typeof obj.quantity === 'number' && Number.isFinite(obj.quantity)
        ? Math.max(1, Math.min(100, Math.round(obj.quantity)))
        : 1,
    brand_gradient:
      gradCandidate && TAILWIND_GRADIENT_REGEX.test(gradCandidate)
        ? gradCandidate.slice(0, 120)
        : 'from-indigo-500 to-violet-600',
    icon_key:
      typeof obj.icon_key === 'string' &&
      BRAND_ICON_KEYS.has(obj.icon_key as BrandIconKey)
        ? (obj.icon_key as BrandIconKey)
        : 'netflix',
    ...(isSafeProductMediaUrl(obj.icon_url)
      ? { icon_url: obj.icon_url.trim() }
      : {}),
  };
}

export function sanitizeOrder(raw: unknown): Order | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) {
    return null;
  }
  const id = raw.id.trim();
  if (typeof raw.customer_name !== 'string' || !raw.customer_name.trim()) {
    return null;
  }

  const order_number =
    typeof raw.order_number === 'string' && raw.order_number.trim()
      ? raw.order_number.trim().slice(0, 60)
      : id;
  const customer_name = raw.customer_name.trim().slice(0, 80);
  const customer_email =
    typeof raw.customer_email === 'string'
      ? raw.customer_email.trim().slice(0, 254)
      : '';
  const whatsapp_number =
    typeof raw.whatsapp_number === 'string'
      ? raw.whatsapp_number.trim().slice(0, 40)
      : '';
  const payment_method: PaymentMethod =
    typeof raw.payment_method === 'string' &&
    PAYMENT_METHODS.has(raw.payment_method as PaymentMethod)
      ? (raw.payment_method as PaymentMethod)
      : 'bkash';
  const transaction_id =
    typeof raw.transaction_id === 'string'
      ? raw.transaction_id.trim().slice(0, 80)
      : '';
  const sender_number =
    typeof raw.sender_number === 'string'
      ? raw.sender_number.trim().slice(0, 40)
      : '';
  const plan_summary =
    typeof raw.plan_summary === 'string'
      ? raw.plan_summary.trim().slice(0, 240)
      : '';
  const items = Array.isArray(raw.items)
    ? raw.items.slice(0, 50).map(stripCartItem)
    : [];
  const total_bdt =
    typeof raw.total_bdt === 'number' &&
    Number.isFinite(raw.total_bdt) &&
    raw.total_bdt >= 0
      ? Math.round(raw.total_bdt)
      : 0;
  const status: OrderStatus =
    typeof raw.status === 'string' &&
    ORDER_STATUSES.has(raw.status as OrderStatus)
      ? (raw.status as OrderStatus)
      : 'pending';
  const admin_note =
    typeof raw.admin_note === 'string' && raw.admin_note.trim()
      ? raw.admin_note.trim().slice(0, 1000)
      : undefined;
  const n8n_webhook_dispatched =
    typeof raw.n8n_webhook_dispatched === 'boolean'
      ? raw.n8n_webhook_dispatched
      : undefined;
  const created_at =
    typeof raw.created_at === 'string' && raw.created_at.trim()
      ? raw.created_at.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    id,
    order_number,
    customer_name,
    customer_email,
    whatsapp_number,
    payment_method,
    transaction_id,
    sender_number,
    plan_summary,
    items,
    total_bdt,
    status,
    ...(admin_note !== undefined ? { admin_note } : {}),
    ...(n8n_webhook_dispatched !== undefined ? { n8n_webhook_dispatched } : {}),
    created_at,
  };
}

export function stripOrder(raw: unknown): Order {
  const sanitized = sanitizeOrder(raw);
  if (sanitized) return sanitized;

  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && isSafeRecordId(obj.id.trim())
      ? obj.id.trim()
      : `ord_${Date.now()}`;
  const order_number =
    typeof obj.order_number === 'string'
      ? obj.order_number.trim().slice(0, 60)
      : id;
  const customer_name =
    typeof obj.customer_name === 'string'
      ? obj.customer_name.trim().slice(0, 80)
      : '';
  const customer_email =
    typeof obj.customer_email === 'string'
      ? obj.customer_email.trim().slice(0, 254)
      : '';
  const whatsapp_number =
    typeof obj.whatsapp_number === 'string'
      ? obj.whatsapp_number.trim().slice(0, 40)
      : '';
  const payment_method: PaymentMethod =
    typeof obj.payment_method === 'string' &&
    PAYMENT_METHODS.has(obj.payment_method as PaymentMethod)
      ? (obj.payment_method as PaymentMethod)
      : 'bkash';
  const transaction_id =
    typeof obj.transaction_id === 'string'
      ? obj.transaction_id.trim().slice(0, 80)
      : '';
  const sender_number =
    typeof obj.sender_number === 'string'
      ? obj.sender_number.trim().slice(0, 40)
      : '';
  const plan_summary =
    typeof obj.plan_summary === 'string'
      ? obj.plan_summary.trim().slice(0, 240)
      : '';
  const items = Array.isArray(obj.items)
    ? obj.items.slice(0, 50).map(stripCartItem)
    : [];
  const total_bdt =
    typeof obj.total_bdt === 'number' &&
    Number.isFinite(obj.total_bdt) &&
    obj.total_bdt >= 0
      ? Math.round(obj.total_bdt)
      : 0;
  const status: OrderStatus =
    typeof obj.status === 'string' &&
    ORDER_STATUSES.has(obj.status as OrderStatus)
      ? (obj.status as OrderStatus)
      : 'pending';
  const admin_note =
    typeof obj.admin_note === 'string' && obj.admin_note.trim()
      ? obj.admin_note.trim().slice(0, 1000)
      : undefined;
  const n8n_webhook_dispatched =
    typeof obj.n8n_webhook_dispatched === 'boolean'
      ? obj.n8n_webhook_dispatched
      : undefined;
  const created_at =
    typeof obj.created_at === 'string' && obj.created_at.trim()
      ? obj.created_at.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    id,
    order_number,
    customer_name,
    customer_email,
    whatsapp_number,
    payment_method,
    transaction_id,
    sender_number,
    plan_summary,
    items,
    total_bdt,
    status,
    ...(admin_note !== undefined ? { admin_note } : {}),
    ...(n8n_webhook_dispatched !== undefined ? { n8n_webhook_dispatched } : {}),
    created_at,
  };
}

export function validateOrderPatchInput(
  raw: unknown
): ValidationResult<{ status?: OrderStatus; admin_note?: string }> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const result: { status?: OrderStatus; admin_note?: string } = {};
  if (raw.status !== undefined) {
    if (
      typeof raw.status !== 'string' ||
      !ORDER_STATUSES.has(raw.status as OrderStatus)
    ) {
      return { ok: false, error: 'Invalid order status.' };
    }
    result.status = raw.status as OrderStatus;
  }
  if (raw.admin_note !== undefined) {
    if (typeof raw.admin_note !== 'string') {
      return { ok: false, error: 'admin_note must be a string.' };
    }
    if (raw.admin_note.length > 1000) {
      return { ok: false, error: 'admin_note must not exceed 1000 characters.' };
    }
    result.admin_note = raw.admin_note.trim();
  }
  if (result.status === undefined && result.admin_note === undefined) {
    return { ok: false, error: 'Provide status or admin_note to update.' };
  }
  return { ok: true, data: result };
}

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
    is_active,
    created_at,
  };
}

export function validateCouponInput(raw: unknown): ValidationResult<Coupon> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Coupon payload must be a JSON object.' };
  }
  let id = `cpn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idCheck = validateRecordId(raw.id);
    if (!idCheck.ok) return idCheck;
    id = idCheck.data;
  }
  const codeRaw =
    typeof raw.code === 'string' ? raw.code.trim().toUpperCase() : '';
  if (!COUPON_CODE_REGEX.test(codeRaw)) {
    return {
      ok: false,
      error:
        'Coupon code must be 2–32 uppercase letters, numbers, hyphens, or underscores.',
    };
  }
  if (raw.discount_type !== 'percent' && raw.discount_type !== 'fixed_bdt') {
    return { ok: false, error: 'Invalid discount_type.' };
  }
  const val = raw.discount_value;
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 1) {
    return { ok: false, error: 'discount_value must be a positive number.' };
  }
  if (raw.discount_type === 'percent' && val > 90) {
    return { ok: false, error: 'Percentage discount cannot exceed 90%.' };
  }
  if (raw.discount_type === 'fixed_bdt' && val > 100_000) {
    return { ok: false, error: 'Fixed discount cannot exceed 100,000 BDT.' };
  }
  const minOrder = raw.min_order_bdt ?? 0;
  if (
    typeof minOrder !== 'number' ||
    !Number.isFinite(minOrder) ||
    minOrder < 0 ||
    minOrder > 1_000_000
  ) {
    return { ok: false, error: 'min_order_bdt must be between 0 and 1,000,000.' };
  }
  const expiresAt =
    typeof raw.expires_at === 'string' && raw.expires_at.trim()
      ? raw.expires_at.trim().slice(0, 40)
      : undefined;
  if (raw.is_active !== undefined && typeof raw.is_active !== 'boolean') {
    return { ok: false, error: 'is_active must be a boolean.' };
  }

  return {
    ok: true,
    data: {
      id,
      code: codeRaw,
      discount_type: raw.discount_type,
      discount_value: Math.round(val),
      min_order_bdt: Math.round(minOrder),
      ...(expiresAt ? { expires_at: expiresAt } : {}),
      is_active: raw.is_active ?? true,
      created_at:
        typeof raw.created_at === 'string' && raw.created_at.trim()
          ? raw.created_at.trim().slice(0, 64)
          : new Date().toISOString(),
    },
  };
}

export async function parseJsonBody(
  request: Request
): Promise<ValidationResult<unknown>> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'Invalid JSON request body.' };
  }
}

export const validateEntityId = validateRecordId;
export const validateSiteSettingsPayload = validateSiteSettingsInput;
export const validateProductPayload = validateProductInput;
export const validateProductPatchPayload = validateProductPatchInput;
export const validateOrderStatusPayload = validateOrderStatusInput;
export const validateReviewPayload = validateReviewInput;
export const validateFaqPayload = validateFaqInput;
