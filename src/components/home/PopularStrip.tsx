'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  ProductBannerImage,
  ProductIconImage,
} from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCart } from '@/context/CartContext';
import { useCartAnimation } from '@/context/CartAnimationContext';
import { PRODUCTS, formatBDT } from '@/data/products';
import type { Product } from '@/types/store';

const FLOAT_DELAYS = [
  '',
  'glass-float-delay-1',
  'glass-float-delay-2',
  'glass-float-delay-3',
];

const HOME_PRODUCT_LIMIT = 3;

function getBentoSpanClass(idx: number, total: number): string {
  if (total <= 1) return 'md:col-span-2 lg:col-span-6';
  if (total === 2) return 'lg:col-span-3';
  if (total === 3) {
    return idx === 2 ? 'md:col-span-2 lg:col-span-2' : 'lg:col-span-2';
  }
  if (idx < 2) return 'lg:col-span-3';
  const remainingAfterTop = total - 2;
  if (remainingAfterTop === 5 && idx >= 5) return 'lg:col-span-3';
  if (remainingAfterTop === 4) return 'lg:col-span-3';
  if (remainingAfterTop === 2) return 'lg:col-span-3';
  return 'lg:col-span-2';
}

const PopularBentoCard = memo(function PopularBentoCard({
  product,
  idx,
  isHeroBento,
  spanClass,
  onAdd,
  onFlyAdd,
}: {
  product: Product;
  idx: number;
  isHeroBento: boolean;
  spanClass: string;
  onAdd: (product: Product) => void;
  onFlyAdd: (product: Product, source: HTMLElement | null) => Promise<boolean>;
}) {
  const [justAdded, setJustAdded] = useState(false);
  const [cartAdded, setCartAdded] = useState(false);
  const photoRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const cartAddedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (cartAddedTimerRef.current !== null) {
        window.clearTimeout(cartAddedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!justAdded) return;
    const t = window.setTimeout(() => setJustAdded(false), 850);
    return () => window.clearTimeout(t);
  }, [justAdded]);

  const maxSave = useMemo(
    () =>
      Math.max(
        0,
        ...product.variants.map((v) =>
          v.original_price_bdt && v.original_price_bdt > v.price_bdt
            ? Math.round(
                ((v.original_price_bdt - v.price_bdt) / v.original_price_bdt) *
                  100
              )
            : 0
        )
      ),
    [product.variants]
  );

  const standoutBadge =
    idx === 0
      ? 'Most Popular'
      : idx === 1
        ? 'Best Value'
        : product.badge ?? null;

  return (
    <GlassCard
      as="article"
      tier="md"
      accentGlow={product.brand_color}
      floatClassName={`float-slow ${FLOAT_DELAYS[idx % FLOAT_DELAYS.length]}`}
      className={`group flex flex-col justify-between overflow-hidden rounded-[26px] p-6 transition-transform duration-200 ease-out hover:-translate-y-1.5 hover:[animation-play-state:paused] ${spanClass}`}
    >
      {/* Saturated Brand-Colored Ambient Corner Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none -right-10 -top-10 absolute h-52 w-52 rounded-full opacity-55 transition-transform duration-300 group-hover:scale-125 group-hover:opacity-80"
        style={{
          background: `radial-gradient(circle, ${product.brand_color}68 0%, ${product.brand_color}1e 48%, transparent 72%)`,
        }}
      />

      <Link
        href={`/products/${product.slug}`}
        prefetch={true}
        draggable={false}
        className="relative z-10 block rounded-2xl focus-visible:outline-offset-4"
      >
        <div
          ref={photoRef}
          className="relative mb-4 aspect-[16/10] w-full overflow-hidden rounded-2xl ring-1 ring-white/25 shadow-md"
        >
          <ProductBannerImage
            iconKey={product.icon_key}
            thumbnailUrl={product.thumbnail_url}
            alt={`${product.name} product showcase`}
            sizes="(max-width: 768px) 92vw, (max-width: 1200px) 46vw, 380px"
            className="transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-white/10"
          />
          <div
            className={`glossy-medallion pointer-events-none absolute bottom-2.5 left-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${product.brand_gradient} text-white ring-1 ring-white/40`}
            style={{
              boxShadow: `0 10px 22px -4px ${product.glow_color}`,
            }}
          >
            <ProductIconImage
              iconKey={product.icon_key}
              iconUrl={product.icon_url}
              alt={`${product.name} logo`}
              width={20}
              height={20}
              className="h-5 w-5"
            />
          </div>
          {standoutBadge && (
            <span
              className={`pointer-events-none absolute top-2.5 right-2.5 rounded-full px-3 py-1 text-[10px] font-bold backdrop-blur-md ${
                idx === 0
                  ? 'bg-gradient-to-r from-[#E2136E] to-rose-600 text-white shadow-[0_6px_16px_-4px_rgba(226,19,110,0.55)]'
                  : idx === 1
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.5)]'
                    : 'bg-slate-950/70 text-white ring-1 ring-white/20'
              }`}
            >
              {standoutBadge}
            </span>
          )}
        </div>

        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <span className="theme-text-muted block text-[10px] font-bold uppercase tracking-wider">
              {product.category}
            </span>
            <h3 className="theme-text-primary text-lg font-extrabold tracking-tight group-hover:underline sm:text-xl">
              {product.name}
            </h3>
          </div>
        </div>

        <p className="theme-text-secondary line-clamp-2 text-xs font-medium leading-relaxed sm:text-sm">
          {product.tagline}
        </p>

        {isHeroBento && (
          <div className="glass-inset mt-4 grid grid-cols-1 gap-1.5 rounded-2xl px-3.5 py-3 sm:grid-cols-2">
            {product.features.slice(0, 2).map((feat) => (
              <div
                key={feat}
                className="theme-text-primary flex items-center gap-2 text-xs font-semibold"
              >
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                  aria-hidden="true"
                />
                <span className="truncate">{feat}</span>
              </div>
            ))}
          </div>
        )}
      </Link>

      <div className="theme-divider relative z-10 mt-5 border-t pt-4">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <div>
            <span className="theme-text-muted block text-[10px] font-bold uppercase tracking-wider">
              Starting at
            </span>
            <p className="theme-text-primary text-2xl font-extrabold tabular-nums">
              {formatBDT(product.starting_price_bdt)}
              <span className="theme-text-muted text-xs font-semibold">
                {product.billing_cycle_label}
              </span>
            </p>
          </div>
          {maxSave > 0 && (
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-500 ring-1 ring-emerald-500/30 transition-transform duration-300 group-hover:scale-105">
              Save {maxSave}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/products/${product.slug}`}
            prefetch={true}
            draggable={false}
            className="glass-sm theme-text-primary inline-flex items-center justify-center rounded-full px-4 py-2.5 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
          >
            Details
          </Link>
          <button
            type="button"
            onClick={async () => {
              const ok = await onFlyAdd(product, photoRef.current);
              if (ok && isMountedRef.current) {
                setCartAdded(true);
                if (cartAddedTimerRef.current !== null) {
                  window.clearTimeout(cartAddedTimerRef.current);
                }
                cartAddedTimerRef.current = window.setTimeout(() => {
                  if (isMountedRef.current) setCartAdded(false);
                }, 1500);
              }
            }}
            aria-label={`Add ${product.name} to cart`}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:-translate-y-0.5 active:scale-[0.97] ${
              cartAdded
                ? 'bg-emerald-600 text-white shadow-[0_8px_20px_-4px_rgba(16,185,129,0.5)]'
                : 'glass-sm theme-text-primary hover:bg-indigo-600 hover:text-white'
            }`}
          >
            {cartAdded ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setJustAdded(true);
              onAdd(product);
            }}
            className={`group/btn inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] ${
              justAdded
                ? 'bg-emerald-600 shadow-[0_8px_20px_-4px_rgba(16,185,129,0.5)]'
                : 'brand-cta'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Added</span>
              </>
            ) : (
              <>
                <span>Buy</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </button>
        </div>
      </div>
    </GlassCard>
  );
});

interface PopularStripProps {
  products?: Product[];
}

export function PopularStrip({ products = PRODUCTS }: PopularStripProps) {
  const router = useRouter();
  const { addItem, setIsCartOpen, searchQuery, setSearchQuery } = useCart();
  const { animateAddToCart } = useCartAnimation();

  const handleBuyNow = useCallback(
    (product: Product) => {
      addItem(product, undefined, { silent: true });
      setIsCartOpen(false);
      router.push('/checkout');
    },
    [addItem, router, setIsCartOpen]
  );

  const handleFlyAdd = useCallback(
    (product: Product, sourceElement: HTMLElement | null) =>
      animateAddToCart({ product, sourceElement }),
    [animateAddToCart]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.short_name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.tagline.toLowerCase().includes(q)
        )
      : [
          ...products.filter((p) => p.is_featured),
          ...products.filter((p) => !p.is_featured),
        ];

    return base.slice(0, HOME_PRODUCT_LIMIT);
  }, [products, searchQuery]);

  return (
    <section
      id="popular-plans"
      className="mx-auto max-w-7xl scroll-mt-28 px-4 pb-20 pt-16 sm:px-6 lg:pt-20"
    >
      <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="glass-sm theme-text-accent float-gentle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider hover:[animation-play-state:paused]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Popular Subscriptions
          </span>
          <h2 className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Curated Digital Essentials
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="glass-sm rounded-full px-3.5 py-2 text-xs font-bold text-rose-500 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
            >
              Clear filter &ldquo;{searchQuery.trim()}&rdquo;
            </button>
          )}
          <Link
            href="/products"
            prefetch={true}
            className="glass-sm theme-text-primary group inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
          >
            <span>View All Plans</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="glass-md glass-card glass-float rounded-3xl p-10 text-center">
          <p className="theme-text-primary text-base font-bold">
            No subscriptions matched &ldquo;{searchQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-4 inline-flex items-center rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-transform duration-150 hover:bg-indigo-700 active:scale-95"
          >
            Show All Plans
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-6">
          {filteredProducts.map((product, idx) => (
            <PopularBentoCard
              key={product.id}
              product={product}
              idx={idx}
              isHeroBento={filteredProducts.length <= 3 || idx < 2}
              spanClass={getBentoSpanClass(idx, filteredProducts.length)}
              onAdd={handleBuyNow}
              onFlyAdd={handleFlyAdd}
            />
          ))}
        </div>
      )}
    </section>
  );
}
