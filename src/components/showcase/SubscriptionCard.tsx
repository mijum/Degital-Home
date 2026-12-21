'use client';

import React from 'react';
import { CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import {
  BrandIcon,
  getProductBannerSrc,
} from '@/components/ui/BrandIcon';
import { formatBDT, getDefaultVariant } from '@/data/products';
import type { Product } from '@/types/store';

export interface SubscriptionCardProps {
  product: Product;
  face?: 'front' | 'back';
  /** `rail` = compact hanging retail card; `stage` = full-size 3D product stage card (Milestone 4). */
  size?: 'rail' | 'stage';
  /** Show subtle die-cut peg-hook slot along the top edge (enabled on rails). */
  showSlot?: boolean;
  className?: string;
}

/**
 * Reusable physical digital-subscription gift card (distinct Front & Back faces).
 * Pulls all names, categories, starting prices, delivery types, stock status, features,
 * and banner assets dynamically from CMS/product data and adapts to all 5 theme presets.
 */
export function SubscriptionCard({
  product,
  face = 'front',
  size = 'rail',
  showSlot = size === 'rail',
  className = '',
}: SubscriptionCardProps) {
  const defaultVariant = getDefaultVariant(product);
  const price = defaultVariant?.price_bdt ?? product.starting_price_bdt;
  const deliveryType = defaultVariant?.delivery_type ?? 'Instant Delivery';
  const bannerSrc = getProductBannerSrc(product.icon_key, product.thumbnail_url);
  const isLowStock = product.stock_status === 'low_stock';
  const isStage = size === 'stage';

  if (face === 'back') {
    return (
      <div
        className={`sub-card-face sub-card-back relative flex h-full w-full flex-col justify-between overflow-hidden select-none ${
          isStage ? 'rounded-[22px] p-5' : 'rounded-[12px] p-2'
        } ${className}`}
        style={
          {
            '--card-brand': product.brand_color,
            '--card-glow': product.glow_color,
          } as React.CSSProperties
        }
      >
        {/* Top magnetic-stripe accent band */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 ${
            isStage ? 'h-12' : 'h-5'
          }`}
          style={{
            background: `linear-gradient(135deg, ${product.brand_color}45 0%, ${product.brand_color}14 60%, transparent 100%)`,
          }}
        />

        {showSlot && (
          <div
            aria-hidden="true"
            className={`sub-card-slot pointer-events-none mx-auto rounded-full ${
              isStage ? 'mb-3 h-2 w-12' : 'mb-1 h-1 w-6'
            }`}
          />
        )}

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`glossy-medallion flex shrink-0 items-center justify-center rounded-md bg-gradient-to-br ${product.brand_gradient} text-white ${
                isStage ? 'h-8 w-8 rounded-xl' : 'h-4 w-4'
              }`}
            >
              <BrandIcon
                iconKey={product.icon_key}
                iconUrl={product.icon_url}
                className={isStage ? 'h-4 w-4' : 'h-2.5 w-2.5'}
              />
            </span>
            <div className="min-w-0">
              <p
                className={`theme-text-primary truncate font-extrabold leading-tight ${
                  isStage ? 'text-sm' : 'text-[8px]'
                }`}
              >
                {isStage ? product.name : product.short_name}
              </p>
              <p
                className={`theme-text-muted truncate font-semibold uppercase tracking-wider ${
                  isStage ? 'text-[10px]' : 'text-[6px]'
                }`}
              >
                {product.category}
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 rounded-full font-bold tabular-nums ${
              isStage
                ? 'theme-chip px-2.5 py-0.5 text-[11px]'
                : 'sub-card-chip px-1 py-0.5 text-[6px]'
            }`}
          >
            {product.variants.length}{' '}
            {product.variants.length === 1 ? 'Plan' : 'Plans'}
          </span>
        </div>

        {/* Plan & Highlights */}
        <div
          className={`relative z-10 flex-1 ${
            isStage ? 'my-4 space-y-3' : 'my-1.5 space-y-1'
          }`}
        >
          <div
            className={`sub-card-inset rounded-lg ${
              isStage ? 'rounded-2xl p-3' : 'p-1.5'
            }`}
          >
            <div className="flex items-baseline justify-between gap-1">
              <span
                className={`theme-text-muted truncate font-semibold ${
                  isStage ? 'text-xs' : 'text-[6.5px]'
                }`}
              >
                {deliveryType}
              </span>
              <span
                className={`theme-text-primary font-extrabold tabular-nums ${
                  isStage ? 'text-base' : 'text-[8px]'
                }`}
              >
                {formatBDT(price)}
                <span className="theme-text-muted font-semibold">
                  {product.billing_cycle_label}
                </span>
              </span>
            </div>
            {defaultVariant && (
              <p
                className={`theme-text-secondary truncate font-medium ${
                  isStage ? 'mt-0.5 text-xs' : 'text-[6px]'
                }`}
              >
                {defaultVariant.label}
              </p>
            )}
          </div>

          <ul className={isStage ? 'space-y-1.5' : 'space-y-0.5'}>
            {product.features.slice(0, isStage ? 4 : 2).map((feature) => (
              <li
                key={feature}
                className={`theme-text-secondary flex items-start gap-1 leading-tight ${
                  isStage ? 'text-xs' : 'text-[6px]'
                }`}
              >
                <CheckCircle2
                  className={`theme-text-emerald shrink-0 ${
                    isStage ? 'mt-0.5 h-3.5 w-3.5' : 'mt-[1px] h-2 w-2'
                  }`}
                  aria-hidden="true"
                />
                <span className="line-clamp-1">{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer Barcode & Authenticity Strip */}
        <div className="theme-divider relative z-10 border-t pt-1.5">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                isLowStock ? 'text-amber-500' : 'theme-text-emerald'
              } ${isStage ? 'text-[11px]' : 'text-[6px]'}`}
            >
              <ShieldCheck
                className={isStage ? 'h-3.5 w-3.5' : 'h-2 w-2'}
                aria-hidden="true"
              />
              {isLowStock ? 'Low Stock' : 'Verified'}
            </span>
            <span
              className={`theme-text-muted font-mono uppercase tracking-wider ${
                isStage ? 'text-[10px]' : 'text-[5.5px]'
              }`}
            >
              DH-{product.icon_key.slice(0, 4)}
            </span>
          </div>
          <div
            aria-hidden="true"
            className={`sub-card-barcode mt-1 w-full rounded-[2px] opacity-45 ${
              isStage ? 'h-4' : 'h-1.5'
            }`}
          />
        </div>
      </div>
    );
  }

  /* ---- Front Face ---- */
  return (
    <div
      className={`sub-card-face sub-card-front relative flex h-full w-full flex-col overflow-hidden select-none ${
        isStage ? 'rounded-[22px]' : 'rounded-[12px]'
      } ${className}`}
      style={
        {
          '--card-brand': product.brand_color,
          '--card-glow': product.glow_color,
        } as React.CSSProperties
      }
    >
      {/* Subtle glossy top-edge specular sheen */}
      <span
        aria-hidden="true"
        className="sub-card-sheen pointer-events-none absolute inset-0 z-20"
      />

      {/* Brand ambient top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-4 -top-4 z-0 h-20 w-20 rounded-full opacity-45"
        style={{
          background: `radial-gradient(circle, ${product.brand_color}70 0%, transparent 72%)`,
        }}
      />

      {/* Die-cut hanger slot at top of physical gift card */}
      {showSlot && (
        <div className="relative z-20 flex justify-center pt-1.5">
          <span
            aria-hidden="true"
            className={`sub-card-slot block rounded-full ${
              isStage ? 'h-2 w-12' : 'h-1 w-6'
            }`}
          />
        </div>
      )}

      {/* Upper artwork frame (uses Nano Banana 3 banner asset dynamically) */}
      <div
        className={`relative z-10 overflow-hidden ${
          isStage
            ? 'mx-3.5 mt-3 aspect-[16/10] rounded-2xl'
            : 'mx-1.5 mt-1.5 aspect-[16/10] rounded-[7px]'
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={bannerSrc}
          alt={product.name}
          draggable={false}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-white/10"
        />
        <span
          className={`glossy-medallion absolute flex items-center justify-center bg-gradient-to-br ${product.brand_gradient} text-white ring-1 ring-white/40 ${
            isStage
              ? 'bottom-2.5 left-2.5 h-9 w-9 rounded-xl'
              : 'bottom-1 left-1 h-4 w-4 rounded-[5px]'
          }`}
          style={{ boxShadow: `0 4px 12px -2px ${product.glow_color}` }}
        >
          <BrandIcon
            iconKey={product.icon_key}
            iconUrl={product.icon_url}
            className={isStage ? 'h-5 w-5' : 'h-2.5 w-2.5'}
          />
        </span>
      </div>

      {/* Lower card typography & dynamic pricing */}
      <div
        className={`relative z-10 flex flex-1 flex-col justify-between ${
          isStage ? 'p-4' : 'px-1.5 pb-1.5 pt-1'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`theme-text-muted truncate font-bold uppercase tracking-wider ${
                isStage ? 'text-[10px]' : 'text-[5.5px]'
              }`}
            >
              {product.category}
            </span>
            <span
              aria-hidden="true"
              className={`shrink-0 rounded-full ${
                isLowStock ? 'bg-amber-400' : 'bg-emerald-400'
              } ${isStage ? 'h-2 w-2' : 'h-1 w-1'}`}
            />
          </div>
          <p
            className={`theme-text-primary truncate font-extrabold leading-tight ${
              isStage ? 'mt-1 text-base' : 'mt-0.5 text-[8.5px]'
            }`}
          >
            {isStage ? product.name : product.short_name}
          </p>
          {isStage && (
            <p className="theme-text-secondary mt-1 line-clamp-2 text-xs font-medium">
              {product.tagline}
            </p>
          )}
        </div>

        <div
          className={`flex items-end justify-between gap-1 ${
            isStage ? 'mt-3 border-t pt-2.5 theme-divider' : 'mt-0.5'
          }`}
        >
          <div className="min-w-0">
            <span
              className={`theme-text-primary block font-extrabold leading-none tabular-nums ${
                isStage ? 'text-xl' : 'text-[8.5px]'
              }`}
            >
              {formatBDT(price)}
              <span
                className={`theme-text-muted font-semibold ${
                  isStage ? 'text-xs' : 'text-[6px]'
                }`}
              >
                {product.billing_cycle_label}
              </span>
            </span>
          </div>
          <span
            className={`sub-card-chip inline-flex shrink-0 items-center gap-0.5 truncate rounded-full font-bold ${
              isStage
                ? 'px-2.5 py-1 text-[10px]'
                : 'max-w-[52%] px-1 py-[1.5px] text-[5.5px]'
            }`}
          >
            {isStage && <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />}
            <span className="truncate">{deliveryType}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
