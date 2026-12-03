'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Star, Users } from 'lucide-react';
import { HeroCarouselBox } from '@/components/home/HeroCarouselBox';
import { getBrandLogoSrc } from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { DEFAULT_SITE_SETTINGS, PRODUCTS } from '@/data/products';
import type { Product, SiteSettings } from '@/types/store';

interface HeroSectionProps {
  products?: Product[];
  siteSettings?: SiteSettings;
}

export function HeroSection({
  products = PRODUCTS,
  siteSettings = DEFAULT_SITE_SETTINGS,
}: HeroSectionProps) {
  const brandShowcase = (products.length > 0 ? products : PRODUCTS).slice(0, 7);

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
            className="flex h-full flex-col justify-between overflow-hidden rounded-3xl p-7 sm:p-10"
          >
            {/* Decorative soft specular highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none -top-24 -left-24 absolute h-72 w-72 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(56, 189, 248, 0.2) 0%, transparent 70%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none -bottom-24 right-10 absolute h-72 w-72 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(129, 140, 248, 0.18) 0%, transparent 70%)',
              }}
            />

            <div className="relative z-10">
              {/* Glossy Trust Pills (glass-sm) */}
              <div className="mb-6 flex flex-wrap items-center gap-2.5">
                <span className="glass-sm theme-text-accent float-gentle inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold">
                  Instant 2–10 Min Delivery
                </span>
                <span className="glass-sm theme-text-emerald float-gentle glass-float-delay-1 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold">
                  bKash &amp; Nagad Accepted
                </span>
              </div>

              {/* Hero Headline */}
              <h1 className="theme-text-primary max-w-2xl text-3xl font-extrabold leading-[1.12] tracking-tight text-balance sm:text-5xl">
                {siteSettings.hero_headline}{' '}
                <span className="bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400 bg-clip-text text-transparent">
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
                  className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-500/35 active:scale-[0.97]"
                >
                  <span>Explore Plans</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>

                <Link
                  href="/#how-it-works"
                  prefetch={true}
                  onClick={handleHowItWorksClick}
                  className="glass-sm theme-text-primary inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  How It Works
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
                    className="glass-sm group/logo inline-flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 text-xs font-bold transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${item.brand_gradient} shadow-xs`}
                    >
                      <Image
                        src={getBrandLogoSrc(item.icon_key)}
                        alt={`${item.short_name} logo`}
                        width={14}
                        height={14}
                        className="h-3.5 w-3.5 object-contain"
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
              <div className="glass-inset flex items-center gap-3.5 rounded-2xl px-4 py-3">
                <div className="theme-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="theme-text-primary text-base font-extrabold tabular-nums">
                    50k+ Happy Customers
                  </p>
                  <p className="theme-text-muted text-xs font-medium">
                    Trusted across all 64 districts in BD
                  </p>
                </div>
              </div>

              <div className="glass-inset flex items-center gap-3.5 rounded-2xl px-4 py-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                  <Star
                    className="h-5 w-5 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <p className="theme-text-primary text-base font-extrabold tabular-nums">
                    4.9/5 Star Rating
                  </p>
                  <p className="theme-text-muted text-xs font-medium">
                    Verified bKash &amp; Nagad buyers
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
