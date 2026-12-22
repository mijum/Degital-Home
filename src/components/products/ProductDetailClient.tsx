'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { m, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Flame,
  Home,
  Info,
  KeyRound,
  Laptop,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingCart,
  Star,
  Zap,
} from 'lucide-react';
import { AnimatedPriceBDT } from '@/components/ui/AnimatedPriceBDT';
import { SpinCard3D } from '@/components/showcase/SpinCard3D';
import { BrandIcon, ProductBannerImage } from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCart } from '@/context/CartContext';
import { useCartAnimation } from '@/context/CartAnimationContext';
import { safeExternalHref } from '@/lib/url';
import {
  DEFAULT_SITE_SETTINGS,
  formatBDT,
  getDefaultVariant,
} from '@/data/products';
import {
  computeVariantSavings,
  formatDurationShortTag,
  getAccessTierDetails,
  getAccessTypeComparison,
  getContrastingComparisonPair,
} from '@/lib/liquid-glass';
import { formatReviewCount, type ReviewStats } from '@/lib/review-stats';
import type { DeliveryType, Product, SiteSettings } from '@/types/store';

interface ProductDetailClientProps {
  product: Product;
  siteSettings?: SiteSettings;
  /** This product's own reviews; the rating is hidden when there are none. */
  reviewStats?: ReviewStats;
}

