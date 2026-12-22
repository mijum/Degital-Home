'use client';

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { m, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Headphones,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Zap,
} from 'lucide-react';
import { AnimatedPriceBDT } from '@/components/ui/AnimatedPriceBDT';
import {
  ProductBannerImage,
  ProductIconImage,
} from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { useIsFinePointer } from '@/components/ui/useSupportsPopover';
import { useCart } from '@/context/CartContext';
import { useCartAnimation } from '@/context/CartAnimationContext';
import { PRODUCTS } from '@/data/products';
import {
  countPlans,
  formatReviewCount,
  type ReviewStats,
} from '@/lib/review-stats';
import type { Product, ProductCategory } from '@/types/store';

type CategoryFilter = 'All' | ProductCategory;
type SortMode = 'popular' | 'price-low' | 'price-high';

const CATEGORY_FILTERS: CategoryFilter[] = [
  'All',
  'Streaming',
  'AI & Productivity',
  'Music & Audio',
];

/**
 * Desynchronized water-float profiles (5.2s – 6.8s, negative delays, alternating phase)
 * so each of the 7 catalog cards floats independently like objects on calm water.
 */
const WATER_FLOAT_PROFILES: ReadonlyArray<{
  duration: string;
  delay: string;
  direction: 'normal' | 'reverse';
}> = [
  { duration: '5.4s', delay: '-0.4s', direction: 'normal' },
  { duration: '6.1s', delay: '-2.3s', direction: 'reverse' },
  { duration: '5.7s', delay: '-3.8s', direction: 'normal' },
  { duration: '6.5s', delay: '-1.5s', direction: 'reverse' },
  { duration: '5.2s', delay: '-4.2s', direction: 'normal' },
  { duration: '6.8s', delay: '-2.9s', direction: 'reverse' },
  { duration: '5.9s', delay: '-0.9s', direction: 'normal' },
];

const MAX_TILT_DEG = 3.5;

function getCatalogBentoSpan(idx: number, total: number): string {
  if (total <= 1) return 'md:col-span-2 lg:col-span-6';
  if (total === 2) return 'lg:col-span-3';
  if (idx < 2) return 'lg:col-span-3';
  const remainingAfterTop = total - 2;
  if (remainingAfterTop === 5 && idx >= 5) return 'lg:col-span-3';
  if (remainingAfterTop === 4 || remainingAfterTop === 2) return 'lg:col-span-3';
  return 'lg:col-span-2';
}

function isLitePerfMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.getAttribute('data-perf') === 'lite';
}

