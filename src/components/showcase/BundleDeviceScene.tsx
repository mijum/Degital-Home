'use client';

import React from 'react';
import { Layers } from 'lucide-react';
import { BrandIcon, getProductBannerSrc } from '@/components/ui/BrandIcon';
import { priceOf } from '@/components/showcase/showcaseUtils';
import { formatBDT } from '@/data/products';
import type { BundleSetup, Product } from '@/types/store';

export type DeviceRole = 'tv' | 'laptop' | 'tablet' | 'phone';

export interface ResolvedBundleItem {
  product: Product;
  device: DeviceRole;
  deviceLabel: string;
  xPct: number;
  yPct: number;
}

export interface ResolvedBundle {
  id: string;
  title: string;
  subtitle: string;
  eyebrowTag: string;
  items: ResolvedBundleItem[];
}

/** The device a plan is shown on follows from its place in the setup. */
export function deviceAt(setup: Pick<BundleSetup, 'screen'>, index: number): DeviceRole {
  if (index === 0) return setup.screen;
  return index === 1 ? 'tablet' : 'phone';
}

/**
 * Fills a setup with live CMS products, so names, prices and artwork always match the catalog.
 * Returns null when a plan is missing from `products`: a setup is shown complete or not at all.
 */
export function resolveSetup(
  setup: BundleSetup,
  products: readonly Product[]
): ResolvedBundle | null {
  const items: ResolvedBundleItem[] = [];
  for (const [index, item] of setup.items.entries()) {
    const product = products.find((p) => p.id === item.product_id);
    if (!product) return null;
    items.push({
      product,
      device: deviceAt(setup, index),
      deviceLabel: item.label,
      xPct: item.x_pct,
      yPct: item.y_pct,
    });
  }
  return {
    id: setup.id,
    title: setup.title,
    subtitle: setup.subtitle,
    eyebrowTag: setup.tag,
    items,
  };
}

/**
 * Multi-device physical composition for each subscription bundle.
 * Renders a bezel-less 4K TV / Aluminum Laptop top stage plus a paired Tablet & Smartphone
 * resting on a floating glass desk base (pivot 50% 100%). Uses real Nano Banana 3 banners
 * and BrandIcon medallions — zero raw inline-SVG logo approximations and zero hardcoded prices.
 */
