import type {
  BrandIconKey,
  CartItem,
  DeliveryType,
  FaqItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PlanVariant,
  Product,
  ProductCategory,
  Review,
  SiteSettings,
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
const SAFE_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 90;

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
  if (!SAFE_ID_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'Record ID must be 1–80 alphanumeric, underscore, or hyphen characters.',
    };
  }
  return { ok: true, data: trimmed };
}

export function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (!parsed.hostname || parsed.hostname.includes('..')) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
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
  const trimmed = val.trim();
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
  const trimmed = val.trim();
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

  const gradCheck = validateOptionalString(
    raw.brand_gradient,
    'Brand gradient',
    120,
    'from-indigo-500 via-violet-600 to-purple-700'
  );
  if (!gradCheck.ok) return gradCheck;

  const glowCheck = validateOptionalString(
    raw.glow_color,
    'Glow color',
    80,
    'rgba(79, 70, 229, 0.32)'
  );
  if (!glowCheck.ok) return glowCheck;

  const badgeCheck = validateOptionalString(raw.badge, 'Badge', 40, '');
  if (!badgeCheck.ok) return badgeCheck;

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
    ...(badgeCheck.data ? { badge: badgeCheck.data } : {}),
    features,
    variants,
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

  const gradCheck = validateOptionalString(
    raw.avatar_gradient,
    'Avatar gradient',
    80,
    'from-indigo-500 to-violet-600'
  );
  if (!gradCheck.ok) return gradCheck;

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
    product_slug: slugCheck.data || 'netflix-premium',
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

  const nagadCheck = validateOptionalString(
    raw.nagad_number,
    'Nagad number',
    40,
    defaults.nagad_number
  );
  if (!nagadCheck.ok) return nagadCheck;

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

  const cleanSettings: SiteSettings = {
    id: 'default',
    hero_headline: headlineCheck.data,
    hero_highlight: highlightCheck.data || defaults.hero_highlight,
    hero_subtitle: subtitleCheck.data || defaults.hero_subtitle,
    bkash_number: bkashCheck.data || defaults.bkash_number,
    nagad_number: nagadCheck.data || defaults.nagad_number,
    whatsapp_url: whatsappRaw.trim(),
    telegram_url: telegramRaw.trim(),
    facebook_url: facebookRaw.trim(),
  };

  return { ok: true, data: cleanSettings };
}

export function stripSiteSettings(
  raw: unknown,
  defaults: SiteSettings
): SiteSettings {
  if (!isPlainObject(raw)) return { ...defaults, id: 'default' };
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
      typeof raw.bkash_number === 'string' && raw.bkash_number.trim()
        ? raw.bkash_number.trim().slice(0, 40)
        : defaults.bkash_number,
    nagad_number:
      typeof raw.nagad_number === 'string' && raw.nagad_number.trim()
        ? raw.nagad_number.trim().slice(0, 40)
        : defaults.nagad_number,
    whatsapp_url: sanitizeHttpsUrl(raw.whatsapp_url, defaults.whatsapp_url),
    telegram_url: sanitizeHttpsUrl(raw.telegram_url, defaults.telegram_url),
    facebook_url: sanitizeHttpsUrl(raw.facebook_url, defaults.facebook_url),
  };
}

export function stripPlanVariant(
  raw: unknown,
  productId: string,
  idx = 0
): PlanVariant {
  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && SAFE_ID_REGEX.test(obj.id.trim())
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

export function stripProduct(raw: unknown): Product {
  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && SAFE_ID_REGEX.test(obj.id.trim())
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
  const brand_color =
    typeof obj.brand_color === 'string' && obj.brand_color.trim()
      ? obj.brand_color.trim().slice(0, 40)
      : '#4F46E5';
  const brand_gradient =
    typeof obj.brand_gradient === 'string' && obj.brand_gradient.trim()
      ? obj.brand_gradient.trim().slice(0, 120)
      : 'from-indigo-500 via-violet-600 to-purple-700';
  const glow_color =
    typeof obj.glow_color === 'string' && obj.glow_color.trim()
      ? obj.glow_color.trim().slice(0, 80)
      : 'rgba(79, 70, 229, 0.32)';
  const icon_key: BrandIconKey =
    typeof obj.icon_key === 'string' &&
    BRAND_ICON_KEYS.has(obj.icon_key as BrandIconKey)
      ? (obj.icon_key as BrandIconKey)
      : 'netflix';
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
    ...(badge !== undefined ? { badge } : {}),
    features,
    variants,
    is_featured,
    is_active,
    stock_status,
  };
}

export function stripReview(raw: unknown): Review {
  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && SAFE_ID_REGEX.test(obj.id.trim())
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
  const product_slug =
    typeof obj.product_slug === 'string' && obj.product_slug.trim()
      ? obj.product_slug.trim().slice(0, 90)
      : 'netflix-premium';
  const comment =
    typeof obj.comment === 'string' && obj.comment.trim()
      ? obj.comment.trim().slice(0, 1000)
      : '';
  const verified = typeof obj.verified === 'boolean' ? obj.verified : true;
  const avatar_gradient =
    typeof obj.avatar_gradient === 'string' && obj.avatar_gradient.trim()
      ? obj.avatar_gradient.trim().slice(0, 80)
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

export function stripFaq(raw: unknown): FaqItem {
  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && SAFE_ID_REGEX.test(obj.id.trim())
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
      typeof obj.brand_gradient === 'string'
        ? obj.brand_gradient.slice(0, 120)
        : 'from-indigo-500 to-violet-600',
    icon_key:
      typeof obj.icon_key === 'string' &&
      BRAND_ICON_KEYS.has(obj.icon_key as BrandIconKey)
        ? (obj.icon_key as BrandIconKey)
        : 'netflix',
  };
}

export function stripOrder(raw: unknown): Order {
  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && SAFE_ID_REGEX.test(obj.id.trim())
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
    ...(n8n_webhook_dispatched !== undefined ? { n8n_webhook_dispatched } : {}),
    created_at,
  };
}