const CatalogProductCard = memo(function CatalogProductCard({
  product,
  idx,
  isHeroBento,
  spanClass,
  filterKey,
  reducedMotion,
  isFinePointer,
  onAdd,
  onFlyAdd,
}: {
  product: Product;
  idx: number;
  isHeroBento: boolean;
  spanClass: string;
  filterKey: string;
  reducedMotion: boolean;
  isFinePointer: boolean;
  onAdd: (product: Product) => void;
  onFlyAdd: (product: Product, source: HTMLElement | null) => Promise<boolean>;
}) {
  const [justAdded, setJustAdded] = useState(false);
  const [cartAdded, setCartAdded] = useState(false);
  const photoRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const rippleRef = useRef<HTMLSpanElement>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const tiltRafRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ x: number; y: number } | null>(null);
  const isMountedRef = useRef(true);
  const cartAddedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (cartAddedTimerRef.current !== null) {
        window.clearTimeout(cartAddedTimerRef.current);
      }
      if (tiltRafRef.current !== null) {
        window.cancelAnimationFrame(tiltRafRef.current);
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
    isHeroBento && idx === 0
      ? 'Most Popular'
      : isHeroBento && idx === 1
        ? 'Best Value'
        : product.badge ?? null;

  const floatProfile = WATER_FLOAT_PROFILES[idx % WATER_FLOAT_PROFILES.length];

  const handlePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isFinePointer || e.pointerType !== 'mouse' || reducedMotion || isLitePerfMode()) {
        return;
      }
      const card = cardRef.current;
      if (card) {
        rectRef.current = card.getBoundingClientRect();
      }
      // Retrigger subtle water-surface ripple ring on hover-enter via DOM ref (zero setState)
      const ripple = rippleRef.current;
      if (ripple) {
        ripple.classList.remove('is-rippling');
        void ripple.offsetWidth;
        ripple.classList.add('is-rippling');
      }
    },
    [isFinePointer, reducedMotion]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isFinePointer || e.pointerType !== 'mouse' || reducedMotion || isLitePerfMode()) {
        return;
      }
      pendingPointerRef.current = { x: e.clientX, y: e.clientY };
      if (tiltRafRef.current !== null) return;

      tiltRafRef.current = window.requestAnimationFrame(() => {
        tiltRafRef.current = null;
        const card = cardRef.current;
        const pt = pendingPointerRef.current;
        if (!card || !pt) return;

        const rect = rectRef.current ?? card.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const px = Math.min(1, Math.max(0, (pt.x - rect.left) / rect.width));
        const py = Math.min(1, Math.max(0, (pt.y - rect.top) / rect.height));
        const nx = (px - 0.5) * 2; // [-1, 1]
        const ny = (py - 0.5) * 2; // [-1, 1]

        card.dataset.tilting = 'true';
        card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        card.style.setProperty('--tilt-x', `${(-ny * MAX_TILT_DEG).toFixed(2)}deg`);
        card.style.setProperty('--tilt-y', `${(nx * MAX_TILT_DEG).toFixed(2)}deg`);
      });
    },
    [isFinePointer, reducedMotion]
  );

  const handlePointerLeave = useCallback(() => {
    rectRef.current = null;
    pendingPointerRef.current = null;
    if (tiltRafRef.current !== null) {
      window.cancelAnimationFrame(tiltRafRef.current);
      tiltRafRef.current = null;
    }
    const card = cardRef.current;
    if (card) {
      delete card.dataset.tilting;
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
    }
  }, []);

  return (
    <m.div
      key={`${filterKey}-${product.id}`}
      initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              duration: 0.42,
              delay: Math.min(idx, 6) * 0.055,
              ease: [0.22, 1, 0.36, 1],
            }
      }
      className={spanClass}
    >
      <div
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          {
            '--float-dur': floatProfile.duration,
            '--float-delay': floatProfile.delay,
            '--float-dir': floatProfile.direction,
          } as React.CSSProperties
        }
        className="catalog-water-buoy"
      >
        {/* Subtle water-surface ripple ring on hover-enter (non-blocking) */}
        <span
          ref={rippleRef}
          aria-hidden="true"
          className="catalog-water-ripple"
        />

        <article
          ref={cardRef}
          style={
            {
              '--card-accent-glow': product.brand_color,
            } as React.CSSProperties
          }
          className="catalog-water-card glass-md glass-card glass-grain group flex h-full flex-col justify-between overflow-hidden rounded-[26px] p-6"
        >
          {/* Pointer-tracked liquid-light caustic highlight */}
          <span aria-hidden="true" className="catalog-water-caustic" />

          {/* Ambient brand glow */}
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
            {/* Real 16:10 Product Showcase Banner + Official Brand Badge Overlay */}
            <div
              ref={photoRef}
              className="relative mb-4 aspect-[16/10] w-full overflow-hidden rounded-2xl ring-1 ring-white/25 shadow-md"
            >
              <ProductBannerImage
                iconKey={product.icon_key}
                thumbnailUrl={product.thumbnail_url}
                alt={`${product.name} product showcase`}
                sizes="(max-width: 768px) 92vw, (max-width: 1200px) 46vw, 420px"
                className="transition-transform duration-500 ease-out group-hover:scale-[1.045]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-white/10"
              />
              <div
                className={`glossy-medallion pointer-events-none absolute bottom-2.5 left-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${product.brand_gradient} text-white ring-1 ring-white/40 transition-transform duration-300 group-hover:scale-105`}
                style={{
                  boxShadow: `0 12px 24px -6px ${product.glow_color}`,
                }}
              >
                <ProductIconImage
                  iconKey={product.icon_key}
                  iconUrl={product.icon_url}
                  alt={`${product.name} logo`}
                  width={22}
                  height={22}
                  className="h-5 w-5"
                />
              </div>

              <div className="pointer-events-none absolute top-2.5 right-2.5 flex flex-col items-end gap-1.5">
                {standoutBadge && (
                  <span
                    className={`whitespace-nowrap rounded-full px-3 py-0.5 text-[10px] font-bold backdrop-blur-md ${
                      isHeroBento && idx === 0
                        ? 'bg-gradient-to-r from-[#E2136E] to-rose-600 text-white shadow-[0_6px_16px_-4px_rgba(226,19,110,0.55)]'
                        : isHeroBento && idx === 1
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.5)]'
                          : 'bg-slate-950/70 text-white ring-1 ring-white/20'
                    }`}
                  >
                    {standoutBadge}
                  </span>
                )}
                {maxSave > 0 && (
                  <span className="whitespace-nowrap rounded-full bg-emerald-500/85 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-md">
                    Save up to {maxSave}%
                  </span>
                )}
              </div>
            </div>

            {/* Delivery Indicator + Title + Tagline */}
            <div className="mb-4 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="theme-text-muted text-[10px] font-bold uppercase tracking-wider">
                  {product.category}
                </span>
                <span className="theme-text-muted text-[10px]">•</span>
                <span className="theme-text-emerald text-[11px] font-bold">
                  {product.variants[0]?.delivery_type ?? 'Instant Delivery'}
                </span>
              </div>
              <h2 className="theme-text-primary text-lg font-extrabold tracking-tight group-hover:underline sm:text-xl">
                {product.name}
              </h2>
              <p className="theme-text-secondary line-clamp-2 text-xs font-medium leading-relaxed">
                {product.description}
              </p>
            </div>

            {/* Feature Bullets Box */}
            <div className="glass-inset mb-5 space-y-1.5 rounded-2xl px-3.5 py-3">
              {product.features.slice(0, 2).map((feat) => (
                <div
                  key={feat}
                  className="theme-text-primary flex items-center gap-2 text-xs font-medium"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                    aria-hidden="true"
                  />
                  <span className="truncate">{feat}</span>
                </div>
              ))}
            </div>
          </Link>

          {/* Footer: Price & Action Buttons */}
          <div className="theme-divider relative z-10 flex items-center justify-between gap-2 border-t pt-4">
            <div className="shrink-0">
              <span className="theme-text-muted block text-[10px] font-bold uppercase tracking-wider">
                Starting Plan
              </span>
              <div className="flex items-baseline gap-1">
                <AnimatedPriceBDT
                  amount={product.starting_price_bdt}
                  suffix={product.billing_cycle_label}
                  className="theme-text-primary text-2xl font-extrabold"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={`/products/${product.slug}`}
                prefetch={true}
                className="glass-sm theme-text-primary inline-flex items-center justify-center rounded-full px-3.5 py-2 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.96]"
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
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.95] ${
                  cartAdded
                    ? 'bg-emerald-600 text-white shadow-[0_8px_20px_-4px_rgba(16,185,129,0.5)]'
                    : 'glass-sm theme-text-primary hover:bg-[var(--brand-primary)] hover:text-white'
                }`}
              >
                {cartAdded ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setJustAdded(true);
                  onAdd(product);
                }}
                className={`group/add inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold text-white ring-1 ring-white/20 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.96] ${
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
                      className="h-3.5 w-3.5 transition-transform duration-150 group-hover/add:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </>
                )}
              </button>
            </div>
          </div>
        </article>
      </div>
    </m.div>
  );
});