export function BundleDeviceScene({
  bundle,
  isCenter,
  zoomed,
}: {
  bundle: ResolvedBundle;
  isCenter: boolean;
  zoomed: boolean;
}) {
  const [primary, secondary, tertiary] = bundle.items;
  const primaryBanner = primary
    ? getProductBannerSrc(primary.product.icon_key, primary.product.thumbnail_url)
    : null;
  const secondaryBanner = secondary
    ? getProductBannerSrc(secondary.product.icon_key, secondary.product.thumbnail_url)
    : null;
  const tertiaryBanner = tertiary
    ? getProductBannerSrc(tertiary.product.icon_key, tertiary.product.thumbnail_url)
    : null;

  return (
    <div
      className="runway-scene-card relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[26px] p-3 sm:p-4 select-none"
      style={
        {
          '--scene-brand': primary?.product.brand_color ?? 'var(--brand-primary)',
          '--scene-glow': primary?.product.glow_color ?? 'rgba(99, 102, 241, 0.28)',
        } as React.CSSProperties
      }
    >
      {/* Subtle ambient glow matched to primary subscription brand */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-2 h-36 rounded-full opacity-35 blur-2xl"
        style={{
          background: `radial-gradient(circle at 50% 35%, ${primary?.product.brand_color ?? '#6366f1'}66, transparent 72%)`,
        }}
      />

      {/* Top scene pill */}
      <div className="relative z-10 flex items-center justify-between gap-1.5 sm:gap-2">
        <span className="glass-pill inline-flex min-w-0 items-center gap-1 sm:gap-1.5 whitespace-nowrap rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.1em] sm:tracking-[0.14em] theme-text-secondary">
          <Layers className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0 theme-text-accent" aria-hidden="true" />
          <span className="truncate">{bundle.eyebrowTag}</span>
        </span>
        <span className="theme-text-muted shrink-0 whitespace-nowrap text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.1em] sm:tracking-[0.14em] tabular-nums">
          {bundle.items.length} Devices
        </span>
      </div>

      {/* Primary Hero Device: 4K Smart TV or Ultrabook Laptop */}
      {primary && (
        <div className="relative z-10 mt-1.5 sm:mt-2 flex flex-col items-center">
          <div className="runway-device-frame w-full rounded-[15px] p-[4px]">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[11px] bg-slate-950">
              {primaryBanner && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={primaryBanner}
                  alt={primary.product.name}
                  draggable={false}
                  loading={isCenter ? 'eager' : 'lazy'}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-white/10"
              />
              <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gradient-to-br ${primary.product.brand_gradient} text-white shadow`}
                  >
                    <BrandIcon
                      iconKey={primary.product.icon_key}
                      iconUrl={primary.product.icon_url}
                      className="h-3 w-3"
                    />
                  </span>
                  <span className="truncate text-[11px] font-bold text-white drop-shadow">
                    {primary.product.short_name}
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white/95 tabular-nums backdrop-blur-xs">
                  {formatBDT(priceOf(primary.product))}
                </span>
              </div>
            </div>
          </div>

          {/* Device hardware base: TV stand neck or Laptop aluminum deck */}
          {primary.device === 'laptop' ? (
            <div
              aria-hidden="true"
              className="runway-device-base mt-[2px] h-[7px] w-[92%] rounded-b-lg"
            />
          ) : (
            <div aria-hidden="true" className="flex flex-col items-center">
              <div className="runway-device-base h-[6px] w-7" />
              <div className="runway-device-base h-[3px] w-20 rounded-full" />
            </div>
          )}
        </div>
      )}

      {/* Companion Devices Row: Tablet (left) + Smartphone (right) */}
      <div className="relative z-10 mt-1.5 sm:mt-2 grid grid-cols-12 items-end gap-2">
        {/* Tablet Frame */}
        {secondary && (
          <div className="col-span-7">
            <div className="runway-device-frame rounded-[14px] p-[4px]">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-slate-950">
                {secondaryBanner && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={secondaryBanner}
                    alt={secondary.product.name}
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent"
                />
                <div className="absolute inset-x-2 bottom-1.5 flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] font-bold text-white drop-shadow">
                    {secondary.product.short_name}
                  </span>
                  <span className="shrink-0 text-[9px] font-bold text-white/90 tabular-nums">
                    {formatBDT(priceOf(secondary.product))}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Smartphone Frame */}
        {tertiary && (
          <div className="col-span-5">
            <div className="runway-device-frame mx-auto max-w-[92px] sm:max-w-[100px] rounded-[15px] p-[4px]">
              <div className="relative aspect-[9/11] w-full overflow-hidden rounded-[11px] bg-slate-950">
                {/* Dynamic notch pill */}
                <div
                  aria-hidden="true"
                  className="absolute left-1/2 top-1.5 z-10 h-1.5 w-7 -translate-x-1/2 rounded-full bg-black/70"
                />
                {tertiaryBanner && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={tertiaryBanner}
                    alt={tertiary.product.name}
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent"
                />
                <div className="absolute inset-x-1.5 bottom-1.5 text-center">
                  <p className="truncate text-[9px] font-bold text-white drop-shadow">
                    {tertiary.product.short_name}
                  </p>
                  <p className="text-[8px] font-bold text-white/85 tabular-nums">
                    {formatBDT(priceOf(tertiary.product))}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Grounded desk base line (anchors feet pivot 50% 100%) */}
      <div className="relative z-10 mt-1.5 sm:mt-2 flex items-center justify-between gap-2 border-t border-[var(--glass-border)] pt-1.5 sm:pt-2">
        <div className="min-w-0">
          <p className="theme-text-primary truncate text-[11px] sm:text-[12px] font-extrabold leading-tight">
            {bundle.title}
          </p>
          <p className="theme-text-muted truncate text-[9.5px] sm:text-[10px] leading-tight">
            {zoomed ? 'Tap numbered pins to inspect' : bundle.subtitle}
          </p>
        </div>
        <span className="theme-chip shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums">
          {formatBDT(bundle.items.reduce((sum, it) => sum + priceOf(it.product), 0))}
        </span>
      </div>
    </div>
  );
}
