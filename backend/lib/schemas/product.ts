import { z } from 'zod';
import {
  assertNoPrototypePollution,
  HEX_COLOR_REGEX,
  isPlainObject,
  isSafeRecordId,
  MAX_SLUG_LENGTH,
  recordIdSchema,
  RGBA_COLOR_REGEX,
  SAFE_SLUG_REGEX,
  safeString,
  slugSchema,
  stripPrototypePollutionKeys,
  TAILWIND_GRADIENT_REGEX,
  toValidationResult,
  type ValidationResult,
} from './primitives';
import { isSafeProductMediaUrl } from './url';

export const brandIconKeySchema = z.enum([
  'netflix',
  'crunchyroll',
  'prime',
  'chatgpt',
  'claude',
  'gemini',
  'spotify',
]);

export const productCategorySchema = z.enum([
  'Streaming',
  'AI & Productivity',
  'Music & Audio',
]);

export const deliveryTypeSchema = z.enum([
  'Shared Profile',
  'Private Account',
  'Personal Invite',
  'Family Slot',
]);

export const stockStatusSchema = z.enum(['in_stock', 'low_stock']);

export const accessTierCopySchema = z.object({
  description: z.string().optional(),
  features: z.array(z.string()).optional(),
  devices: z.string().optional(),
  delivery_note: z.string().optional(),
});

export const planVariantSchema = z.object({
  id: z.string(),
  product_id: z.string(),
  label: z.string(),
  duration_months: z.number(),
  price_bdt: z.number(),
  original_price_bdt: z.number().optional(),
  delivery_type: deliveryTypeSchema,
  badge: z.string().optional(),
  is_default: z.boolean().optional(),
});

export const productSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  short_name: z.string(),
  category: productCategorySchema,
  tagline: z.string(),
  description: z.string(),
  starting_price_bdt: z.number(),
  billing_cycle_label: z.string(),
  brand_color: z.string(),
  brand_gradient: z.string(),
  glow_color: z.string(),
  icon_key: brandIconKeySchema,
  icon_url: z.string().optional(),
  thumbnail_url: z.string().optional(),
  badge: z.string().optional(),
  features: z.array(z.string()),
  variants: z.array(planVariantSchema),
  shared_copy: accessTierCopySchema.optional(),
  private_copy: accessTierCopySchema.optional(),
  sort_order: z.number().optional(),
  is_featured: z.boolean(),
  is_active: z.boolean().optional(),
  stock_status: stockStatusSchema,
});

export type BrandIconKey = z.infer<typeof brandIconKeySchema>;
export type ProductCategory = z.infer<typeof productCategorySchema>;
export type DeliveryType = z.infer<typeof deliveryTypeSchema>;
export type AccessTierCopy = z.infer<typeof accessTierCopySchema>;
export type PlanVariant = z.infer<typeof planVariantSchema>;
export type Product = z.infer<typeof productSchema>;

const BRAND_ICON_KEYS = new Set<BrandIconKey>(brandIconKeySchema.options);
const PRODUCT_CATEGORIES = new Set<ProductCategory>(productCategorySchema.options);
const DELIVERY_TYPES = new Set<DeliveryType>(deliveryTypeSchema.options);
const STOCK_STATUSES = new Set<'in_stock' | 'low_stock'>(stockStatusSchema.options);

function positivePriceSchema(fieldLabel: string) {
  return z
    .number({ message: `${fieldLabel} must be a finite number.` })
    .finite(`${fieldLabel} must be a finite number.`)
    .gt(0, `${fieldLabel} must be greater than 0 and at most 10,000,000 BDT.`)
    .lte(
      10_000_000,
      `${fieldLabel} must be greater than 0 and at most 10,000,000 BDT.`
    )
    .transform((n) => Math.round(n));
}

