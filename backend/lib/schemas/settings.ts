import { z } from 'zod';
import { BUILTIN_THEMES, DEFAULT_THEME_ID } from '@/lib/themes';
import {
  isPlainObject,
  isSafeRecordId,
  PHONE_NUMBER_REGEX,
  recordIdSchema,
  SAFE_RELATIVE_LINK_REGEX,
  safeString,
  stripPrototypePollutionKeys,
  toValidationResult,
  type ValidationResult,
} from './primitives';
import {
  bundleRunwaySchema,
  sanitizeBundleRunway,
  validateBundleRunwayInput,
} from './runway';
import {
  sanitizeThemePreset,
  storefrontThemePresetSchema,
  type StorefrontThemePreset,
} from './theme';
import {
  isSafeHttpsUrl,
  isSafeProductMediaUrl,
  sanitizeAnnouncementLink,
  sanitizeHttpsUrl,
} from './url';

export const whyChooseCardCopySchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  badge: z.string(),
});

export const howItWorksStepCopySchema = z.object({
  step: z.string(),
  title: z.string(),
  description: z.string(),
  badge: z.string(),
});

export const siteSettingsSchema = z.object({
  id: z.string(),
  hero_headline: z.string(),
  hero_highlight: z.string(),
  hero_subtitle: z.string(),
  bkash_number: z.string(),
  nagad_number: z.string(),
  whatsapp_url: z.string(),
  telegram_url: z.string(),
  facebook_url: z.string(),
  site_name: z.string().optional(),
  site_tagline: z.string().optional(),
  logo_url: z.string().optional(),
  favicon_url: z.string().optional(),
  default_theme: z.enum(['system', 'light', 'dark']).optional(),
  announcement_enabled: z.boolean().optional(),
  announcement_text: z.string().optional(),
  announcement_link: z.string().optional(),
  show_floating_support: z.boolean().optional(),
  hero_badge_delivery: z.string().optional(),
  hero_badge_payments: z.string().optional(),
  hero_cta_primary: z.string().optional(),
  hero_cta_secondary: z.string().optional(),
  why_choose_cards: z.array(whyChooseCardCopySchema).optional(),
  how_it_works_steps: z.array(howItWorksStepCopySchema).optional(),
  show_why_choose_us: z.boolean().optional(),
  show_how_it_works: z.boolean().optional(),
  show_reviews: z.boolean().optional(),
  show_popular_strip: z.boolean().optional(),
  show_faq: z.boolean().optional(),
  bundle_runway: bundleRunwaySchema.optional(),
  footer_about: z.string().optional(),
  footer_copyright: z.string().optional(),
  activeThemeId: z.string().optional(),
  customThemes: z.array(storefrontThemePresetSchema).optional(),
});

export type WhyChooseCardCopy = z.infer<typeof whyChooseCardCopySchema>;
export type HowItWorksStepCopy = z.infer<typeof howItWorksStepCopySchema>;
export type SiteSettings = z.infer<typeof siteSettingsSchema>;

