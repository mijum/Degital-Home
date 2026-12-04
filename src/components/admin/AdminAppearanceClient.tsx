'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  FolderOpen,
  Loader2,
  Megaphone,
  Moon,
  Palette,
  Plus,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { MediaLibraryModal } from '@/components/admin/MediaLibraryModal';
import { DEFAULT_SITE_SETTINGS } from '@/data/products';
import {
  BUILTIN_THEMES,
  DEFAULT_THEME_ID,
  buildAuroraBackgroundImage,
  getGlassProfile,
  hexToRgba,
  isValidHex6,
  resolveActiveTheme,
  slugifyThemeId,
} from '@/lib/themes';
import type {
  SiteSettings,
  StorefrontThemeBaseMode,
  StorefrontThemeGlassIntensity,
  StorefrontThemePreset,
} from '@/types/store';

interface AdminAppearanceClientProps {
  initialSettings: SiteSettings;
}

const GLASS_INTENSITY_OPTIONS: {
  id: StorefrontThemeGlassIntensity;
  label: string;
  step: number;
  hint: string;
}[] = [
  { id: 'subtle', label: 'Subtle', step: 1, hint: '14px blur · Translucent' },
  { id: 'balanced', label: 'Balanced', step: 2, hint: '22px blur · Glossy' },
  { id: 'deep', label: 'Deep Frost', step: 3, hint: '30px blur · Rich Glass' },
];

interface ColorHexFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (nextHex: string) => void;
}

function ColorHexField({ id, label, value, onChange }: ColorHexFieldProps) {
  const safePickerValue = isValidHex6(value) ? value : '#4F46E5';
  return (
    <div>
      <label
        htmlFor={id}
        className="theme-text-primary block text-[11px] font-bold"
      >
        {label}
      </label>
      <div className="glass-inset mt-1 flex items-center gap-2 rounded-xl px-2.5 py-1.5">
        <input
          type="color"
          aria-label={`${label} color picker`}
          value={safePickerValue}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-7 w-8 cursor-pointer rounded-md border-0 bg-transparent p-0"
        />
        <input
          id={id}
          type="text"
          value={value}
          maxLength={7}
          placeholder="#4F46E5"
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="theme-text-primary w-full bg-transparent font-mono text-xs font-bold uppercase focus:outline-none"
        />
      </div>
    </div>
  );
}

function ThemeSwatchBar({ theme }: { theme: StorefrontThemePreset }) {
  const swatches = [
    theme.primaryColor,
    theme.secondaryColor,
    theme.auroraColors[0],
    theme.auroraColors[1],
    theme.auroraColors[2],
  ];
  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      {swatches.map((color, idx) => (
        <span
          key={`${color}-${idx}`}
          className="h-4 w-4 rounded-full ring-1 ring-white/40 shadow-sm"
          style={{ backgroundColor: isValidHex6(color) ? color : '#4F46E5' }}
        />
      ))}
    </div>
  );
}