export function sanitizeAccessTierCopy(
  raw: unknown
): AccessTierCopy | undefined {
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
  const prefix = `Variant #${idx + 1}`;
  const schema = assertNoPrototypePollution(
    z.object({
      id: z.unknown().optional(),
      label: safeString(`${prefix} label`, 80),
      duration_months: z
        .number({
          message: `${prefix} duration_months must be an integer between 1 and 120.`,
        })
        .finite()
        .int(
          `${prefix} duration_months must be an integer between 1 and 120.`
        )
        .min(
          1,
          `${prefix} duration_months must be an integer between 1 and 120.`
        )
        .max(
          120,
          `${prefix} duration_months must be an integer between 1 and 120.`
        ),
      price_bdt: positivePriceSchema(`${prefix} price_bdt`),
      original_price_bdt: z
        .union([
          positivePriceSchema(`${prefix} original_price_bdt`),
          z.null(),
          z.undefined(),
        ])
        .optional(),
      delivery_type: deliveryTypeSchema.refine(() => true, {
        message: `${prefix} has an invalid delivery_type.`,
      }),
      badge: safeString(`${prefix} badge`, 40, { required: false })
        .nullable()
        .optional(),
      is_default: z
        .boolean({ message: `${prefix} is_default must be a boolean.` })
        .optional(),
    }),
    `${prefix} must be an object.`
  );

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === 'delivery_type') {
      return { ok: false, error: `${prefix} has an invalid delivery_type.` };
    }
    return { ok: false, error: issue?.message || `${prefix} is invalid.` };
  }

  const data = parsed.data;
  let variantId = `var_${productId}_${idx + 1}`;
  if (data.id !== undefined && data.id !== null && String(data.id).trim() !== '') {
    const idRes = toValidationResult(recordIdSchema.safeParse(data.id));
    if (!idRes.ok) {
      return { ok: false, error: `${prefix}: ${idRes.error}` };
    }
    variantId = idRes.data;
  }

  return {
    ok: true,
    data: {
      id: variantId,
      product_id: productId,
      label: data.label,
      duration_months: data.duration_months,
      price_bdt: data.price_bdt,
      ...(typeof data.original_price_bdt === 'number'
        ? { original_price_bdt: data.original_price_bdt }
        : {}),
      delivery_type: data.delivery_type,
      ...(data.badge ? { badge: data.badge } : {}),
      ...(data.is_default !== undefined ? { is_default: data.is_default } : {}),
    },
  };
}

