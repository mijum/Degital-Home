import { z } from 'zod';
import {
  assertNoPrototypePollution,
  isPlainObject,
  isSafeRecordId,
  recordIdSchema,
  safeString,
  strictHex6Schema,
  STRICT_HEX_6_REGEX,
} from './primitives';

export const storefrontThemeBaseModeSchema = z.enum(['light', 'dark']);
export const storefrontThemeGlassIntensitySchema = z.enum([
  'subtle',
  'balanced',
  'deep',
]);

export const storefrontThemePresetSchema = assertNoPrototypePollution(
  z.object({
    id: recordIdSchema,
    name: safeString('Theme name', 60),
    baseMode: storefrontThemeBaseModeSchema,
    primaryColor: strictHex6Schema,
    secondaryColor: strictHex6Schema,
    auroraColors: z.tuple([
      strictHex6Schema,
      strictHex6Schema,
      strictHex6Schema,
    ]),
    glassIntensity: storefrontThemeGlassIntensitySchema,
    isBuiltin: z.boolean().optional(),
  }),
  'Theme preset must be an object.'
);

export type StorefrontThemeBaseMode = z.infer<
  typeof storefrontThemeBaseModeSchema
>;
export type StorefrontThemeGlassIntensity = z.infer<
  typeof storefrontThemeGlassIntensitySchema
>;
export type StorefrontThemePreset = z.infer<typeof storefrontThemePresetSchema>;

export function sanitizeThemePreset(raw: unknown): StorefrontThemePreset | null {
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