function ThemeLivePreviewCard({ theme }: { theme: StorefrontThemePreset }) {
  const safePrimary = isValidHex6(theme.primaryColor)
    ? theme.primaryColor
    : '#4F46E5';
  const safeSecondary = isValidHex6(theme.secondaryColor)
    ? theme.secondaryColor
    : '#EC4899';
  const safeAurora1 = isValidHex6(theme.auroraColors[0])
    ? theme.auroraColors[0]
    : '#6366F1';
  const safeAurora2 = isValidHex6(theme.auroraColors[1])
    ? theme.auroraColors[1]
    : '#06B6D4';
  const safeAurora3 = isValidHex6(theme.auroraColors[2])
    ? theme.auroraColors[2]
    : '#EC4899';

  const normalized: StorefrontThemePreset = {
    ...theme,
    primaryColor: safePrimary,
    secondaryColor: safeSecondary,
    auroraColors: [safeAurora1, safeAurora2, safeAurora3],
  };

  const glass = getGlassProfile(normalized.baseMode, normalized.glassIntensity);
  const auroraBg = buildAuroraBackgroundImage(normalized);
  const isDark = normalized.baseMode === 'dark';

  return (
    <div
      data-testid="theme-live-preview"
      className="relative overflow-hidden rounded-[26px] border p-5 transition-colors duration-200"
      style={{
        backgroundColor: isDark ? '#070b14' : '#f4f6ff',
        backgroundImage: auroraBg,
        borderColor: isDark
          ? 'rgba(255,255,255,0.16)'
          : 'rgba(255,255,255,0.85)',
        color: isDark ? '#f8fafc' : '#0b1120',
      }}
    >
      {/* Decorative aurora orbs behind preview content */}
      <div
        aria-hidden="true"
        className="pointer-events-none -right-8 -top-8 absolute h-40 w-40 rounded-full blur-2xl"
        style={{ backgroundColor: hexToRgba(safeAurora1, 0.38) }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none -bottom-10 left-4 absolute h-40 w-40 rounded-full blur-2xl"
        style={{ backgroundColor: hexToRgba(safeAurora3, 0.3) }}
      />

      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider"
            style={{
              backgroundColor: glass.glassPillBg,
              border: `1px solid ${glass.glassBorder}`,
              color: safePrimary,
              backdropFilter: `blur(${glass.glassBlurPx}px)`,
            }}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Live Storefront Preview</span>
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: glass.glassPillBg,
              border: `1px solid ${glass.glassBorder}`,
            }}
          >
            {isDark ? 'Dark Glass' : 'Light Glass'} · {glass.glassBlurPx}px blur
          </span>
        </div>

        <div className="space-y-1">
          <p className="text-lg font-extrabold leading-tight tracking-tight">
            All Favorite Plans,{' '}
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage: `linear-gradient(90deg, ${safePrimary}, ${safeSecondary}, ${safeAurora2})`,
              }}
            >
              One Digital Home
            </span>
          </p>
          <p
            className="text-[11px] font-medium"
            style={{ color: isDark ? '#94a3b8' : '#334155' }}
          >
            Previewing &ldquo;{normalized.name || 'Custom Theme'}&rdquo; across
            aurora canvas, frosted glass, and CTAs.
          </p>
        </div>

        {/* Mini Glass Product Card */}
        <div
          className="rounded-2xl p-4"
          style={{
            background: glass.glassTint,
            border: `1px solid ${glass.glassBorder}`,
            backdropFilter: `blur(${glass.glassBlurPx}px) saturate(165%)`,
            WebkitBackdropFilter: `blur(${glass.glassBlurPx}px) saturate(165%)`,
            boxShadow: `inset 0 1px 0 ${
              isDark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.92)'
            }, 0 16px 32px -12px ${hexToRgba(safePrimary, 0.28)}`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: isDark ? '#94a3b8' : '#64748b' }}
              >
                Streaming · 4K UHD
              </span>
              <h4 className="text-sm font-extrabold">Netflix Premium 4K</h4>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white"
              style={{
                backgroundImage: `linear-gradient(135deg, ${safePrimary}, ${safeSecondary})`,
              }}
            >
              Most Popular
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <div>
              <span
                className="block text-[10px] font-bold"
                style={{ color: isDark ? '#94a3b8' : '#64748b' }}
              >
                Starting at
              </span>
              <span className="text-lg font-extrabold tabular-nums">
                ৳350
                <span className="text-[11px] font-semibold opacity-70">/mo</span>
              </span>
            </div>

            <span
              className="inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold text-white"
              style={{
                backgroundImage: `linear-gradient(135deg, ${safePrimary}, ${safeSecondary})`,
                boxShadow: `0 10px 22px -6px ${hexToRgba(safePrimary, 0.55)}`,
              }}
            >
              <span>Buy Now</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminAppearanceClient({
  initialSettings,
}: AdminAppearanceClientProps) {
  const router = useRouter();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);

  // Theme studio state
  const [activeThemeId, setActiveThemeId] = useState<string>(
    initialSettings.activeThemeId ?? DEFAULT_THEME_ID
  );
  const [customThemes, setCustomThemes] = useState<StorefrontThemePreset[]>(
    initialSettings.customThemes ?? []
  );
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('Eid Special Gold');
  const [draftBaseMode, setDraftBaseMode] =
    useState<StorefrontThemeBaseMode>('light');
  const [draftPrimary, setDraftPrimary] = useState('#D97706');
  const [draftSecondary, setDraftSecondary] = useState('#7C3AED');
  const [draftAurora1, setDraftAurora1] = useState('#F59E0B');
  const [draftAurora2, setDraftAurora2] = useState('#10B981');
  const [draftAurora3, setDraftAurora3] = useState('#8B5CF6');
  const [draftIntensity, setDraftIntensity] =
    useState<StorefrontThemeGlassIntensity>('balanced');

  // Existing appearance/branding state
  const [siteName, setSiteName] = useState(
    initialSettings.site_name ??
      DEFAULT_SITE_SETTINGS.site_name ??
      'Digital Home'
  );
  const [siteTagline, setSiteTagline] = useState(
    initialSettings.site_tagline ?? DEFAULT_SITE_SETTINGS.site_tagline ?? ''
  );
  const [logoUrl, setLogoUrl] = useState(initialSettings.logo_url ?? '');
  const [faviconUrl, setFaviconUrl] = useState(
    initialSettings.favicon_url ?? ''
  );
  const [defaultTheme, setDefaultTheme] = useState<'system' | 'light' | 'dark'>(
    initialSettings.default_theme ?? 'system'
  );
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    Boolean(initialSettings.announcement_enabled)
  );
  const [announcementText, setAnnouncementText] = useState(
    initialSettings.announcement_text ??
      DEFAULT_SITE_SETTINGS.announcement_text ??
      ''
  );
  const [announcementLink, setAnnouncementLink] = useState(
    initialSettings.announcement_link ??
      DEFAULT_SITE_SETTINGS.announcement_link ??
      '/products'
  );
  const [showFloatingSupport, setShowFloatingSupport] = useState(
    initialSettings.show_floating_support ?? true
  );

  const [mediaTarget, setMediaTarget] = useState<'logo' | 'favicon' | null>(
    null
  );
  const [uploading, setUploading] = useState<'logo' | 'favicon' | null>(null);
  const [saving, setSaving] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const draftTheme: StorefrontThemePreset = useMemo(
    () => ({
      id: editingCustomId || slugifyThemeId(draftName, 'preview'),
      name: draftName.trim() || 'Custom Theme',
      baseMode: draftBaseMode,
      primaryColor: draftPrimary,
      secondaryColor: draftSecondary,
      auroraColors: [draftAurora1, draftAurora2, draftAurora3],
      glassIntensity: draftIntensity,
      isBuiltin: false,
    }),
    [
      editingCustomId,
      draftName,
      draftBaseMode,
      draftPrimary,
      draftSecondary,
      draftAurora1,
      draftAurora2,
      draftAurora3,
      draftIntensity,
    ]
  );

  const activeResolvedTheme = useMemo(
    () => resolveActiveTheme({ activeThemeId, customThemes }),
    [activeThemeId, customThemes]
  );

  const persistThemeState = async (
    nextActiveId: string,
    nextCustomThemes: StorefrontThemePreset[],
    nextDefaultMode: 'system' | 'light' | 'dark',
    successMessage: string
  ) => {
    setThemeBusy(true);
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activeThemeId: nextActiveId,
          customThemes: nextCustomThemes,
          default_theme: nextDefaultMode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        site_settings?: SiteSettings;
      };
      if (!res.ok) {
        setError(json.error || 'Failed to update storefront theme.');
        return false;
      }
      setActiveThemeId(json.site_settings?.activeThemeId ?? nextActiveId);
      setCustomThemes(json.site_settings?.customThemes ?? nextCustomThemes);
      setDefaultTheme(json.site_settings?.default_theme ?? nextDefaultMode);
      setStatus(successMessage);
      router.refresh();
      return true;
    } catch {
      setError('Network error updating storefront theme.');
      return false;
    } finally {
      setThemeBusy(false);
    }
  };

  const handleApplyPreset = async (theme: StorefrontThemePreset) => {
    await persistThemeState(
      theme.id,
      customThemes,
      theme.baseMode,
      `Applied "${theme.name}" live across the storefront!`
    );
  };

  const loadThemeIntoBuilder = (
    source: StorefrontThemePreset,
    mode: 'edit' | 'duplicate'
  ) => {
    setError('');
    setStatus('');
    if (mode === 'edit' && !source.isBuiltin) {
      setEditingCustomId(source.id);
      setDraftName(source.name);
    } else {
      setEditingCustomId(null);
      setDraftName(`${source.name} Copy`.slice(0, 58));
    }
    setDraftBaseMode(source.baseMode);
    setDraftPrimary(source.primaryColor);
    setDraftSecondary(source.secondaryColor);
    setDraftAurora1(source.auroraColors[0]);
    setDraftAurora2(source.auroraColors[1]);
    setDraftAurora3(source.auroraColors[2]);
    setDraftIntensity(source.glassIntensity);
  };

  const validateDraftColors = (): boolean => {
    if (!draftName.trim()) {
      setError('Please enter a name for your custom theme.');
      return false;
    }
    const fields: [string, string][] = [
      ['Primary Accent Color', draftPrimary],
      ['Secondary Gradient Accent', draftSecondary],
      ['Aurora Orb #1', draftAurora1],
      ['Aurora Orb #2', draftAurora2],
      ['Aurora Orb #3', draftAurora3],
    ];
    for (const [label, val] of fields) {
      if (!isValidHex6(val)) {
        setError(
          `${label} must be a valid 6-digit hex color like #4F46E5 (received "${val}").`
        );
        return false;
      }
    }
    return true;
  };

  const handleSaveCustomTheme = async (activateNow: boolean) => {
    if (!validateDraftColors()) return;

    const builtinIds = new Set(BUILTIN_THEMES.map((t) => t.id));
    let targetId = editingCustomId;
    if (!targetId) {
      const candidateBase = slugifyThemeId(draftName);
      const taken = new Set([
        ...builtinIds,
        ...customThemes.map((t) => t.id),
      ]);
      targetId = taken.has(candidateBase)
        ? slugifyThemeId(draftName, Date.now().toString(36).slice(-4))
        : candidateBase;
    }

    const cleanPreset: StorefrontThemePreset = {
      id: targetId,
      name: draftName.trim().slice(0, 60),
      baseMode: draftBaseMode,
      primaryColor: draftPrimary.trim().toUpperCase(),
      secondaryColor: draftSecondary.trim().toUpperCase(),
      auroraColors: [
        draftAurora1.trim().toUpperCase(),
        draftAurora2.trim().toUpperCase(),
        draftAurora3.trim().toUpperCase(),
      ],
      glassIntensity: draftIntensity,
      isBuiltin: false,
    };

    const nextList = customThemes.some((t) => t.id === cleanPreset.id)
      ? customThemes.map((t) => (t.id === cleanPreset.id ? cleanPreset : t))
      : [...customThemes, cleanPreset];

    const nextActiveId = activateNow ? cleanPreset.id : activeThemeId;
    const nextDefaultMode = activateNow ? cleanPreset.baseMode : defaultTheme;

    const ok = await persistThemeState(
      nextActiveId,
      nextList,
      nextDefaultMode,
      activateNow
        ? `Saved "${cleanPreset.name}" and activated it on the storefront!`
        : `Saved "${cleanPreset.name}" to your custom themes library.`
    );
    if (ok) {
      setEditingCustomId(null);
    }
  };

  const handleDeleteCustomTheme = async (theme: StorefrontThemePreset) => {
    const nextList = customThemes.filter((t) => t.id !== theme.id);
    const deletedWasActive = activeThemeId === theme.id;
    const nextActiveId = deletedWasActive ? DEFAULT_THEME_ID : activeThemeId;
    const nextDefaultMode = deletedWasActive
      ? BUILTIN_THEMES[0].baseMode
      : defaultTheme;

    if (editingCustomId === theme.id) {
      setEditingCustomId(null);
    }

    await persistThemeState(
      nextActiveId,
      nextList,
      nextDefaultMode,
      deletedWasActive
        ? `Deleted "${theme.name}" and reverted storefront to "${BUILTIN_THEMES[0].name}".`
        : `Deleted custom theme "${theme.name}".`
    );
  };

  const handleUpload = async (target: 'logo' | 'favicon', file?: File) => {
    if (!file) return;
    setUploading(target);
    setError('');
    try {
      const formData = new FormData();
      formData.append('kind', 'icon');
      formData.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.url) {
        setError(json.error || 'Upload failed.');
        return;
      }
      if (target === 'logo') setLogoUrl(json.url);
      else setFaviconUrl(json.url);
    } catch {
      setError('Network error uploading brand asset.');
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus('');
    setError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          site_name: siteName,
          site_tagline: siteTagline,
          logo_url: logoUrl.trim() || undefined,
          favicon_url: faviconUrl.trim() || undefined,
          default_theme: defaultTheme,
          announcement_enabled: announcementEnabled,
          announcement_text: announcementText,
          announcement_link: announcementLink,
          show_floating_support: showFloatingSupport,
          activeThemeId,
          customThemes,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to save appearance settings.');
        return;
      }
      setStatus('Appearance, branding, theme, and announcement settings saved!');
      router.refresh();
    } catch {
      setError('Network error saving appearance settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="theme-text-primary flex items-center gap-2 text-xl font-extrabold">
            <Palette className="theme-text-accent h-5 w-5" aria-hidden="true" />
            <span>Appearance, Theme Studio &amp; Branding</span>
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Switch curated glass presets, design &amp; save custom aurora
            themes, and manage branding &amp; announcement banners.
          </p>
        </div>

        <div className="glass-pill flex items-center gap-2.5 rounded-full px-3.5 py-2">
          <ThemeSwatchBar theme={activeResolvedTheme} />
          <span className="theme-text-primary text-xs font-extrabold">
            Active: {activeResolvedTheme.name}
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="glass-card rounded-2xl px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          {error}
        </div>
      )}

      {status && (
        <div
          role="status"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </div>
      )}

      {/* 1. Built-In Curated Theme Presets */}
      <section className="glass-card space-y-4 rounded-3xl p-6">
        <div>
          <h2 className="theme-text-primary text-base font-extrabold">
            Built-In Curated Theme Presets
          </h2>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Activate a handcrafted Liquid Glass palette with 1 click or
            duplicate any preset to customize it.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BUILTIN_THEMES.map((preset) => {
            const isActive = activeThemeId === preset.id;
            return (
              <article
                key={preset.id}
                data-theme-preset={preset.id}
                className={`glass-inset flex flex-col justify-between gap-4 rounded-2xl p-4 transition-transform duration-150 ${
                  isActive ? 'ring-2 ring-indigo-500/70' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <ThemeSwatchBar theme={preset} />
                    <span className="theme-chip inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                      {preset.baseMode === 'dark' ? (
                        <Moon className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Sun className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>
                        {preset.baseMode === 'dark' ? 'Dark Glass' : 'Light Glass'}
                      </span>
                    </span>
                  </div>

                  <div>
                    <h3 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold">
                      <span>{preset.name}</span>
                      {isActive && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                          Active
                        </span>
                      )}
                    </h3>
                    <p className="theme-text-muted text-[11px] capitalize">
                      {preset.glassIntensity} frost · {preset.primaryColor}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={themeBusy}
                    onClick={() => void handleApplyPreset(preset)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition-transform active:scale-[0.97] disabled:opacity-60 ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30'
                        : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                    }`}
                  >
                    {isActive && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{isActive ? 'Active Theme' : 'Apply Theme'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadThemeIntoBuilder(preset, 'duplicate')}
                    title="Duplicate preset to editor"
                    aria-label={`Duplicate ${preset.name}`}
                    className="glass-pill theme-text-secondary inline-flex h-8 w-8 items-center justify-center rounded-full"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 2. Saved Custom Themes Library */}
      <section className="glass-card space-y-4 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="theme-text-primary text-base font-extrabold">
              Saved Custom Themes ({customThemes.length})
            </h2>
            <p className="theme-text-muted mt-0.5 text-xs font-medium">
              Your saved custom themes can be applied, tweaked, or deleted
              anytime.
            </p>
          </div>
        </div>

        {customThemes.length === 0 ? (
          <div className="glass-inset rounded-2xl p-6 text-center">
            <p className="theme-text-secondary text-xs font-semibold">
              No custom themes saved yet. Use the Custom Theme Studio below to
              create your first bespoke storefront theme!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {customThemes.map((theme) => {
              const isActive = activeThemeId === theme.id;
              return (
                <article
                  key={theme.id}
                  data-custom-theme={theme.id}
                  className={`glass-inset flex flex-col justify-between gap-4 rounded-2xl p-4 ${
                    isActive ? 'ring-2 ring-indigo-500/70' : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <ThemeSwatchBar theme={theme} />
                      <span className="theme-chip rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                        {theme.baseMode === 'dark' ? 'Dark Glass' : 'Light Glass'}
                      </span>
                    </div>

                    <div>
                      <h3 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold">
                        <span>{theme.name}</span>
                        {isActive && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                            Active
                          </span>
                        )}
                      </h3>
                      <p className="theme-text-muted text-[11px] capitalize">
                        {theme.glassIntensity} frost · {theme.primaryColor} →{' '}
                        {theme.secondaryColor}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={themeBusy}
                      onClick={() => void handleApplyPreset(theme)}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full py-2 text-xs font-bold transition-transform active:scale-[0.97] disabled:opacity-60 ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30'
                          : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white'
                      }`}
                    >
                      {isActive && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      <span>{isActive ? 'Active' : 'Apply Theme'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => loadThemeIntoBuilder(theme, 'edit')}
                      aria-label={`Edit ${theme.name}`}
                      className="glass-pill theme-text-primary flex h-8 w-8 items-center justify-center rounded-full"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => loadThemeIntoBuilder(theme, 'duplicate')}
                      aria-label={`Duplicate ${theme.name}`}
                      className="glass-pill theme-text-secondary flex h-8 w-8 items-center justify-center rounded-full"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={themeBusy}
                      onClick={() => void handleDeleteCustomTheme(theme)}
                      aria-label={`Delete Custom Theme ${theme.name}`}
                      className="glass-inset flex h-8 w-8 items-center justify-center rounded-full text-rose-500 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Custom Theme Studio + Live Mini Storefront Preview */}
      <section className="glass-card space-y-5 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="theme-text-primary text-base font-extrabold">
              {editingCustomId
                ? `Editing Custom Theme: "${draftName}"`
                : 'Custom Theme Studio — Create New Theme'}
            </h2>
            <p className="theme-text-muted mt-0.5 text-xs font-medium">
              Pick brand &amp; 3-stop aurora hex colors, adjust glass frost,
              and preview live before saving or applying.
            </p>
          </div>
          {editingCustomId && (
            <button
              type="button"
              onClick={() => setEditingCustomId(null)}
              className="glass-pill theme-text-secondary rounded-full px-4 py-1.5 text-xs font-bold"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Builder Controls */}
          <div className="space-y-4 lg:col-span-7">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="custom-theme-name"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Theme Name *
                </label>
                <input
                  id="custom-theme-name"
                  type="text"
                  maxLength={60}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder='e.g. "Eid Special Gold" or "Neon Gaming"'
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-semibold"
                />
              </div>

              <div>
                <span className="theme-text-primary block text-xs font-bold">
                  Base Glass Mode
                </span>
                <div className="glass-inset mt-1 grid h-10 grid-cols-2 gap-1 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setDraftBaseMode('light')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                      draftBaseMode === 'light'
                        ? 'bg-indigo-600 text-white'
                        : 'theme-text-secondary'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Light Glass</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftBaseMode('dark')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                      draftBaseMode === 'dark'
                        ? 'bg-indigo-600 text-white'
                        : 'theme-text-secondary'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dark Glass</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ColorHexField
                id="theme-primary-hex"
                label="Primary Accent Color"
                value={draftPrimary}
                onChange={setDraftPrimary}
              />
              <ColorHexField
                id="theme-secondary-hex"
                label="Secondary Gradient Accent"
                value={draftSecondary}
                onChange={setDraftSecondary}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <ColorHexField
                id="theme-aurora1-hex"
                label="Aurora Orb #1"
                value={draftAurora1}
                onChange={setDraftAurora1}
              />
              <ColorHexField
                id="theme-aurora2-hex"
                label="Aurora Orb #2"
                value={draftAurora2}
                onChange={setDraftAurora2}
              />
              <ColorHexField
                id="theme-aurora3-hex"
                label="Aurora Orb #3"
                value={draftAurora3}
                onChange={setDraftAurora3}
              />
            </div>

            {/* Glass Surface Opacity & Blur Intensity Slider */}
            <div className="glass-inset space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="theme-glass-slider"
                  className="theme-text-primary text-xs font-extrabold"
                >
                  Glass Surface Opacity &amp; Blur Intensity
                </label>
                <span className="theme-chip rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                  {
                    GLASS_INTENSITY_OPTIONS.find(
                      (o) => o.id === draftIntensity
                    )?.label
                  }{' '}
                  (
                  {
                    GLASS_INTENSITY_OPTIONS.find(
                      (o) => o.id === draftIntensity
                    )?.hint
                  }
                  )
                </span>
              </div>

              <input
                id="theme-glass-slider"
                type="range"
                min={1}
                max={3}
                step={1}
                value={
                  GLASS_INTENSITY_OPTIONS.find((o) => o.id === draftIntensity)
                    ?.step ?? 2
                }
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDraftIntensity(
                    val === 1 ? 'subtle' : val === 3 ? 'deep' : 'balanced'
                  );
                }}
                className="w-full cursor-pointer accent-indigo-600"
              />

              <div className="grid grid-cols-3 gap-2">
                {GLASS_INTENSITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraftIntensity(opt.id)}
                    className={`rounded-xl py-1.5 text-xs font-bold transition-colors ${
                      draftIntensity === opt.id
                        ? 'bg-indigo-600 text-white'
                        : 'glass-pill theme-text-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={themeBusy}
                onClick={() => void handleSaveCustomTheme(true)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition-transform active:scale-[0.97] disabled:opacity-60"
              >
                {themeBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {editingCustomId ? 'Update & Apply Theme' : 'Save & Apply Theme'}
                </span>
              </button>

              <button
                type="button"
                disabled={themeBusy}
                onClick={() => void handleSaveCustomTheme(false)}
                className="glass-pill theme-text-primary inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold transition-transform active:scale-[0.97] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{editingCustomId ? 'Save Changes' : 'Save to Library'}</span>
              </button>
            </div>
          </div>

          {/* Live Mini Storefront Preview Card */}
          <div className="lg:col-span-5">
            <ThemeLivePreviewCard theme={draftTheme} />
          </div>
        </div>
      </section>

      {/* 4. Preserved Storefront Branding, Assets & Announcement Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="theme-text-primary text-base font-extrabold">
              Store Identity, Assets &amp; Announcement Banner
            </h2>
            <p className="theme-text-muted text-xs font-medium">
              Site title, SEO tagline, logo/favicon, top banner, and support
              dock settings.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition-transform active:scale-[0.97] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{saving ? 'Saving...' : 'Save Appearance'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Identity */}
          <div className="glass-card space-y-4 rounded-3xl p-6">
            <h3 className="theme-text-primary text-sm font-extrabold">
              Store Identity &amp; Visitor Fallback
            </h3>

            <div>
              <label
                htmlFor="app-site-name"
                className="theme-text-primary block text-xs font-bold"
              >
                Site Name
              </label>
              <input
                id="app-site-name"
                required
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="app-tagline"
                className="theme-text-primary block text-xs font-bold"
              >
                SEO Tagline
              </label>
              <input
                id="app-tagline"
                value={siteTagline}
                onChange={(e) => setSiteTagline(e.target.value)}
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="app-theme"
                className="theme-text-primary block text-xs font-bold"
              >
                Default Visitor Color Mode
              </label>
              <select
                id="app-theme"
                value={defaultTheme}
                onChange={(e) =>
                  setDefaultTheme(
                    e.target.value as 'system' | 'light' | 'dark'
                  )
                }
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-bold"
              >
                <option value="system" className="bg-[Canvas] text-[CanvasText]">
                  System Preference (Auto)
                </option>
                <option value="light" className="bg-[Canvas] text-[CanvasText]">
                  Pearlescent Light
                </option>
                <option value="dark" className="bg-[Canvas] text-[CanvasText]">
                  Glacier Dark
                </option>
              </select>
            </div>

            <label className="glass-inset flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-primary text-xs font-bold">
                Show Floating 24/7 Support Dock
              </span>
              <input
                type="checkbox"
                checked={showFloatingSupport}
                onChange={(e) => setShowFloatingSupport(e.target.checked)}
              />
            </label>
          </div>

          {/* Announcement Banner */}
          <div className="glass-card space-y-4 rounded-3xl p-6">
            <h3 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold">
              <Megaphone className="theme-text-accent h-4 w-4" aria-hidden="true" />
              <span>Announcement Top Banner</span>
            </h3>

            <label className="glass-inset flex cursor-pointer items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-primary text-xs font-bold">
                Enable Announcement Strip Above Navbar
              </span>
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => setAnnouncementEnabled(e.target.checked)}
              />
            </label>

            <div>
              <label
                htmlFor="app-ann-text"
                className="theme-text-primary block text-xs font-bold"
              >
                Banner Text
              </label>
              <input
                id="app-ann-text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Flash Deal: Up to 30% OFF 6M & 1Y Plans"
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="app-ann-link"
                className="theme-text-primary block text-xs font-bold"
              >
                Optional Click Link (relative path or https://)
              </label>
              <input
                id="app-ann-link"
                value={announcementLink}
                onChange={(e) => setAnnouncementLink(e.target.value)}
                placeholder="/products"
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
              />
            </div>
          </div>

          {/* Custom Logo */}
          <div className="glass-card space-y-3 rounded-3xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="theme-text-primary text-sm font-extrabold">
                  Navbar Logo Image
                </h3>
                <p className="theme-text-muted text-[11px]">
                  Replaces the default Sparkles icon when provided.
                </p>
              </div>
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt="Site logo preview"
                  className="h-10 w-10 rounded-xl object-contain ring-1 ring-white/25"
                />
              )}
            </div>

            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                void handleUpload('logo', f);
              }}
              className="sr-only"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={uploading !== null}
                onClick={() => logoInputRef.current?.click()}
                className="glass-pill theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {uploading === 'logo' ? 'Uploading...' : 'Upload Logo'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMediaTarget('logo')}
                className="glass-pill theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Media Library</span>
              </button>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="rounded-full bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-500"
                >
                  Reset
                </button>
              )}
            </div>

            <input
              type="text"
              aria-label="Logo URL"
              placeholder="Paste /api/uploads/... or https://..."
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              className="glass-inset theme-text-primary h-9 w-full rounded-xl px-3 text-xs font-medium"
            />
          </div>

          {/* Custom Favicon */}
          <div className="glass-card space-y-3 rounded-3xl p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="theme-text-primary text-sm font-extrabold">
                  Browser Favicon
                </h3>
                <p className="theme-text-muted text-[11px]">
                  Recommended square PNG or SVG (32x32 or 64x64).
                </p>
              </div>
              {faviconUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={faviconUrl}
                  alt="Favicon preview"
                  className="h-9 w-9 rounded-lg object-contain ring-1 ring-white/25"
                />
              )}
            </div>

            <input
              ref={faviconInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                void handleUpload('favicon', f);
              }}
              className="sr-only"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={uploading !== null}
                onClick={() => faviconInputRef.current?.click()}
                className="glass-pill theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {uploading === 'favicon' ? 'Uploading...' : 'Upload Favicon'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMediaTarget('favicon')}
                className="glass-pill theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Media Library</span>
              </button>
              {faviconUrl && (
                <button
                  type="button"
                  onClick={() => setFaviconUrl('')}
                  className="rounded-full bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-500"
                >
                  Reset
                </button>
              )}
            </div>

            <input
              type="text"
              aria-label="Favicon URL"
              placeholder="Paste /api/uploads/... or https://..."
              value={faviconUrl}
              onChange={(e) => setFaviconUrl(e.target.value)}
              className="glass-inset theme-text-primary h-9 w-full rounded-xl px-3 text-xs font-medium"
            />
          </div>
        </div>
      </form>

      <MediaLibraryModal
        isOpen={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        title={
          mediaTarget === 'logo' ? 'Select Navbar Logo' : 'Select Favicon Image'
        }
        onSelect={(url) => {
          if (mediaTarget === 'logo') setLogoUrl(url);
          else if (mediaTarget === 'favicon') setFaviconUrl(url);
          setMediaTarget(null);
        }}
      />
    </div>
  );
}