export function validateProductInput(
  rawInput: unknown
): ValidationResult<Product> {
  if (!isPlainObject(rawInput)) {
    return { ok: false, error: 'Product payload must be a JSON object.' };
  }
  const raw = stripPrototypePollutionKeys(rawInput);

  let id = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== '') {
    const idRes = toValidationResult(recordIdSchema.safeParse(raw.id));
    if (!idRes.ok) return idRes;
    id = idRes.data;
  }

  const baseSchema = z.object({
    name: safeString('Product name', 120),
    slug: slugSchema,
    short_name: safeString('Short name', 60, { required: false })
      .nullable()
      .optional(),
    category: productCategorySchema.default('Streaming'),
    icon_key: brandIconKeySchema.default('netflix'),
    stock_status: stockStatusSchema.default('in_stock'),
    tagline: safeString('Tagline', 240, { required: false })
      .nullable()
      .optional(),
    description: safeString('Description', 2000, { required: false })
      .nullable()
      .optional(),
    billing_cycle_label: safeString('Billing cycle label', 20, {
      required: false,
    })
      .nullable()
      .optional(),
    brand_color: safeString('Brand color', 40, { required: false })
      .nullable()
      .optional(),
    brand_gradient: safeString('Brand gradient', 120, { required: false })
      .nullable()
      .optional(),
    glow_color: safeString('Glow color', 80, { required: false })
      .nullable()
      .optional(),
    badge: safeString('Badge', 40, { required: false }).nullable().optional(),
    features: z
      .array(z.string({ message: 'Each product feature must be a string.' }), {
        message: 'Product features must be an array of at most 25 items.',
      })
      .max(25, 'Product features must be an array of at most 25 items.')
      .optional(),
    variants: z
      .array(z.unknown(), {
        message: 'Product must have at least one duration variant.',
      })
      .min(1, 'Product must have at least one duration variant.')
      .max(20, 'Product cannot have more than 20 variants.'),
    starting_price_bdt: positivePriceSchema('starting_price_bdt').optional(),
    is_featured: z
      .boolean({ message: 'is_featured must be a boolean.' })
      .optional(),
    is_active: z
      .boolean({ message: 'is_active must be a boolean.' })
      .optional(),
  });

  const parsed = baseSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === 'category') {
      return { ok: false, error: 'Invalid product category.' };
    }
    if (issue?.path[0] === 'icon_key') {
      return { ok: false, error: 'Invalid product icon_key.' };
    }
    if (issue?.path[0] === 'stock_status') {
      return { ok: false, error: 'Invalid stock_status.' };
    }
    return { ok: false, error: issue?.message || 'Invalid product payload.' };
  }

  const d = parsed.data;
  const brandColor = d.brand_color || '#4F46E5';
  if (!HEX_COLOR_REGEX.test(brandColor)) {
    return {
      ok: false,
      error: 'Brand color must be a valid hex color (e.g. #4F46E5).',
    };
  }

  const brandGradient =
    d.brand_gradient || 'from-indigo-500 via-violet-600 to-purple-700';
  if (!TAILWIND_GRADIENT_REGEX.test(brandGradient)) {
    return {
      ok: false,
      error: 'Brand gradient must contain valid Tailwind gradient classes.',
    };
  }

  const glowColor = d.glow_color || 'rgba(79, 70, 229, 0.32)';
  if (!RGBA_COLOR_REGEX.test(glowColor)) {
    return {
      ok: false,
      error: 'Glow color must be a valid rgb()/rgba() color.',
    };
  }

  let iconUrl: string | undefined;
  if (
    raw.icon_url !== undefined &&
    raw.icon_url !== null &&
    String(raw.icon_url).trim() !== ''
  ) {
    if (!isSafeProductMediaUrl(raw.icon_url)) {
      return {
        ok: false,
        error:
          'Product icon_url must be an uploaded image path, safe data image, or HTTPS URL.',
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
        error:
          'Product thumbnail_url must be an uploaded image path, safe data image, or HTTPS URL.',
      };
    }
    thumbnailUrl = String(raw.thumbnail_url).trim();
  }

  const features: string[] = [];
  if (d.features) {
    for (const item of d.features) {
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

  const variants: PlanVariant[] = [];
  for (let i = 0; i < d.variants.length; i += 1) {
    const vRes = validatePlanVariantInput(d.variants[i], id, i);
    if (!vRes.ok) return vRes;
    variants.push(vRes.data);
  }

  const computedStartingPrice = Math.min(...variants.map((v) => v.price_bdt));
  const sharedCopy = sanitizeAccessTierCopy(raw.shared_copy);
  const privateCopy = sanitizeAccessTierCopy(raw.private_copy);
  const sortOrder =
    typeof raw.sort_order === 'number' &&
    Number.isFinite(raw.sort_order) &&
    raw.sort_order >= 0
      ? Math.min(10_000, Math.round(raw.sort_order))
      : undefined;

  return {
    ok: true,
    data: {
      id,
      slug: d.slug,
      name: d.name,
      short_name: d.short_name || d.name.slice(0, 60),
      category: d.category,
      tagline: d.tagline ?? '',
      description: d.description ?? '',
      starting_price_bdt: computedStartingPrice,
      billing_cycle_label: d.billing_cycle_label || '/mo',
      brand_color: brandColor,
      brand_gradient: brandGradient,
      glow_color: glowColor,
      icon_key: d.icon_key,
      ...(iconUrl ? { icon_url: iconUrl } : {}),
      ...(thumbnailUrl ? { thumbnail_url: thumbnailUrl } : {}),
      ...(d.badge ? { badge: d.badge } : {}),
      features,
      variants,
      ...(sharedCopy ? { shared_copy: sharedCopy } : {}),
      ...(privateCopy ? { private_copy: privateCopy } : {}),
      ...(sortOrder !== undefined ? { sort_order: sortOrder } : {}),
      is_featured: d.is_featured ?? true,
      is_active: d.is_active ?? true,
      stock_status: d.stock_status,
    },
  };
}

export function validateProductPatchInput(
  existing: Product,
  rawPatchInput: unknown
): ValidationResult<Product> {
  if (!isPlainObject(rawPatchInput)) {
    return { ok: false, error: 'Product patch must be a JSON object.' };
  }
  const rawPatch = stripPrototypePollutionKeys(rawPatchInput);

  if (rawPatch.starting_price_bdt !== undefined) {
    const priceRes = toValidationResult(
      positivePriceSchema('starting_price_bdt').safeParse(
        rawPatch.starting_price_bdt
      )
    );
    if (!priceRes.ok) return priceRes;
  }

  const merged: Record<string, unknown> = {
    ...existing,
    ...rawPatch,
    id: existing.id,
  };

  return validateProductInput(merged);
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
  if (
    !slugRaw ||
    slugRaw.length > MAX_SLUG_LENGTH ||
    !SAFE_SLUG_REGEX.test(slugRaw)
  ) {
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
  const slugCandidate =
    typeof obj.slug === 'string' ? obj.slug.trim().toLowerCase() : '';
  const slug =
    slugCandidate &&
    slugCandidate.length <= MAX_SLUG_LENGTH &&
    SAFE_SLUG_REGEX.test(slugCandidate)
      ? slugCandidate
      : `product-${Date.now()}`;
  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 120)
      : 'Digital Subscription';
  const short_name =
    typeof obj.short_name === 'string' && obj.short_name.trim()
      ? obj.short_name.trim().slice(0, 60)
      : name.slice(0, 60);
  const variants =
    Array.isArray(obj.variants) && obj.variants.length > 0
      ? obj.variants.slice(0, 20).map((v, idx) => stripPlanVariant(v, id, idx))
      : [stripPlanVariant({}, id, 0)];
  const starting_price_bdt = Math.min(...variants.map((v) => v.price_bdt));
  const rawColor =
    typeof obj.brand_color === 'string' ? obj.brand_color.trim() : '';
  const rawGrad =
    typeof obj.brand_gradient === 'string' ? obj.brand_gradient.trim() : '';
  const rawGlow =
    typeof obj.glow_color === 'string' ? obj.glow_color.trim() : '';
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
    category:
      typeof obj.category === 'string' &&
      PRODUCT_CATEGORIES.has(obj.category as ProductCategory)
        ? (obj.category as ProductCategory)
        : 'Streaming',
    tagline:
      typeof obj.tagline === 'string' ? obj.tagline.trim().slice(0, 240) : '',
    description:
      typeof obj.description === 'string'
        ? obj.description.trim().slice(0, 2000)
        : '',
    starting_price_bdt,
    billing_cycle_label:
      typeof obj.billing_cycle_label === 'string' &&
      obj.billing_cycle_label.trim()
        ? obj.billing_cycle_label.trim().slice(0, 20)
        : '/mo',
    brand_color:
      rawColor && HEX_COLOR_REGEX.test(rawColor)
        ? rawColor.slice(0, 40)
        : '#4F46E5',
    brand_gradient:
      rawGrad && TAILWIND_GRADIENT_REGEX.test(rawGrad)
        ? rawGrad.slice(0, 120)
        : 'from-indigo-500 via-violet-600 to-purple-700',
    glow_color:
      rawGlow && RGBA_COLOR_REGEX.test(rawGlow)
        ? rawGlow.slice(0, 80)
        : 'rgba(79, 70, 229, 0.32)',
    icon_key:
      typeof obj.icon_key === 'string' &&
      BRAND_ICON_KEYS.has(obj.icon_key as BrandIconKey)
        ? (obj.icon_key as BrandIconKey)
        : 'netflix',
    ...(isSafeProductMediaUrl(obj.icon_url)
      ? { icon_url: obj.icon_url.trim() }
      : {}),
    ...(isSafeProductMediaUrl(obj.thumbnail_url)
      ? { thumbnail_url: obj.thumbnail_url.trim() }
      : {}),
    ...(typeof obj.badge === 'string' && obj.badge.trim()
      ? { badge: obj.badge.trim().slice(0, 40) }
      : {}),
    features: Array.isArray(obj.features)
      ? obj.features
          .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          .slice(0, 25)
          .map((f) => f.trim().slice(0, 200))
      : [],
    variants,
    ...(shared_copy !== undefined ? { shared_copy } : {}),
    ...(private_copy !== undefined ? { private_copy } : {}),
    ...(sort_order !== undefined ? { sort_order } : {}),
    is_featured: typeof obj.is_featured === 'boolean' ? obj.is_featured : true,
    is_active: typeof obj.is_active === 'boolean' ? obj.is_active : true,
    stock_status:
      typeof obj.stock_status === 'string' &&
      STOCK_STATUSES.has(obj.stock_status as 'in_stock' | 'low_stock')
        ? (obj.stock_status as 'in_stock' | 'low_stock')
        : 'in_stock',
  };
}
