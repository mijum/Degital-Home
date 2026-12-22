import { z } from 'zod';
import { RUNWAY_LIMITS } from '@/data/bundle-runway';
import {
  isPlainObject,
  recordIdSchema,
  safeString,
  stripPrototypePollutionKeys,
  type ValidationResult,
} from './primitives';

/** Settings of the home page's Bundle Runway, stored in `site_settings.bundle_runway`. */

const toggle = (label: string) => z.boolean({ message: `${label} must be on or off.` });

const range = (label: string, { min, max }: { min: number; max: number }) => {
  const message = `${label} must be a number from ${min} to ${max}.`;
  return z.number({ message }).min(min, message).max(max, message);
};

export const bundleSetupItemSchema = z.object({
  product_id: recordIdSchema,
  label: safeString('Device label', 40),
  x_pct: range('Pin position', { min: 0, max: 100 }),
  y_pct: range('Pin position', { min: 0, max: 100 }),
});

export const bundleSetupSchema = z.object({
  id: recordIdSchema,
  title: safeString('Title', 60),
  subtitle: safeString('Subtitle', 120),
  tag: safeString('Tag', 40),
  screen: z.enum(['tv', 'laptop'], { message: 'Main screen must be a TV or a laptop.' }),
  is_active: toggle('Show this setup'),
  items: z
    .array(bundleSetupItemSchema, { message: 'Each setup needs a list of plans.' })
    .length(RUNWAY_LIMITS.itemsPerSetup, `Each setup needs exactly ${RUNWAY_LIMITS.itemsPerSetup} plans.`)
    .refine(
      (items) => new Set(items.map((item) => item.product_id)).size === items.length,
      'Use each plan only once per setup.'
    ),
});

const sectionShape = {
  enabled: toggle('Show the section'),
  hide_on_mobile: toggle('Hide on phones'),
  eyebrow: safeString('Section label', 40),
  heading: safeString('Section heading', 80),
  description: safeString('Section description', 300, { required: false }),
  autoplay_ms: range('Time per setup', RUNWAY_LIMITS.autoplayMs),
  zoom_scale: range('Zoom', RUNWAY_LIMITS.zoomScale),
  pin_delay_ms: range('Pin delay', RUNWAY_LIMITS.pinDelayMs),
};

export const bundleRunwaySchema = z.object({
  ...sectionShape,
  setups: z
    .array(bundleSetupSchema, { message: 'Setups must be a list.' })
    .min(1, 'Keep at least one setup. To remove the section, turn it off instead.')
    .max(RUNWAY_LIMITS.maxSetups, `At most ${RUNWAY_LIMITS.maxSetups} setups can be stored.`)
    .refine(
      (setups) => new Set(setups.map((setup) => setup.id)).size === setups.length,
      'Two setups have the same ID.'
    ),
});

export type BundleSetupItem = z.infer<typeof bundleSetupItemSchema>;
export type BundleSetup = z.infer<typeof bundleSetupSchema>;
export type BundleRunwaySettings = z.infer<typeof bundleRunwaySchema>;

/** Strict check for what an admin sends. Errors name the setup they are about. */
export function validateBundleRunwayInput(raw: unknown): ValidationResult<BundleRunwaySettings> {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Bundle Runway settings must be a JSON object.' };
  }
  const parsed = bundleRunwaySchema.safeParse(stripPrototypePollutionKeys(raw));
  if (parsed.success) return { ok: true, data: parsed.data };
  const issue = parsed.error.issues[0];
  const [field, index] = issue.path;
  const where =
    field === 'setups' && typeof index === 'number' ? `Bundle Runway, setup ${index + 1}` : 'Bundle Runway';
  return { ok: false, error: `${where}: ${issue.message}` };
}

/** Lenient read of stored data: keeps every valid part and falls back to the defaults for the rest. */
export function sanitizeBundleRunway(
  raw: unknown,
  fallback: BundleRunwaySettings | undefined
): BundleRunwaySettings | undefined {
  if (!isPlainObject(raw)) return fallback;
  const clean = stripPrototypePollutionKeys(raw);
  const whole = bundleRunwaySchema.safeParse(clean);
  if (whole.success) return whole.data;
  if (!fallback) return undefined;

  const seen = new Set<string>();
  const setups = (Array.isArray(clean.setups) ? clean.setups : [])
    .map((setup) => bundleSetupSchema.safeParse(setup))
    .flatMap((result) => (result.success ? [result.data] : []))
    .filter((setup) => !seen.has(setup.id) && seen.add(setup.id))
    .slice(0, RUNWAY_LIMITS.maxSetups);
  const section = Object.fromEntries(
    Object.entries(sectionShape).flatMap(([key, schema]) => {
      const result = schema.safeParse(clean[key]);
      return result.success ? [[key, result.data]] : [];
    })
  );
  return { ...fallback, ...section, setups: setups.length > 0 ? setups : fallback.setups };
}
