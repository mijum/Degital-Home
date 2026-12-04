import type { CSSProperties } from 'react';
import type {
  SiteSettings,
  StorefrontThemeBaseMode,
  StorefrontThemeGlassIntensity,
  StorefrontThemePreset,
} from '@/types/store';

export const STRICT_HEX_6_REGEX = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_THEME_ID = 'apple-pearlescent-light';

export const BUILTIN_THEMES: StorefrontThemePreset[] = [
  {
    id: 'apple-pearlescent-light',
    name: 'Apple Pearlescent Light',
    baseMode: 'light',
    primaryColor: '#4F46E5',
    secondaryColor: '#EC4899',
    auroraColors: ['#6366F1', '#06B6D4', '#EC4899'],
    glassIntensity: 'balanced',
    isBuiltin: true,
  },
  {
    id: 'glacier-midnight-dark',
    name: 'Glacier Midnight Dark',
    baseMode: 'dark',
    primaryColor: '#0EA5E9',
    secondaryColor: '#6366F1',
    auroraColors: ['#0284C7', '#1E3A8A', '#0F766E'],
    glassIntensity: 'deep',
    isBuiltin: true,
  },
  {
    id: 'emerald-cyber-mint',
    name: 'Emerald Cyber Mint',
    baseMode: 'dark',
    primaryColor: '#10B981',
    secondaryColor: '#06B6D4',
    auroraColors: ['#10B981', '#14B8A6', '#0EA5E9'],
    glassIntensity: 'balanced',
    isBuiltin: true,
  },
  {
    id: 'crimson-cinema-glow',
    name: 'Crimson Cinema Glow',
    baseMode: 'dark',
    primaryColor: '#E50914',
    secondaryColor: '#F43F5E',
    auroraColors: ['#E11D48', '#EC4899', '#F97316'],
    glassIntensity: 'deep',
    isBuiltin: true,
  },
  {
    id: 'royal-sunset-gold',
    name: 'Royal Sunset Gold',
    baseMode: 'light',
    primaryColor: '#D97706',
    secondaryColor: '#7C3AED',
    auroraColors: ['#F59E0B', '#FB7185', '#8B5CF6'],
    glassIntensity: 'balanced',
    isBuiltin: true,
  },
];

export function isValidHex6(value: unknown): value is string {
  return typeof value === 'string' && STRICT_HEX_6_REGEX.test(value.trim());
}

export function hexToRgba(hex: string, alpha: number): string {
  const safeHex = isValidHex6(hex) ? hex.trim() : '#4F46E5';
  const r = Number.parseInt(safeHex.slice(1, 3), 16);
  const g = Number.parseInt(safeHex.slice(3, 5), 16);
  const b = Number.parseInt(safeHex.slice(5, 7), 16);
  const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 1));
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

export function resolveActiveTheme(
  settings?: Partial<SiteSettings> | null
): StorefrontThemePreset {
  const allThemes: StorefrontThemePreset[] = [
    ...BUILTIN_THEMES,
    ...(settings?.customThemes ?? []),
  ];
  const targetId = settings?.activeThemeId;
  if (targetId) {
    const found = allThemes.find((t) => t.id === targetId);
    if (found) return found;
  }
  return BUILTIN_THEMES[0];
}

export function getAllAvailableThemes(
  settings?: Partial<SiteSettings> | null
): StorefrontThemePreset[] {
  return [...BUILTIN_THEMES, ...(settings?.customThemes ?? [])];
}

interface GlassProfileTokens {
  glassTint: string;
  glassBorder: string;
  glassPillBg: string;
  glassInsetBg: string;
  glassBlurPx: number;
}

export function getGlassProfile(
  baseMode: StorefrontThemeBaseMode,
  intensity: StorefrontThemeGlassIntensity
): GlassProfileTokens {
  if (baseMode === 'dark') {
    if (intensity === 'subtle') {
      return {
        glassTint: 'rgba(15, 23, 42, 0.38)',
        glassBorder: 'rgba(255, 255, 255, 0.13)',
        glassPillBg: 'rgba(30, 41, 59, 0.44)',
        glassInsetBg: 'rgba(15, 23, 42, 0.34)',
        glassBlurPx: 14,
      };
    }
    if (intensity === 'deep') {
      return {
        glassTint: 'rgba(10, 16, 30, 0.72)',
        glassBorder: 'rgba(255, 255, 255, 0.22)',
        glassPillBg: 'rgba(24, 34, 54, 0.78)',
        glassInsetBg: 'rgba(10, 16, 30, 0.62)',
        glassBlurPx: 30,
      };
    }
    return {
      glassTint: 'rgba(15, 23, 42, 0.56)',
      glassBorder: 'rgba(255, 255, 255, 0.17)',
      glassPillBg: 'rgba(30, 41, 59, 0.62)',
      glassInsetBg: 'rgba(15, 23, 42, 0.48)',
      glassBlurPx: 22,
    };
  }

  // Light Glass profiles
  if (intensity === 'subtle') {
    return {
      glassTint: 'rgba(255, 255, 255, 0.46)',
      glassBorder: 'rgba(255, 255, 255, 0.72)',
      glassPillBg: 'rgba(255, 255, 255, 0.56)',
      glassInsetBg: 'rgba(255, 255, 255, 0.4)',
      glassBlurPx: 14,
    };
  }
  if (intensity === 'deep') {
    return {
      glassTint: 'rgba(255, 255, 255, 0.78)',
      glassBorder: 'rgba(255, 255, 255, 0.94)',
      glassPillBg: 'rgba(255, 255, 255, 0.86)',
      glassInsetBg: 'rgba(255, 255, 255, 0.7)',
      glassBlurPx: 30,
    };
  }
  return {
    glassTint: 'rgba(255, 255, 255, 0.64)',
    glassBorder: 'rgba(255, 255, 255, 0.84)',
    glassPillBg: 'rgba(255, 255, 255, 0.74)',
    glassInsetBg: 'rgba(255, 255, 255, 0.54)',
    glassBlurPx: 22,
  };
}

