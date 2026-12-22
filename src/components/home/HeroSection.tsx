'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, LayoutGrid, ShieldCheck, Star } from 'lucide-react';
import { HeroCarouselBox } from '@/components/home/HeroCarouselBox';
import { ProductIconImage } from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { DEFAULT_SITE_SETTINGS, PRODUCTS } from '@/data/products';
import {
  countPlans,
  formatReviewCount,
  type ReviewStats,
} from '@/lib/review-stats';
import type { Product, SiteSettings } from '@/types/store';

interface HeroSectionProps {
  products?: Product[];
  siteSettings?: SiteSettings;
  /** Computed from the CMS reviews; without any, the warranty is shown instead of a rating. */
  reviewStats?: ReviewStats;
}

export function HeroSection({
  products = PRODUCTS,
  siteSettings = DEFAULT_SITE_SETTINGS,
  reviewStats,
}: HeroSectionProps) {
  const catalog = products.length > 0 ? products : PRODUCTS;
  const brandShowcase = catalog.slice(0, 7);

  const handleHowItWorksClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById('how-it-works');
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth' });
      window.history.replaceState(null, '', '/#how-it-works');
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:pt-8">
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[1.48fr_1fr]">
        {/* Left Wider Liquid-Glass Bento Card */}
        <div className="h-full">
          <GlassCard
            tier="md"
            floatClassName="glass-float"
            className="flex h-full flex-col justify-between overflow-hidden rounded-[28px] p-7 sm:p-10"
          >
            {/* Decorative Apple-style vibrant pastel-to-vivid aurora wash */}
            <div
              aria-hidden="true"
              className="pointer-events-none -top-24 -left-24 absolute h-80 w-80 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(99, 102, 241, 0.28) 0%, rgba(56, 189, 248, 0.14) 48%, transparent 72%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none -bottom-24 right-4 absolute h-80 w-80 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(236, 72, 153, 0.22) 0%, rgba(52, 211, 153, 0.14) 50%, transparent 72%)',
              }}
            />

            <div className="relative z-10">
              {/* Glossy Trust Pills (glass-sm) */}
              <div className="mb-6 flex flex-wrap items-center gap-2.5">
                <span className="glass-sm theme-text-emerald float-gentle inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:[animation-play-state:paused]">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.85)]"
                  />
                  {siteSettings.hero_badge_delivery || 'Instant 2–10 Min Delivery'}
                </span>
                <span className="glass-sm theme-text-primary float-gentle glass-float-delay-1 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:[animation-play-state:paused]">
                  <span aria-hidden="true" className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#E2136E] shadow-[0_0_8px_rgba(226,19,110,0.8)]" />
                    <span className="h-2 w-2 rounded-full bg-[#F6921E] shadow-[0_0_8px_rgba(246,146,30,0.8)]" />
                  </span>
                  {siteSettings.hero_badge_payments || 'bKash & Nagad Accepted'}
                </span>
              </div>

              {/* Hero Headline */}
              <h1 className="theme-text-primary max-w-2xl text-4xl font-extrabold leading-[1.08] tracking-tight text-balance sm:text-5xl lg:text-[3.35rem]">
                {siteSettings.hero_headline}{' '}
                <span className="brand-gradient-text">
                  {siteSettings.hero_highlight}
                </span>
              </h1>

              <p className="theme-text-secondary mt-4 max-w-xl text-base font-medium leading-relaxed sm:text-lg">
                {siteSettings.hero_subtitle}
              </p>

              {/* Primary & Secondary CTAs with Instant GPU Tactile Feedback */}
              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/products"
                  prefetch={true}
                  className="brand-cta group inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-bold text-white ring-1 ring-white/25 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  <span>{siteSettings.hero_cta_primary || 'Explore Plans'}</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>

                <Link
                  href="/#how-it-works"
                  prefetch={true}
                  onClick={handleHowItWorksClick}
                  className="glass-sm theme-text-primary inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  {siteSettings.hero_cta_secondary || 'How It Works'}
                </Link>
              </div>

              {/* Supported Brand Logos Strip (rendered with next/image) */}
              <div className="mt-7 flex flex-wrap items-center gap-2">
                <span className="theme-text-muted mr-1 text-xs font-bold uppercase tracking-wider">
                  Top Brands:
                </span>
                {brandShowcase.map((item) => (
                  <Link
                    key={item.id}
                    href={`/products/${item.slug}`}
                    prefetch={true}
                    title={`${item.name} (${item.short_name})`}
                    className="glass-sm group/logo inline-flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                  >
                    <span
                      className={`glossy-medallion flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${item.brand_gradient} transition-transform duration-300 ease-out group-hover/logo:scale-105`}
                      style={{
                        boxShadow: `0 4px 12px -2px ${item.glow_color}`,
                      }}
                    >
                      <ProductIconImage
                        iconKey={item.icon_key}
                        iconUrl={item.icon_url}
                        alt={`${item.short_name} logo`}
                        width={14}
                        height={14}
                        className="h-3.5 w-3.5"
                      />
                    </span>
                    <span className="theme-text-primary text-[11px] font-bold">
                      {item.short_name}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Bottom Metrics Strip */}
            <div className="theme-divider relative z-10 mt-9 grid grid-cols-1 gap-3 border-t pt-6 sm:grid-cols-2">
              <div className="glass-inset group flex items-center gap-3.5 rounded-2xl px-4 py-3 transition-transform duration-200 ease-out hover:-translate-y-0.5">
                <div className="theme-chip float-gentle flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105">
                  <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="theme-text-primary text-base font-extrabold tabular-nums">
                    {catalog.length} Subscriptions, {countPlans(catalog)} Plans
                  </p>
                  <p className="theme-text-muted text-xs font-medium">
                    Shared and private, priced in BDT ৳
                  </p>
                </div>
              </div>

              <div className="glass-inset group flex items-center gap-3.5 rounded-2xl px-4 py-3 transition-transform duration-200 ease-out hover:-translate-y-0.5">
                <div className="float-gentle glass-float-delay-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 transition-transform duration-300 group-hover:scale-105">
                  {reviewStats?.average ? (
                    <Star
                      className="h-5 w-5 fill-amber-400 text-amber-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <p className="theme-text-primary text-base font-extrabold tabular-nums">
                    {reviewStats?.average
                      ? `${reviewStats.average}/5 from ${formatReviewCount(reviewStats.count)}`
                      : 'Full-Term Warranty'}
                  </p>
                  <p className="theme-text-muted text-xs font-medium">
                    {reviewStats?.average
                      ? 'Average of all customer reviews'
                      : 'Replacement for your whole plan'}
                  </p>
                </div>
              </div>
            </div>
          </GlassCard>
        </div>

        {/* Right Narrower Unified Glass Container */}
        <div className="h-full">
          <HeroCarouselBox products={products} />
        </div>
      </div>
    </section>
  );
}
