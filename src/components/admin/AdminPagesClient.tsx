'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  LayoutTemplate,
  Loader2,
  Palette,
  Save,
} from 'lucide-react';
import { BundleRunwayEditor } from '@/components/admin/BundleRunwayEditor';
import { DEFAULT_BUNDLE_RUNWAY } from '@/data/bundle-runway';
import { DEFAULT_SITE_SETTINGS } from '@/data/products';
import {
  BUILTIN_THEMES,
  DEFAULT_THEME_ID,
  getAllAvailableThemes,
  resolveActiveTheme,
} from '@/lib/themes';
import type {
  BundleRunwaySettings,
  HowItWorksStepCopy,
  Product,
  SiteSettings,
  WhyChooseCardCopy,
} from '@/types/store';

interface AdminPagesClientProps {
  initialSettings: SiteSettings;
  products: Product[];
}

export function AdminPagesClient({
  initialSettings,
  products,
}: AdminPagesClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<'hero' | 'runway' | 'why' | 'how' | 'footer'>('hero');
  const [saving, setSaving] = useState(false);
  const [switchingTheme, setSwitchingTheme] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [activeThemeId, setActiveThemeId] = useState(
    initialSettings.activeThemeId ?? DEFAULT_THEME_ID
  );
  const customThemes = useMemo(
    () => initialSettings.customThemes ?? [],
    [initialSettings.customThemes]
  );
  const availableThemes = useMemo(
    () => getAllAvailableThemes({ activeThemeId, customThemes }),
    [activeThemeId, customThemes]
  );
  const activeTheme = useMemo(
    () => resolveActiveTheme({ activeThemeId, customThemes }),
    [activeThemeId, customThemes]
  );

  const [heroHeadline, setHeroHeadline] = useState(
    initialSettings.hero_headline
  );
  const [heroHighlight, setHeroHighlight] = useState(
    initialSettings.hero_highlight
  );
  const [heroSubtitle, setHeroSubtitle] = useState(
    initialSettings.hero_subtitle
  );
  const [badgeDelivery, setBadgeDelivery] = useState(
    initialSettings.hero_badge_delivery ??
    DEFAULT_SITE_SETTINGS.hero_badge_delivery ??
    ''
  );
  const [badgePayments, setBadgePayments] = useState(
    initialSettings.hero_badge_payments ??
    DEFAULT_SITE_SETTINGS.hero_badge_payments ??
    ''
  );
  const [ctaPrimary, setCtaPrimary] = useState(
    initialSettings.hero_cta_primary ??
    DEFAULT_SITE_SETTINGS.hero_cta_primary ??
    'Explore Plans'
  );
  const [ctaSecondary, setCtaSecondary] = useState(
    initialSettings.hero_cta_secondary ??
    DEFAULT_SITE_SETTINGS.hero_cta_secondary ??
    'How It Works'
  );

  // Section visibility toggles
  const [showPopular, setShowPopular] = useState(
    initialSettings.show_popular_strip ?? true
  );
  const [showWhy, setShowWhy] = useState(
    initialSettings.show_why_choose_us ?? true
  );
  const [showHow, setShowHow] = useState(
    initialSettings.show_how_it_works ?? true
  );
  const [showReviews, setShowReviews] = useState(
    initialSettings.show_reviews ?? true
  );
  const [showFaq, setShowFaq] = useState(initialSettings.show_faq ?? true);

  // Bundle Runway (home page device setups)
  const [runway, setRunway] = useState<BundleRunwaySettings>(
    initialSettings.bundle_runway ?? DEFAULT_BUNDLE_RUNWAY
  );

  // Why Choose Us (3 cards)
  const [whyCards, setWhyCards] = useState<WhyChooseCardCopy[]>(
    initialSettings.why_choose_cards?.length
      ? initialSettings.why_choose_cards
      : (DEFAULT_SITE_SETTINGS.why_choose_cards ?? [])
  );

  // How It Works (3 steps)
  const [howSteps, setHowSteps] = useState<HowItWorksStepCopy[]>(
    initialSettings.how_it_works_steps?.length
      ? initialSettings.how_it_works_steps
      : (DEFAULT_SITE_SETTINGS.how_it_works_steps ?? [])
  );

  // Footer
  const [footerAbout, setFooterAbout] = useState(
    initialSettings.footer_about ?? DEFAULT_SITE_SETTINGS.footer_about ?? ''
  );
  const [footerCopyright, setFooterCopyright] = useState(
    initialSettings.footer_copyright ??
    DEFAULT_SITE_SETTINGS.footer_copyright ??
    ''
  );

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
          hero_headline: heroHeadline,
          hero_highlight: heroHighlight,
          hero_subtitle: heroSubtitle,
          hero_badge_delivery: badgeDelivery,
          hero_badge_payments: badgePayments,
          hero_cta_primary: ctaPrimary,
          hero_cta_secondary: ctaSecondary,
          bundle_runway: runway,
          show_popular_strip: showPopular,
          show_why_choose_us: showWhy,
          show_how_it_works: showHow,
          show_reviews: showReviews,
          show_faq: showFaq,
          why_choose_cards: whyCards,
          how_it_works_steps: howSteps,
          footer_about: footerAbout,
          footer_copyright: footerCopyright,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to save page content.');
        return;
      }
      setStatus('Homepage sections, copy, and visibility saved & published!');
      router.refresh();
    } catch {
      setError('Network error saving page sections.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickThemeSwitch = async (nextId: string) => {
    const targetTheme = availableThemes.find((t) => t.id === nextId);
    if (!targetTheme) return;
    setSwitchingTheme(true);
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activeThemeId: targetTheme.id,
          default_theme: targetTheme.baseMode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to switch storefront theme.');
        return;
      }
      setActiveThemeId(targetTheme.id);
      setStatus(`Active storefront theme switched to "${targetTheme.name}".`);
      router.refresh();
    } catch {
      setError('Network error switching storefront theme.');
    } finally {
      setSwitchingTheme(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="glass-card flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="theme-text-primary flex items-center gap-2 text-xl font-extrabold">
            <LayoutTemplate className="theme-text-accent h-5 w-5" aria-hidden="true" />
            <span>Pages &amp; Sections Builder</span>
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Edit Home Hero copy, toggle landing page sections on/off, customize
            Why Choose Us, How It Works, and Footer text without code.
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
          <span>{saving ? 'Publishing...' : 'Publish Changes'}</span>
        </button>
      </div>

      {/* Compact Active Storefront Theme Switcher */}
      <div className="glass-card flex flex-col items-start justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <div className="glass-inset flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
            <Palette className="theme-text-accent h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="theme-text-primary text-sm font-extrabold">
                Active Storefront Theme
              </h2>
              <div className="flex items-center gap-1" aria-hidden="true">
                {[
                  activeTheme.primaryColor,
                  activeTheme.secondaryColor,
                  ...activeTheme.auroraColors,
                ].map((c, idx) => (
                  <span
                    key={`${c}-${idx}`}
                    className="h-3 w-3 rounded-full ring-1 ring-white/40"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <p className="theme-text-muted text-[11px] font-medium">
              {activeTheme.name} ({activeTheme.baseMode === 'dark' ? 'Dark Glass' : 'Light Glass'})
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            aria-label="Quick switch storefront theme"
            disabled={switchingTheme}
            value={activeThemeId}
            onChange={(e) => void handleQuickThemeSwitch(e.target.value)}
            className="glass-inset theme-text-primary h-9 flex-1 rounded-full px-3.5 text-xs font-bold sm:min-w-[210px] sm:flex-none"
          >
            <optgroup label="Built-In Presets" className="bg-[Canvas] text-[CanvasText]">
              {BUILTIN_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
            {customThemes.length > 0 && (
              <optgroup label="Custom Themes" className="bg-[Canvas] text-[CanvasText]">
                {customThemes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <Link
            href="/admin/appearance"
            className="glass-pill theme-text-accent inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-transform active:scale-[0.97]"
          >
            <span>Create / Customize</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="glass-pill inline-flex flex-wrap gap-1 rounded-2xl p-1 sm:rounded-full">
        {(
          [
            { id: 'hero', label: 'Hero & Visibility' },
            { id: 'runway', label: `Bundle Runway (${runway.setups.length})` },
            { id: 'why', label: 'Why Choose Us (3)' },
            { id: 'how', label: 'How It Works (3)' },
            { id: 'footer', label: 'Footer Copy' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${tab === item.id
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white'
              : 'theme-text-secondary'
              }`}
          >
            {item.label}
          </button>
        ))}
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

      {tab === 'hero' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="glass-card space-y-4 rounded-3xl p-6 lg:col-span-7">
            <h2 className="theme-text-primary text-sm font-extrabold">
              Home Hero Copy &amp; Buttons
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pg-headline"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Headline
                </label>
                <input
                  id="pg-headline"
                  value={heroHeadline}
                  onChange={(e) => setHeroHeadline(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label
                  htmlFor="pg-highlight"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Gradient Accent Text
                </label>
                <input
                  id="pg-highlight"
                  value={heroHighlight}
                  onChange={(e) => setHeroHighlight(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="pg-subtitle"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Hero Subtitle
                </label>
                <textarea
                  id="pg-subtitle"
                  rows={2}
                  value={heroSubtitle}
                  onChange={(e) => setHeroSubtitle(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 w-full rounded-xl p-3 text-xs font-medium"
                />
              </div>
              <div>
                <label
                  htmlFor="pg-badge-del"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Delivery Pill Badge
                </label>
                <input
                  id="pg-badge-del"
                  value={badgeDelivery}
                  onChange={(e) => setBadgeDelivery(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label
                  htmlFor="pg-badge-pay"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Payments Pill Badge
                </label>
                <input
                  id="pg-badge-pay"
                  value={badgePayments}
                  onChange={(e) => setBadgePayments(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label
                  htmlFor="pg-cta1"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Primary CTA Label
                </label>
                <input
                  id="pg-cta1"
                  value={ctaPrimary}
                  onChange={(e) => setCtaPrimary(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label
                  htmlFor="pg-cta2"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Secondary CTA Label
                </label>
                <input
                  id="pg-cta2"
                  value={ctaSecondary}
                  onChange={(e) => setCtaSecondary(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
            </div>
          </div>

          <div className="glass-card space-y-3 rounded-3xl p-6 lg:col-span-5">
            <h2 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold">
              <Eye className="theme-text-accent h-4 w-4" aria-hidden="true" />
              <span>Homepage Section Visibility</span>
            </h2>
            <p className="theme-text-muted text-[11px]">
              Turn individual storefront sections on or off instantly.
            </p>
            {(
              [
                {
                  label: 'Bundle Runway (Device Setups)',
                  value: runway.enabled,
                  setter: (enabled: boolean) =>
                    setRunway((prev) => ({ ...prev, enabled })),
                },
                {
                  label: 'Popular Subscriptions Strip',
                  value: showPopular,
                  setter: setShowPopular,
                },
                {
                  label: 'Why Choose Digital Home Section',
                  value: showWhy,
                  setter: setShowWhy,
                },
                {
                  label: 'How It Works (3 Steps)',
                  value: showHow,
                  setter: setShowHow,
                },
                {
                  label: 'Customer Reviews Carousel',
                  value: showReviews,
                  setter: setShowReviews,
                },
                {
                  label: 'Frequently Asked Questions (FAQ)',
                  value: showFaq,
                  setter: setShowFaq,
                },
              ] as const
            ).map((row) => (
              <label
                key={row.label}
                className="glass-inset flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3"
              >
                <span className="theme-text-primary text-xs font-bold">
                  {row.label}
                </span>
                <input
                  type="checkbox"
                  checked={row.value}
                  onChange={(e) => row.setter(e.target.checked)}
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {tab === 'runway' && (
        <BundleRunwayEditor
          value={runway}
          onChange={setRunway}
          products={products}
        />
      )}

      {tab === 'why' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {whyCards.map((card, idx) => (
            <div
              key={card.id || idx}
              className="glass-card space-y-3 rounded-3xl p-5"
            >
              <span className="theme-chip inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                Trust Card #{idx + 1}
              </span>
              <div>
                <label className="theme-text-primary block text-xs font-bold">
                  Card Title
                </label>
                <input
                  value={card.title}
                  onChange={(e) =>
                    setWhyCards((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, title: e.target.value } : c
                      )
                    )
                  }
                  className="glass-inset theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label className="theme-text-primary block text-xs font-bold">
                  Bottom Highlight Pill
                </label>
                <input
                  value={card.badge}
                  onChange={(e) =>
                    setWhyCards((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, badge: e.target.value } : c
                      )
                    )
                  }
                  className="glass-inset theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label className="theme-text-primary block text-xs font-bold">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={card.description}
                  onChange={(e) =>
                    setWhyCards((prev) =>
                      prev.map((c, i) =>
                        i === idx ? { ...c, description: e.target.value } : c
                      )
                    )
                  }
                  className="glass-inset theme-text-primary mt-1 w-full rounded-xl p-2.5 text-xs font-medium"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'how' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {howSteps.map((step, idx) => (
            <div
              key={step.step || idx}
              className="glass-card space-y-3 rounded-3xl p-5"
            >
              <span className="theme-chip inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                Step {step.step}
              </span>
              <div>
                <label className="theme-text-primary block text-xs font-bold">
                  Step Heading
                </label>
                <input
                  value={step.title}
                  onChange={(e) =>
                    setHowSteps((prev) =>
                      prev.map((s, i) =>
                        i === idx ? { ...s, title: e.target.value } : s
                      )
                    )
                  }
                  className="glass-inset theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label className="theme-text-primary block text-xs font-bold">
                  Bottom Pill Badge
                </label>
                <input
                  value={step.badge}
                  onChange={(e) =>
                    setHowSteps((prev) =>
                      prev.map((s, i) =>
                        i === idx ? { ...s, badge: e.target.value } : s
                      )
                    )
                  }
                  className="glass-inset theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
              <div>
                <label className="theme-text-primary block text-xs font-bold">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={step.description}
                  onChange={(e) =>
                    setHowSteps((prev) =>
                      prev.map((s, i) =>
                        i === idx ? { ...s, description: e.target.value } : s
                      )
                    )
                  }
                  className="glass-inset theme-text-primary mt-1 w-full rounded-xl p-2.5 text-xs font-medium"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'footer' && (
        <div className="glass-card max-w-2xl space-y-4 rounded-3xl p-6">
          <h2 className="theme-text-primary text-sm font-extrabold">
            Storefront Footer Content
          </h2>
          <div>
            <label
              htmlFor="pg-footer-about"
              className="theme-text-primary block text-xs font-bold"
            >
              Footer About Blurb
            </label>
            <textarea
              id="pg-footer-about"
              rows={3}
              value={footerAbout}
              onChange={(e) => setFooterAbout(e.target.value)}
              className="glass-inset theme-text-primary mt-1 w-full rounded-xl p-3 text-xs font-medium"
            />
          </div>
          <div>
            <label
              htmlFor="pg-footer-copy"
              className="theme-text-primary block text-xs font-bold"
            >
              Copyright Line
            </label>
            <input
              id="pg-footer-copy"
              value={footerCopyright}
              onChange={(e) => setFooterCopyright(e.target.value)}
              className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
            />
          </div>
        </div>
      )}
    </form>
  );
}