export function buildAuroraBackgroundImage(theme: StorefrontThemePreset): string {
  const [c1, c2, c3] = theme.auroraColors;
  const isDark = theme.baseMode === 'dark';
  return [
    `radial-gradient(at 8% 6%, ${hexToRgba(c1, isDark ? 0.36 : 0.32)} 0px, transparent 48%)`,
    `radial-gradient(at 92% 8%, ${hexToRgba(c3, isDark ? 0.28 : 0.24)} 0px, transparent 44%)`,
    `radial-gradient(at 50% 42%, ${hexToRgba(c2, isDark ? 0.28 : 0.28)} 0px, transparent 52%)`,
    `radial-gradient(at 14% 84%, ${hexToRgba(c2, isDark ? 0.22 : 0.22)} 0px, transparent 48%)`,
    `radial-gradient(at 88% 82%, ${hexToRgba(c1, isDark ? 0.26 : 0.24)} 0px, transparent 46%)`,
  ].join(', ');
}

export function computeThemeCssVariables(
  theme: StorefrontThemePreset
): Record<string, string> {
  const safePrimary = isValidHex6(theme.primaryColor)
    ? theme.primaryColor.toUpperCase()
    : '#4F46E5';
  const safeSecondary = isValidHex6(theme.secondaryColor)
    ? theme.secondaryColor.toUpperCase()
    : '#EC4899';
  const safeAurora1 = isValidHex6(theme.auroraColors[0])
    ? theme.auroraColors[0].toUpperCase()
    : '#6366F1';
  const safeAurora2 = isValidHex6(theme.auroraColors[1])
    ? theme.auroraColors[1].toUpperCase()
    : '#06B6D4';
  const safeAurora3 = isValidHex6(theme.auroraColors[2])
    ? theme.auroraColors[2].toUpperCase()
    : '#EC4899';

  const normalized: StorefrontThemePreset = {
    ...theme,
    primaryColor: safePrimary,
    secondaryColor: safeSecondary,
    auroraColors: [safeAurora1, safeAurora2, safeAurora3],
  };

  const glass = getGlassProfile(normalized.baseMode, normalized.glassIntensity);
  const auroraImage = buildAuroraBackgroundImage(normalized);

  return {
    '--brand-primary': safePrimary,
    '--brand-secondary': safeSecondary,
    '--aurora-1': safeAurora1,
    '--aurora-2': safeAurora2,
    '--aurora-3': safeAurora3,
    '--aurora-image': auroraImage,
    '--glass-tint': glass.glassTint,
    '--glass-bg': glass.glassTint,
    '--glass-border': glass.glassBorder,
    '--glass-pill-bg': glass.glassPillBg,
    '--glass-inset-bg': glass.glassInsetBg,
    '--glass-blur': `${glass.glassBlurPx}px`,
    '--accent-color': safePrimary,
    '--chip-bg': hexToRgba(safePrimary, normalized.baseMode === 'dark' ? 0.22 : 0.12),
    '--scrollbar-thumb': hexToRgba(safePrimary, 0.42),
  };
}

export function buildValidatedThemeCss(theme: StorefrontThemePreset): string {
  const vars = computeThemeCssVariables(theme);
  const sharedKeys = [
    '--brand-primary',
    '--brand-secondary',
    '--aurora-1',
    '--aurora-2',
    '--aurora-3',
    '--aurora-image',
    '--glass-blur',
    '--accent-color',
    '--chip-bg',
    '--scrollbar-thumb',
  ] as const;
  const sharedLines = sharedKeys.map((k) => `${k}: ${vars[k]};`).join('\n  ');

  const lightGlass = getGlassProfile('light', theme.glassIntensity);
  const darkGlass = getGlassProfile('dark', theme.glassIntensity);

  return `:root,
:root:is([data-theme="light"], .light),
:root:is([data-theme="dark"], .dark) {
  ${sharedLines}
}
:root:is([data-theme="light"], .light) {
  --glass-tint: ${lightGlass.glassTint};
  --glass-bg: ${lightGlass.glassTint};
  --glass-border: ${lightGlass.glassBorder};
  --glass-pill-bg: ${lightGlass.glassPillBg};
  --glass-inset-bg: ${lightGlass.glassInsetBg};
}
:root:is([data-theme="dark"], .dark) {
  --glass-tint: ${darkGlass.glassTint};
  --glass-bg: ${darkGlass.glassTint};
  --glass-border: ${darkGlass.glassBorder};
  --glass-pill-bg: ${darkGlass.glassPillBg};
  --glass-inset-bg: ${darkGlass.glassInsetBg};
}`;
}

export function buildThemePreviewStyle(
  theme: StorefrontThemePreset
): CSSProperties {
  return computeThemeCssVariables(theme) as unknown as CSSProperties;
}

export function slugifyThemeId(name: string, suffix?: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const cleanBase = base || 'custom-theme';
  return suffix ? `${cleanBase}-${suffix}`.slice(0, 72) : cleanBase;
}