export function ProductDetailClient({
  product,
  siteSettings,
  reviewStats,
}: ProductDetailClientProps) {
  const settings = siteSettings ?? DEFAULT_SITE_SETTINGS;
  const router = useRouter();
  const { addItem, setIsCartOpen } = useCart();
  const { animateAddToCart } = useCartAnimation();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [showFullComparison, setShowFullComparison] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState<'3d' | 'banner'>('3d');
  const [justAdded, setJustAdded] = useState(false);
  const bannerWrapRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const deliveryTypes = useMemo(() => {
    const unique: DeliveryType[] = [];
    for (const v of product.variants) {
      if (!unique.includes(v.delivery_type)) {
        unique.push(v.delivery_type);
      }
    }
    return unique;
  }, [product.variants]);

  const defaultVariant = useMemo(() => getDefaultVariant(product), [product]);
  const [selectedDelivery, setSelectedDelivery] = useState<DeliveryType>(
    defaultVariant.delivery_type
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    defaultVariant.id
  );

  const variantsForType = useMemo(() => {
    const filtered = product.variants.filter(
      (v) => v.delivery_type === selectedDelivery
    );
    return filtered.length > 0 ? filtered : product.variants;
  }, [product.variants, selectedDelivery]);

  const activeVariant = useMemo(() => {
    return (
      variantsForType.find((v) => v.id === selectedVariantId) ??
      variantsForType[0]
    );
  }, [variantsForType, selectedVariantId]);

  const activeSavings = useMemo(
    () => computeVariantSavings(activeVariant),
    [activeVariant]
  );

  const activeAccessSpec = useMemo(
    () => getAccessTypeComparison(selectedDelivery),
    [selectedDelivery]
  );

  const activeTierDetails = useMemo(
    () => getAccessTierDetails(product, selectedDelivery),
    [product, selectedDelivery]
  );

  const sharedTierDetails = useMemo(
    () => getAccessTierDetails(product, 'Shared Profile'),
    [product]
  );

  const personalDeliveryType = useMemo<DeliveryType>(
    () =>
      deliveryTypes.find((t) => t !== 'Shared Profile') ?? 'Private Account',
    [deliveryTypes]
  );

  const personalTierDetails = useMemo(
    () => getAccessTierDetails(product, personalDeliveryType),
    [product, personalDeliveryType]
  );

  const isSharedActive = selectedDelivery === 'Shared Profile';

  const comparisonPair = useMemo(
    () => getContrastingComparisonPair(deliveryTypes),
    [deliveryTypes]
  );

  const handleSelectDelivery = (type: DeliveryType) => {
    setSelectedDelivery(type);
    const firstMatch = product.variants.find((v) => v.delivery_type === type);
    if (firstMatch) {
      setSelectedVariantId(firstMatch.id);
    }
  };

  const monthlyRate = Math.round(
    activeVariant.price_bdt / Math.max(1, activeVariant.duration_months)
  );

  const handleBuyNow = () => {
    addItem(product, activeVariant, { silent: true });
    setIsCartOpen(false);
    router.push('/checkout');
  };

  const handleAnimatedAdd = async () => {
    const ok = await animateAddToCart({
      product,
      variant: activeVariant,
      sourceElement: bannerWrapRef.current,
    });
    if (ok && isMountedRef.current) {
      setJustAdded(true);
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
      addedTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) setJustAdded(false);
      }, 1500);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-32 pt-5 sm:px-6 md:pb-20 lg:pt-7">
      {/* Interactive Breadcrumb & Back Navigation */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <nav
          aria-label="Breadcrumb"
          className="glass-sm flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold"
        >
          <Link
            href="/"
            prefetch={true}
            className="theme-text-secondary inline-flex items-center gap-1 transition hover:text-indigo-500"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <span className="theme-text-muted">/</span>
          <Link
            href="/products"
            prefetch={true}
            className="theme-text-secondary transition hover:text-indigo-500"
          >
            Products
          </Link>
          <span className="theme-text-muted">/</span>
          <span className="theme-text-accent truncate font-bold">
            {product.name}
          </span>
        </nav>

        <Link
          href="/products"
          prefetch={true}
          className="glass-sm theme-text-secondary group hidden items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] sm:inline-flex"
        >
          <ArrowLeft
            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-1"
            aria-hidden="true"
          />
          <span>Back to Subscriptions</span>
        </Link>
      </div>

      {/* Main 2-Column 12-Col Bento Layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (5 Cols): Showcase Card + More About Product */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* Card 1: Product Showcase Card */}
          <GlassCard
            tier="md"
            floatClassName="glass-float"
            className="group flex flex-col items-center overflow-hidden rounded-3xl p-6 text-center sm:p-8"
          >
            <div className="relative z-10 mb-6 flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Verified In Stock
              </span>

              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1 text-xs font-bold text-white shadow-sm">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                {product.badge ?? 'Most Popular'}
              </span>
            </div>

            {/* Interactive 3D Front/Back Subscription Card & Full Showcase Banner */}
            <div className="relative z-10 mb-3 flex w-full items-center justify-center">
              <div
                className="glass-inset inline-flex items-center rounded-full p-0.5"
                role="group"
                aria-label="Product visual view"
              >
                <button
                  type="button"
                  onClick={() => setShowcaseMode('3d')}
                  aria-pressed={showcaseMode === '3d'}
                  className={`rounded-full px-3.5 py-1 text-[11px] font-bold transition-colors ${
                    showcaseMode === '3d'
                      ? 'brand-cta text-white'
                      : 'theme-text-secondary hover:opacity-90'
                  }`}
                >
                  3D Card
                </button>
                <button
                  type="button"
                  onClick={() => setShowcaseMode('banner')}
                  aria-pressed={showcaseMode === 'banner'}
                  className={`rounded-full px-3.5 py-1 text-[11px] font-bold transition-colors ${
                    showcaseMode === 'banner'
                      ? 'brand-cta text-white'
                      : 'theme-text-secondary hover:opacity-90'
                  }`}
                >
                  Banner
                </button>
              </div>
            </div>

            <div className="relative z-10 my-2 flex w-full items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none -inset-10 absolute rounded-full opacity-75"
                style={{
                  background: `radial-gradient(circle, ${product.brand_color}55 0%, ${product.brand_color}1a 45%, transparent 72%)`,
                }}
              />
              {showcaseMode === '3d' ? (
                <SpinCard3D product={product} cardRef={bannerWrapRef} />
              ) : (
                <div
                  ref={bannerWrapRef}
                  className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl ring-1 ring-white/30 shadow-xl"
                >
                  <ProductBannerImage
                    iconKey={product.icon_key}
                    thumbnailUrl={product.thumbnail_url}
                    alt={`${product.name} product showcase`}
                    sizes="(max-width: 1024px) 92vw, 480px"
                    priority
                    className="transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-white/10"
                  />
                  <div
                    className={`glossy-medallion pointer-events-none absolute bottom-3 left-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${product.brand_gradient} p-2 text-white ring-1 ring-white/40`}
                    style={{
                      boxShadow: `0 12px 26px -6px ${product.glow_color}`,
                    }}
                  >
                    <BrandIcon
                      iconKey={product.icon_key}
                      iconUrl={product.icon_url}
                      className="h-7 w-7"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Feature Spec Pill Tags (reflects active Shared vs Private access tier) */}
            <div className="relative z-10 mt-5 flex flex-wrap justify-center gap-2">
              {activeTierDetails.features.slice(0, 3).map((feat) => (
                <span
                  key={feat}
                  className="glass-inset theme-text-primary inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-emerald-500"
                    aria-hidden="true"
                  />
                  <span>{feat}</span>
                </span>
              ))}
            </div>

            {/* Mini 3-Column Trust Strip */}
            <div className="glass-inset relative z-10 mt-6 grid w-full grid-cols-3 items-center divide-x divide-slate-400/20 rounded-2xl p-3 text-center">
              <div className="flex flex-col items-center px-2">
                <Zap
                  className="theme-text-accent h-4 w-4"
                  aria-hidden="true"
                />
                <span className="theme-text-primary mt-1 text-xs font-bold">
                  2–10 Mins
                </span>
                <span className="theme-text-muted text-[10px] font-medium">
                  Auto Delivery
                </span>
              </div>

              <div className="flex flex-col items-center px-2">
                <ShieldCheck
                  className="h-4 w-4 text-emerald-500"
                  aria-hidden="true"
                />
                <span className="theme-text-primary mt-1 text-xs font-bold">
                  Full Term
                </span>
                <span className="theme-text-muted text-[10px] font-medium">
                  Warranty
                </span>
              </div>

              <div className="flex flex-col items-center px-2">
                <CheckCircle2
                  className="h-4 w-4 text-sky-500"
                  aria-hidden="true"
                />
                <span className="theme-text-primary mt-1 text-xs font-bold">
                  BD Payments
                </span>
                <span className="theme-text-muted text-[10px] font-medium">
                  bKash / Nagad
                </span>
              </div>
            </div>
          </GlassCard>

          {/* Card 2: More About Product */}
          <GlassCard
            tier="md"
            floatClassName="glass-float glass-float-delay-1"
            className="flex flex-col gap-5 overflow-hidden rounded-3xl p-6 sm:p-8"
          >
            <div className="relative z-10 flex items-center gap-3">
              <div className="theme-chip flex h-9 w-9 items-center justify-center rounded-full">
                <Info className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="theme-text-primary text-lg font-extrabold tracking-tight">
                More About {product.short_name}
              </h2>
            </div>

            <div className="relative z-10">
              <h3 className="theme-text-primary flex items-center gap-1.5 text-sm font-bold">
                <CheckCircle2
                  className="h-4 w-4 text-emerald-500"
                  aria-hidden="true"
                />
                What&apos;s Included ({selectedDelivery})
              </h3>
              <ul className="mt-2.5 space-y-2">
                {activeTierDetails.features.map((feat) => (
                  <li
                    key={feat}
                    className="theme-text-secondary flex items-start gap-2 text-xs font-medium leading-relaxed sm:text-sm"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                      aria-hidden="true"
                    />
                    <span>{feat}</span>
                  </li>
                ))}
                {product.features
                  .filter((f) => !activeTierDetails.features.includes(f))
                  .slice(0, 3)
                  .map((feat) => (
                    <li
                      key={`base-${feat}`}
                      className="theme-text-secondary flex items-start gap-2 text-xs font-medium leading-relaxed sm:text-sm"
                    >
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500"
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
              </ul>
            </div>

            <div className="theme-divider relative z-10 border-t pt-4">
              <h3 className="theme-text-primary flex items-center gap-1.5 text-sm font-bold">
                <Zap className="theme-text-accent h-4 w-4" aria-hidden="true" />
                Instant Delivery Process
              </h3>
              <p className="theme-text-secondary mt-1.5 text-xs font-medium leading-relaxed sm:text-sm">
                {activeTierDetails.deliveryNote}
              </p>
            </div>

            <div className="glass-inset relative z-10 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-emerald-500">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span className="theme-text-primary text-xs font-extrabold sm:text-sm">
                  Replacement Warranty Policy
                </span>
              </div>
              <p className="theme-text-secondary mt-1.5 text-xs font-medium leading-relaxed">
                Backed by full-duration replacement assurance. If you ever
                experience login or verification hiccups, our Dhaka support desk
                resolves or replaces it in under 15 minutes.
              </p>
            </div>
          </GlassCard>
        </div>

        {/* RIGHT COLUMN (7 Cols): Configurator & Action Cards */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* Card 1: Title, Rating, Sliding layoutId Access Type & Quick Plan Comparison Strip */}
          <GlassCard
            tier="md"
            floatClassName="glass-float glass-float-delay-1"
            className="flex flex-col gap-5 overflow-hidden rounded-3xl p-6 sm:p-8"
          >
            <div className="relative z-10 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <span className="theme-text-accent text-xs font-bold uppercase tracking-widest">
                  {product.category} · Original Subscription
                </span>
                <h1 className="theme-text-primary mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {product.name}
                </h1>
              </div>

              {reviewStats?.average && (
                <div className="glass-inset inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold tabular-nums sm:self-center">
                  <Star
                    className="h-4 w-4 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                  <span className="theme-text-primary">{reviewStats.average}</span>
                  <span className="theme-text-muted">
                    ({formatReviewCount(reviewStats.count)})
                  </span>
                </div>
              )}
            </div>

            <div className="glass-inset relative z-10 rounded-2xl p-4">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="theme-text-accent text-[11px] font-extrabold uppercase tracking-wider">
                  {selectedDelivery} · {activeAccessSpec.headline}
                </span>
                <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-bold text-indigo-500">
                  {activeTierDetails.devices}
                </span>
              </div>
              <p
                data-testid="active-access-description"
                className="theme-text-secondary text-sm font-medium leading-relaxed"
              >
                {activeTierDetails.description}
              </p>
            </div>

            {/* Profile / Delivery Type Selector with Sliding layoutId Pill */}
            <div className="relative z-10">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="theme-text-primary text-xs font-bold uppercase tracking-wider">
                  {deliveryTypes.length > 1
                    ? 'Choose Profile / Access Type'
                    : 'Delivery Access Type'}
                </p>

                <button
                  type="button"
                  onClick={() => setShowFullComparison((prev) => !prev)}
                  aria-expanded={showFullComparison}
                  className="glass-sm theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition-transform duration-150 ease-out active:scale-95"
                >
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {showFullComparison
                      ? 'Hide Plan Comparison'
                      : 'Compare Shared vs Personal'}
                  </span>
                </button>
              </div>

              <div
                className={`glass-inset grid gap-2.5 rounded-2xl p-2 ${
                  deliveryTypes.length > 1
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1'
                }`}
              >
                {deliveryTypes.map((type) => {
                  const isActive = selectedDelivery === type;
                  const lowestForType = Math.min(
                    ...product.variants
                      .filter((v) => v.delivery_type === type)
                      .map((v) => v.price_bdt)
                  );
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleSelectDelivery(type)}
                      aria-pressed={isActive}
                      className={`relative flex flex-col overflow-hidden rounded-xl p-4 text-left transition-transform duration-150 ease-out active:scale-[0.98] ${
                        isActive
                          ? 'text-white'
                          : 'glass-sm theme-text-primary'
                      }`}
                    >
                      {isActive && (
                        <m.span
                          layoutId="pdp-access-type-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 500,
                            damping: 34,
                          }}
                          className="pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 shadow-lg shadow-indigo-500/30"
                        />
                      )}
                      <div className="relative z-10 flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-extrabold">{type}</span>
                        {isActive ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <span className="theme-text-accent text-xs font-bold tabular-nums">
                            From {formatBDT(lowestForType)}
                          </span>
                        )}
                      </div>
                      <span
                        className={`relative z-10 mt-1 text-xs font-medium ${
                          isActive ? 'text-white/85' : 'theme-text-muted'
                        }`}
                      >
                        {type === 'Private Account'
                          ? 'Full dedicated credentials · Multi-screen'
                          : type === 'Personal Invite'
                            ? 'Activated directly on your personal email'
                            : type === 'Family Slot'
                              ? 'Official family invitation to your account'
                              : 'Dedicated PIN-locked profile slot'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Compact 3-Item Trust Strip Near Plan Selector */}
              <div
                aria-label="Subscription trust guarantees"
                className="glass-inset mt-3 grid grid-cols-1 gap-2 rounded-2xl p-3 sm:grid-cols-3"
              >
                <div className="flex items-center gap-2">
                  <span className="theme-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-xl">
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="theme-text-primary truncate text-xs font-extrabold">
                      Instant Delivery
                    </p>
                    <p className="theme-text-muted truncate text-[10px] font-medium">
                      2–10 mins on WhatsApp
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="theme-text-primary truncate text-xs font-extrabold">
                      Full-Period Replacement Warranty
                    </p>
                    <p className="theme-text-muted truncate text-[10px] font-medium">
                      100% term coverage
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500">
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="theme-text-primary truncate text-xs font-extrabold">
                      24/7 WhatsApp Support
                    </p>
                    <p className="theme-text-muted truncate text-[10px] font-medium">
                      Direct Dhaka helpdesk
                    </p>
                  </div>
                </div>
              </div>

              {/* 5-Row Visual Comparison for Shared Profile vs. Personal / Private Access */}
              <div className="glass-inset mt-3 rounded-2xl p-3.5 sm:p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="theme-text-primary text-xs font-extrabold">
                    Shared Profile vs. Personal / Private Access
                  </span>
                  <span className="theme-chip rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                    Selected: {activeAccessSpec.shortLabel}
                  </span>
                </div>

                {/* Column Headers with Active Column Highlight */}
                <div className="mb-2 grid grid-cols-12 items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                  <div className="theme-text-muted col-span-4">Feature</div>
                  <div
                    data-active-column={isSharedActive ? 'true' : 'false'}
                    className={`col-span-4 rounded-xl px-2.5 py-1.5 text-center transition ${
                      isSharedActive
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                        : 'theme-text-secondary'
                    }`}
                  >
                    Shared Profile
                  </div>
                  <div
                    data-active-column={!isSharedActive ? 'true' : 'false'}
                    className={`col-span-4 rounded-xl px-2.5 py-1.5 text-center transition ${
                      !isSharedActive
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                        : 'theme-text-secondary'
                    }`}
                  >
                    {personalTierDetails.spec.shortLabel}
                  </div>
                </div>

                <div className="divide-y divide-slate-400/15 text-xs">
                  {/* Row 1: Devices Allowed */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2">
                    <div className="theme-text-muted col-span-4 flex items-center gap-1.5 font-bold">
                      <Laptop
                        className="theme-text-accent h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Devices Allowed</span>
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {sharedTierDetails.devices}
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        !isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {personalTierDetails.devices}
                    </div>
                  </div>

                  {/* Row 2: Account & Password Control */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2">
                    <div className="theme-text-muted col-span-4 flex items-center gap-1.5 font-bold">
                      <KeyRound
                        className="h-3.5 w-3.5 shrink-0 text-amber-500"
                        aria-hidden="true"
                      />
                      <span>Account Control</span>
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {sharedTierDetails.spec.control}
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        !isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {personalTierDetails.spec.control}
                    </div>
                  </div>

                  {/* Row 3: PIN / Privacy */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2">
                    <div className="theme-text-muted col-span-4 flex items-center gap-1.5 font-bold">
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                        aria-hidden="true"
                      />
                      <span>PIN / Privacy</span>
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {sharedTierDetails.spec.pinSecurity}
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        !isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {personalTierDetails.spec.pinSecurity}
                    </div>
                  </div>

                  {/* Row 4: Delivery Format */}
                  <div className="grid grid-cols-12 items-center gap-2 py-2">
                    <div className="theme-text-muted col-span-4 flex items-center gap-1.5 font-bold">
                      <Zap
                        className="h-3.5 w-3.5 shrink-0 text-violet-500"
                        aria-hidden="true"
                      />
                      <span>Delivery Format</span>
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {sharedTierDetails.spec.deliveryFormat}
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        !isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {personalTierDetails.spec.deliveryFormat}
                    </div>
                  </div>

                  {/* Row 5: Warranty */}
                  <div className="grid grid-cols-12 items-center gap-2 pt-2">
                    <div className="theme-text-muted col-span-4 flex items-center gap-1.5 font-bold">
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0 text-sky-500"
                        aria-hidden="true"
                      />
                      <span>Warranty</span>
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {sharedTierDetails.spec.warranty}
                    </div>
                    <div
                      className={`col-span-4 rounded-lg px-2 py-1.5 ${
                        !isSharedActive
                          ? 'bg-indigo-500/10 theme-text-primary font-bold ring-1 ring-indigo-500/30'
                          : 'theme-text-secondary font-medium'
                      }`}
                    >
                      {personalTierDetails.spec.warranty}
                    </div>
                  </div>
                </div>

                {showFullComparison && (
                  <m.div
                    initial={
                      shouldReduceMotion ? false : { opacity: 0, y: -4 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <div className="theme-divider mt-3.5 grid grid-cols-1 gap-3 border-t pt-3.5 sm:grid-cols-2">
                      {comparisonPair.map((spec) => {
                        const isCurrent =
                          spec.deliveryType === selectedDelivery;
                        return (
                          <div
                            key={spec.deliveryType}
                            className={`rounded-xl p-3 text-xs ${
                              isCurrent
                                ? 'theme-chip ring-1 ring-indigo-500/40'
                                : 'glass-sm'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="theme-text-primary font-extrabold">
                                {spec.shortLabel}
                              </span>
                              <span className="theme-text-accent text-[10px] font-bold">
                                {spec.highlightTag}
                              </span>
                            </div>
                            <p className="theme-text-secondary mt-1 font-semibold">
                              {spec.headline}
                            </p>
                            <ul className="theme-text-muted mt-2 space-y-1 text-[11px] font-medium">
                              <li>• {spec.devices}</li>
                              <li>• {spec.pinSecurity}</li>
                              <li>• {spec.warranty}</li>
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  </m.div>
                )}
              </div>
            </div>
          </GlassCard>

          {/* Card 2: Select Duration Grid with Sliding layoutId Indicator */}
          <GlassCard
            tier="md"
            floatClassName="glass-float glass-float-delay-2"
            className="flex flex-col gap-4 overflow-hidden rounded-3xl p-6 sm:p-8"
          >
            <div className="relative z-10 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="theme-text-primary text-lg font-extrabold tracking-tight">
                  Select Plan Duration
                </h2>
                <p className="theme-text-secondary mt-0.5 text-xs font-medium sm:text-sm">
                  Choose your subscription length to unlock multi-month savings.
                </p>
              </div>

              {/* Compact Quick Duration Pill Switcher (1M / 3M / 6M / 1Y) */}
              {variantsForType.length > 1 && (
                <div
                  role="group"
                  aria-label="Quick duration selector"
                  className="glass-inset inline-flex items-center gap-1 self-start rounded-full p-1 sm:self-center"
                >
                  {variantsForType.map((variant) => {
                    const isSelected = variant.id === activeVariant.id;
                    const shortTag = formatDurationShortTag(
                      variant.duration_months
                    );
                    return (
                      <button
                        key={`pill-${variant.id}`}
                        type="button"
                        onClick={() => setSelectedVariantId(variant.id)}
                        aria-label={`Quick select ${shortTag} duration`}
                        className={`relative rounded-full px-3 py-1 text-xs font-extrabold transition-transform duration-150 ease-out active:scale-95 ${
                          isSelected
                            ? 'text-white'
                            : 'theme-text-secondary hover:text-indigo-500'
                        }`}
                      >
                        {isSelected && (
                          <m.span
                            layoutId="pdp-duration-quick-pill"
                            transition={{
                              type: 'spring',
                              stiffness: 500,
                              damping: 34,
                            }}
                            className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm"
                          />
                        )}
                        <span className="relative z-10 tabular-nums">
                          {shortTag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="relative z-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {variantsForType.map((variant) => {
                const isSelected = variant.id === activeVariant.id;
                const perMonth = Math.round(
                  variant.price_bdt / Math.max(1, variant.duration_months)
                );
                const savings = computeVariantSavings(variant);
                const pillText = savings.saveBadgeText;

                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    aria-pressed={isSelected}
                    className={`relative flex flex-col justify-between rounded-2xl p-4 text-left transition-transform duration-150 ease-out active:scale-[0.98] ${
                      isSelected
                        ? 'theme-text-primary'
                        : 'glass-inset theme-text-primary'
                    }`}
                  >
                    {isSelected && (
                      <m.span
                        layoutId="pdp-duration-card-highlight"
                        transition={{
                          type: 'spring',
                          stiffness: 500,
                          damping: 34,
                        }}
                        className="theme-chip pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-indigo-500 shadow-lg shadow-indigo-500/15"
                      />
                    )}

                    {pillText && (
                      <span className="pointer-events-none absolute -top-2.5 right-3 z-20 rounded-full bg-gradient-to-r from-emerald-500 to-indigo-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                        {pillText}
                      </span>
                    )}

                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-extrabold ${
                          isSelected ? 'theme-text-accent' : 'theme-text-primary'
                        }`}
                      >
                        {variant.label}
                      </span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-400/20 text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="relative z-10 mt-3 flex items-baseline gap-2 tabular-nums">
                      <span className="theme-text-primary text-xl font-extrabold">
                        {formatBDT(variant.price_bdt)}
                      </span>
                      {variant.original_price_bdt && (
                        <span className="theme-text-muted text-xs line-through">
                          {formatBDT(variant.original_price_bdt)}
                        </span>
                      )}
                    </div>

                    <span className="theme-text-muted relative z-10 mt-1 text-xs font-semibold tabular-nums">
                      {formatBDT(perMonth)} / month effective
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          {/* Card 3: Action Bar & Checkout Card with Animated BDT Price Roll */}
          <GlassCard
            tier="md"
            floatClassName="glass-float glass-float-delay-3"
            className="flex flex-col gap-4 overflow-hidden rounded-3xl p-6 sm:p-8"
          >
            <div className="glass-inset relative z-10 flex flex-col justify-between gap-2 rounded-2xl p-4 sm:flex-row sm:items-center">
              <div>
                <span className="theme-text-muted text-[11px] font-bold uppercase tracking-wider">
                  Total Payable
                </span>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2.5">
                  <AnimatedPriceBDT
                    amount={activeVariant.price_bdt}
                    className="theme-text-accent text-3xl font-extrabold tracking-tight sm:text-4xl"
                  />
                  {activeVariant.original_price_bdt && (
                    <span className="theme-text-muted text-sm line-through tabular-nums">
                      {formatBDT(activeVariant.original_price_bdt)}
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30 tabular-nums">
                    {formatBDT(monthlyRate)}/mo
                  </span>
                  {activeSavings.percentSaved > 0 && (
                    <m.span
                      key={`save-${activeVariant.id}`}
                      initial={
                        shouldReduceMotion
                          ? false
                          : { opacity: 0, scale: 0.9, y: 2 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-xs font-extrabold text-white shadow-sm shadow-emerald-500/30 tabular-nums"
                    >
                      <span>Save {activeSavings.percentSaved}%</span>
                      {activeSavings.isMultiMonth && (
                        <span>
                          (৳{activeSavings.amountSavedBdt.toLocaleString('en-BD')})
                        </span>
                      )}
                    </m.span>
                  )}
                </div>
              </div>

              <div className="theme-text-secondary flex items-center gap-1.5 text-xs font-semibold">
                <RefreshCw
                  className="h-4 w-4 text-emerald-500"
                  aria-hidden="true"
                />
                <span>Full-Period Warranty</span>
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleAnimatedAdd}
                className={`group/cart flex h-13 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] ${
                  justAdded
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/25'
                    : 'glass-sm theme-text-primary'
                }`}
              >
                {justAdded ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Added to Cart ✓</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart
                      className="h-4 w-4 transition-transform duration-200 group-hover/cart:scale-110"
                      aria-hidden="true"
                    />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleBuyNow}
                className="brand-cta group/buy flex h-13 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-white ring-1 ring-white/20 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
              >
                <Zap
                  className="h-4 w-4 transition-transform duration-200 group-hover/buy:scale-110"
                  aria-hidden="true"
                />
                <span>Buy Now with bKash</span>
              </button>
            </div>

            <div className="theme-text-muted relative z-10 flex flex-col items-center justify-between gap-2 pt-1 text-xs font-semibold sm:flex-row">
              <div className="flex items-center gap-2">
                <span>bKash, Nagad, Rocket &amp; Cards Accepted</span>
              </div>
              <span>Instant Automated WhatsApp Checkout</span>
            </div>
          </GlassCard>

          {/* Card 4: Direct Support Contact Card */}
          <GlassCard
            tier="md"
            floatClassName="glass-float"
            className="flex flex-col gap-4 overflow-hidden rounded-3xl p-6"
          >
            <div className="relative z-10">
              <h2 className="theme-text-primary text-base font-extrabold tracking-tight">
                Need Help? Contact Us Directly
              </h2>
              <p className="theme-text-secondary mt-0.5 text-xs font-medium">
                Questions about {product.short_name} setup, device limits, or
                bKash payment? Our Dhaka support desk is online 24/7.
              </p>
            </div>

            <div className="relative z-10 grid grid-cols-1 gap-3 md:grid-cols-3">
              <a
                href={safeExternalHref(
                  settings.whatsapp_url,
                  DEFAULT_SITE_SETTINGS.whatsapp_url
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-inset group flex items-center gap-2.5 rounded-2xl p-3 transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 transition-transform group-hover:scale-110">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="theme-text-primary text-xs font-extrabold">
                    WhatsApp
                  </p>
                  <p className="theme-text-muted truncate text-[11px]">
                    {settings.bkash_number}
                  </p>
                </div>
              </a>

              <a
                href={safeExternalHref(
                  settings.facebook_url,
                  DEFAULT_SITE_SETTINGS.facebook_url
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-inset group flex items-center gap-2.5 rounded-2xl p-3 transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500 transition-transform group-hover:scale-110">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="theme-text-primary text-xs font-extrabold">
                    Messenger
                  </p>
                  <p className="theme-text-muted truncate text-[11px]">
                    Facebook Page
                  </p>
                </div>
              </a>

              <a
                href={safeExternalHref(
                  settings.telegram_url,
                  DEFAULT_SITE_SETTINGS.telegram_url
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-inset group flex items-center gap-2.5 rounded-2xl p-3 transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500 transition-transform group-hover:scale-110">
                  <Send className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="theme-text-primary text-xs font-extrabold">
                    Telegram
                  </p>
                  <p className="theme-text-muted truncate text-[11px]">
                    Instant Support
                  </p>
                </div>
              </a>
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Frosted-Glass Sticky Mobile Action Bar */}
      <div
        data-testid="sticky-mobile-action-bar"
        className="fixed inset-x-0 bottom-0 z-30 p-3 md:hidden"
      >
        <div className="glass-lg glass-grain mx-auto flex max-w-lg items-center justify-between gap-3 rounded-2xl px-4 py-2.5 shadow-2xl">
          <div className="min-w-0">
            <span className="theme-text-muted block truncate text-[10px] font-bold uppercase tracking-wider">
              {product.short_name} · {activeVariant.label}
            </span>
            <div className="flex items-baseline gap-1.5">
              <AnimatedPriceBDT
                amount={activeVariant.price_bdt}
                className="theme-text-accent text-xl font-extrabold tabular-nums"
              />
              {activeSavings.percentSaved > 0 && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-500">
                  Save {activeSavings.percentSaved}%
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleAnimatedAdd}
              aria-label={`Add ${product.name} to cart`}
              className={`inline-flex h-10 items-center justify-center gap-1 rounded-full px-3.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97] ${
                justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'glass-sm theme-text-primary'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+ Cart</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleBuyNow}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-bold text-white shadow-md shadow-indigo-500/30 transition-transform duration-150 active:scale-[0.97]"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Buy Now</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