interface ProductsCatalogClientProps {
  products?: Product[];
  /** Computed from the CMS reviews; without any, the tile shows the number of subscriptions instead. */
  reviewStats?: ReviewStats;
}

export function ProductsCatalogClient({
  products = PRODUCTS,
  reviewStats,
}: ProductsCatalogClientProps) {
  const router = useRouter();
  const { addItem, setIsCartOpen, searchQuery, setSearchQuery } = useCart();
  const { animateAddToCart } = useCartAnimation();
  const reducedMotion = Boolean(useReducedMotion());
  const isFinePointer = useIsFinePointer();

  const gridSectionRef = useRef<HTMLElement>(null);
  const inViewRef = useRef(true);
  const docHiddenRef = useRef(false);

  const syncWaterPause = useCallback(() => {
    const el = gridSectionRef.current;
    if (!el) return;
    const paused = !inViewRef.current || docHiddenRef.current;
    el.classList.toggle('catalog-water-paused', paused);
    el.dataset.catalogWaterPaused = paused ? 'true' : 'false';
  }, []);

  // Pause idle CSS water-float animations off-screen (IntersectionObserver) and when document is hidden
  useEffect(() => {
    const el = gridSectionRef.current;
    if (!el || typeof window === 'undefined') return;

    docHiddenRef.current = document.hidden;

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              inViewRef.current = Boolean(entry?.isIntersecting);
              syncWaterPause();
            },
            { threshold: 0.02 }
          )
        : null;

    io?.observe(el);

    const onVisibilityChange = () => {
      docHiddenRef.current = document.hidden;
      syncWaterPause();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    syncWaterPause();

    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [syncWaterPause]);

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

  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>('All');
  const [sortMode, setSortMode] = useState<SortMode>('popular');

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = products.filter((p) => {
      const matchesCat =
        selectedCategory === 'All' || p.category === selectedCategory;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.short_name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });

    if (sortMode === 'price-low') {
      return [...filtered].sort(
        (a, b) => a.starting_price_bdt - b.starting_price_bdt
      );
    }
    if (sortMode === 'price-high') {
      return [...filtered].sort(
        (a, b) => b.starting_price_bdt - a.starting_price_bdt
      );
    }
    return filtered;
  }, [products, selectedCategory, searchQuery, sortMode]);

  const filterKey = `${selectedCategory}|${sortMode}`;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8">
      {/* Header Hero Card */}
      <section className="mb-6">
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="overflow-hidden rounded-[28px] p-6 sm:p-10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none -top-20 left-1/4 absolute h-72 w-72 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(99, 102, 241, 0.28) 0%, rgba(236, 72, 153, 0.14) 48%, transparent 72%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none top-0 right-1/5 absolute h-80 w-80 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(6, 182, 212, 0.26) 0%, rgba(52, 211, 153, 0.14) 50%, transparent 72%)',
            }}
          />

          <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="glass-sm theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                  01 / Catalog
                </span>
                <span className="glass-sm theme-text-primary inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-bold">
                  <span aria-hidden="true" className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#E2136E]" />
                    <span className="h-2 w-2 rounded-full bg-[#F6921E]" />
                  </span>
                  bKash &amp; Nagad Ready
                </span>
              </div>

              <h1 className="theme-text-primary text-3xl font-extrabold tracking-tight sm:text-5xl">
                All Subscriptions
              </h1>
              <p className="theme-text-secondary max-w-xl text-sm font-medium leading-relaxed sm:text-base">
                Instant credentials delivered in minutes via WhatsApp &amp;
                Email. Genuine shared &amp; private plans priced in BDT ৳ with
                full-term replacement protection.
              </p>
            </div>

            {/* Trust Indicator Metric Glass Tiles with subtle water sheen */}
            <div className="grid w-full grid-cols-3 gap-2.5 sm:w-auto sm:gap-3">
              <div className="catalog-water-tile glass-inset flex min-w-[96px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:min-w-[100px] sm:px-4">
                <span className="theme-text-accent text-lg font-extrabold tabular-nums sm:text-xl">
                  {countPlans(products)}
                </span>
                <span className="theme-text-muted text-[11px] font-semibold">
                  Active Plans
                </span>
              </div>

              <div className="catalog-water-tile glass-inset flex min-w-[96px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:min-w-[100px] sm:px-4">
                <div className="flex items-center gap-1">
                  <span className="theme-text-primary text-lg font-extrabold tabular-nums sm:text-xl">
                    {reviewStats?.average ?? products.length}
                  </span>
                  {reviewStats?.average && (
                    <Star
                      className="h-4 w-4 fill-amber-400 text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <span className="theme-text-muted text-[11px] font-semibold capitalize">
                  {reviewStats?.average
                    ? formatReviewCount(reviewStats.count)
                    : 'Subscriptions'}
                </span>
              </div>

              <div className="catalog-water-tile glass-inset flex min-w-[96px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:min-w-[100px] sm:px-4">
                <span className="theme-text-emerald whitespace-nowrap text-lg font-extrabold tabular-nums sm:text-xl">
                  2–10 min
                </span>
                <span className="theme-text-muted text-[11px] font-semibold">
                  Delivery
                </span>
              </div>
            </div>
          </div>
        </GlassCard>
      </section>

      {/* Floating Filter & Sort Controls Bar with Sliding layoutId Pill */}
      <section className="mb-7" aria-label="Catalog filters">
        <div className="glass-md glass-card glass-grain flex flex-col items-stretch justify-between gap-3 rounded-2xl p-3 md:flex-row md:items-center">
          <div className="custom-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {CATEGORY_FILTERS.map((cat) => {
              const active = selectedCategory === cat;
              const count =
                cat === 'All'
                  ? products.length
                  : products.filter((p) => p.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  aria-pressed={active}
                  className={`relative shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 ease-out active:scale-[0.97] ${
                    active
                      ? 'text-white'
                      : 'glass-inset theme-text-secondary hover:opacity-90'
                  }`}
                >
                  {active && (
                    <m.span
                      layoutId="catalog-category-pill"
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : {
                              type: 'spring',
                              stiffness: 500,
                              damping: 34,
                            }
                      }
                      className="brand-cta pointer-events-none absolute inset-0 rounded-full"
                    />
                  )}
                  <span className="relative z-10 tabular-nums">
                    {cat} ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 md:w-60">
              <label htmlFor="catalog-search" className="visually-hidden">
                Search catalog subscriptions
              </label>
              <Search
                className="theme-text-muted pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search subscriptions..."
                className="glass-inset theme-text-primary h-9 w-full rounded-full pl-9 pr-3 text-xs font-medium placeholder:text-slate-400"
              />
            </div>

            <div className="glass-sm relative flex h-9 items-center rounded-full px-3.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent-color)]">
              <label htmlFor="catalog-sort" className="visually-hidden">
                Sort subscriptions
              </label>
              <ArrowUpDown
                className="theme-text-muted pointer-events-none mr-1.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <select
                id="catalog-sort"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="theme-text-primary cursor-pointer bg-transparent py-1 pr-1 text-xs font-bold leading-normal focus:outline-none"
              >
                <option value="popular" className="bg-[Canvas] text-[CanvasText]">
                  Most Popular
                </option>
                <option value="price-low" className="bg-[Canvas] text-[CanvasText]">
                  Price: Low to High
                </option>
                <option value="price-high" className="bg-[Canvas] text-[CanvasText]">
                  Price: High to Low
                </option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Bento Product Grid with Floating-on-Water Cards */}
      <section
        id="catalog-grid"
        ref={gridSectionRef}
        data-catalog-water-paused="false"
        className="mb-10"
      >
        {visibleProducts.length === 0 ? (
          <GlassCard
            tier="md"
            floatClassName="glass-float"
            className="rounded-3xl p-10 text-center"
          >
            <p className="theme-text-primary text-base font-bold">
              No matching subscriptions found.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="brand-cta mt-4 inline-flex items-center rounded-full px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-transform duration-150 active:scale-95"
            >
              Reset Filters
            </button>
          </GlassCard>
        ) : (
          (() => {
            const isBentoMode =
              selectedCategory === 'All' &&
              !searchQuery.trim() &&
              sortMode === 'popular' &&
              visibleProducts.length >= 2;
            return (
              <div
                className={
                  isBentoMode
                    ? 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-6'
                    : 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3'
                }
              >
                {visibleProducts.map((product, idx) => (
                  <CatalogProductCard
                    key={product.id}
                    product={product}
                    idx={idx}
                    isHeroBento={isBentoMode && idx < 2}
                    spanClass={
                      isBentoMode
                        ? getCatalogBentoSpan(idx, visibleProducts.length)
                        : ''
                    }
                    filterKey={filterKey}
                    reducedMotion={reducedMotion}
                    isFinePointer={isFinePointer}
                    onAdd={handleBuyNow}
                    onFlyAdd={handleFlyAdd}
                  />
                ))}
              </div>
            );
          })()
        )}
      </section>

      {/* Bottom 4-Column Trust & Guarantee Bento Strip */}
      <section aria-label="Service guarantees">
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="grid grid-cols-1 gap-4 rounded-3xl p-4 sm:grid-cols-2 sm:gap-5 sm:p-6 lg:grid-cols-4"
        >
          <div className="catalog-water-tile group relative z-10 flex items-start gap-3.5 rounded-2xl border border-transparent p-2.5">
            <div className="float-gentle flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500 transition-transform duration-300 group-hover:scale-105">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="theme-text-primary text-sm font-extrabold">
                100% Genuine Accounts
              </h3>
              <p className="theme-text-secondary mt-1 text-xs font-medium leading-relaxed">
                Full-period replacement warranty on every subscription.
              </p>
            </div>
          </div>

          <div className="catalog-water-tile group relative z-10 flex items-start gap-3.5 rounded-2xl border border-transparent p-2.5">
            <div className="theme-chip float-gentle glass-float-delay-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-105">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="theme-text-primary text-sm font-extrabold">
                2–10 Min Delivery
              </h3>
              <p className="theme-text-secondary mt-1 text-xs font-medium leading-relaxed">
                Credentials delivered fast via WhatsApp &amp; Email.
              </p>
            </div>
          </div>

          <div className="catalog-water-tile group relative z-10 flex items-start gap-3.5 rounded-2xl border border-transparent p-2.5">
            <div className="float-gentle glass-float-delay-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pink-500/15 text-pink-500 transition-transform duration-300 group-hover:scale-105">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="theme-text-primary text-sm font-extrabold">
                bKash &amp; Nagad Verified
              </h3>
              <p className="theme-text-secondary mt-1 text-xs font-medium leading-relaxed">
                Local BDT pricing with zero hidden USD gateway fees.
              </p>
            </div>
          </div>

          <div className="catalog-water-tile group relative z-10 flex items-start gap-3.5 rounded-2xl border border-transparent p-2.5">
            <div className="float-gentle glass-float-delay-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-500 transition-transform duration-300 group-hover:scale-105">
              <Headphones className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="theme-text-primary text-sm font-extrabold">
                24/7 WhatsApp Support
              </h3>
              <p className="theme-text-secondary mt-1 text-xs font-medium leading-relaxed">
                Our Dhaka team resolves any issue under 15 minutes.
              </p>
            </div>
          </div>
        </GlassCard>
      </section>
    </div>
  );
}