function sanitizeWhyChooseCards(
  raw: unknown,
  fallback?: WhyChooseCardCopy[]
): WhyChooseCardCopy[] | undefined {
  if (!Array.isArray(raw)) return fallback;
  const cleaned: WhyChooseCardCopy[] = [];
  for (let i = 0; i < Math.min(raw.length, 6); i += 1) {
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
  for (let i = 0; i < Math.min(raw.length, 6); i += 1) {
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
      typeof raw.hero_badge_delivery === 'string' &&
      raw.hero_badge_delivery.trim()
        ? raw.hero_badge_delivery.trim().slice(0, 80)
        : (defaults.hero_badge_delivery ?? 'Instant 2–10 Min Delivery'),
    hero_badge_payments:
      typeof raw.hero_badge_payments === 'string' &&
      raw.hero_badge_payments.trim()
        ? raw.hero_badge_payments.trim().slice(0, 80)
        : (defaults.hero_badge_payments ?? 'bKash & Nagad Accepted'),
    hero_cta_primary:
      typeof raw.hero_cta_primary === 'string' && raw.hero_cta_primary.trim()
        ? raw.hero_cta_primary.trim().slice(0, 50)
        : (defaults.hero_cta_primary ?? 'Explore Plans'),
    hero_cta_secondary:
      typeof raw.hero_cta_secondary === 'string' &&
      raw.hero_cta_secondary.trim()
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
    bundle_runway: sanitizeBundleRunway(raw.bundle_runway, defaults.bundle_runway),
    footer_about:
      typeof raw.footer_about === 'string' && raw.footer_about.trim()
        ? raw.footer_about.trim().slice(0, 400)
        : (defaults.footer_about ?? ''),
    footer_copyright:
      typeof raw.footer_copyright === 'string' && raw.footer_copyright.trim()
        ? raw.footer_copyright.trim().slice(0, 160)
        : (defaults.footer_copyright ?? ''),
    activeThemeId,
    customThemes,
  };
}

export function stripSiteSettings(
  raw: unknown,
  defaults: SiteSettings
): SiteSettings {
  return sanitizeSiteSettings(raw, defaults);
}

export function validateSiteSettingsInput(
  rawInput: unknown,
  defaults: SiteSettings
): ValidationResult<SiteSettings> {
  if (!isPlainObject(rawInput)) {
    return { ok: false, error: 'Site settings payload must be a JSON object.' };
  }
  const raw = stripPrototypePollutionKeys(rawInput);

  const stringFieldsSchema = z.object({
    hero_headline: safeString('Hero headline', 180),
    hero_highlight: safeString('Hero highlight', 120, { required: false })
      .nullable()
      .optional(),
    hero_subtitle: safeString('Hero subtitle', 500, { required: false })
      .nullable()
      .optional(),
    bkash_number: safeString('bKash number', 40, { required: false })
      .nullable()
      .optional(),
    nagad_number: safeString('Nagad number', 40, { required: false })
      .nullable()
      .optional(),
  });

  const parsed = stringFieldsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid site settings.',
    };
  }

  const d = parsed.data;
  const bkashNumber = d.bkash_number || defaults.bkash_number;
  if (d.bkash_number && !PHONE_NUMBER_REGEX.test(d.bkash_number)) {
    return { ok: false, error: 'bKash number must be a valid phone number.' };
  }

  const nagadNumber = d.nagad_number || defaults.nagad_number;
  if (d.nagad_number && !PHONE_NUMBER_REGEX.test(d.nagad_number)) {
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
    return {
      ok: false,
      error: 'Logo URL must be a valid uploaded path or https:// URL.',
    };
  }

  if (
    raw.favicon_url !== undefined &&
    raw.favicon_url !== null &&
    String(raw.favicon_url).trim() !== '' &&
    !isSafeProductMediaUrl(raw.favicon_url)
  ) {
    return {
      ok: false,
      error: 'Favicon URL must be a valid uploaded path or https:// URL.',
    };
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
        error:
          'Announcement link must be a relative /path or valid https:// URL.',
      };
    }
  }

  // Not sent, or null from a database row saved before this setting existed: the defaults apply
  if (raw.bundle_runway !== undefined && raw.bundle_runway !== null) {
    const runway = validateBundleRunwayInput(raw.bundle_runway);
    if (!runway.ok) return runway;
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
      const check = toValidationResult(
        storefrontThemePresetSchema.safeParse(raw.customThemes[i])
      );
      if (!check.ok) {
        return {
          ok: false,
          error: `Theme #${i + 1}: ${check.error}`,
        };
      }
      if (seenIds.has(check.data.id)) {
        return {
          ok: false,
          error: `Duplicate theme ID "${check.data.id}".`,
        };
      }
      seenIds.add(check.data.id);
      validatedCustomThemes.push({ ...check.data, isBuiltin: false });
    }
  } else if (Array.isArray(defaults.customThemes)) {
    validatedCustomThemes = defaults.customThemes;
  }

  let validatedActiveThemeId = defaults.activeThemeId ?? DEFAULT_THEME_ID;
  if (raw.activeThemeId !== undefined && raw.activeThemeId !== null) {
    const idCheck = toValidationResult(
      recordIdSchema.safeParse(raw.activeThemeId)
    );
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
      hero_headline: d.hero_headline,
      hero_highlight: d.hero_highlight || defaults.hero_highlight,
      hero_subtitle: d.hero_subtitle || defaults.hero_subtitle,
      bkash_number: bkashNumber,
      nagad_number: nagadNumber,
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
