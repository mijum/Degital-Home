'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Flame,
  Home,
  Info,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingCart,
  Star,
  Zap,
} from 'lucide-react';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { useCart } from '@/context/CartContext';
import {
  DEFAULT_SITE_SETTINGS,
  formatBDT,
  getDefaultVariant,
} from '@/data/products';
import type { DeliveryType, Product, SiteSettings } from '@/types/store';

interface ProductDetailClientProps {
  product: Product;
  siteSettings?: SiteSettings;
}

export function ProductDetailClient({
  product,
  siteSettings,
}: ProductDetailClientProps) {
  const settings = siteSettings ?? DEFAULT_SITE_SETTINGS;
  const { addItem, setIsCartOpen } = useCart();
  const shouldReduceMotion = useReducedMotion();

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
    addItem(product, activeVariant);
    setIsCartOpen(true);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-5 sm:px-6 lg:pt-7">
      {/* Interactive Breadcrumb & Back Navigation */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <nav
          aria-label="Breadcrumb"
          className="glass-pill flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold"
        >
          <Link
            href="/"
            className="theme-text-secondary inline-flex items-center gap-1 transition hover:text-indigo-500"
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <span className="theme-text-muted">/</span>
          <Link
            href="/products"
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
          className="glass-pill theme-text-secondary hidden items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition hover:scale-105 sm:inline-flex"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Subscriptions</span>
        </Link>
      </div>

      {/* Main 2-Column 12-Col Bento Layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (5 Cols): Showcase Card + More About Product */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* Card 1: Product Showcase Card */}
          <div className="glass-card glass-float relative flex flex-col items-center overflow-hidden rounded-3xl p-6 text-center sm:p-8">
            <div className="mb-6 flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                Verified In Stock
              </span>

              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1 text-xs font-bold text-white shadow-sm">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                {product.badge ?? 'Most Popular'}
              </span>
            </div>

            {/* Glowing Brand Showcase Tile */}
            <div className="relative my-3 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none -inset-10 absolute rounded-full opacity-75"
                style={{
                  background: `radial-gradient(circle, ${product.brand_color}55 0%, ${product.brand_color}1a 45%, transparent 72%)`,
                }}
              />
              <div
                className={`relative flex h-36 w-36 flex-col items-center justify-center rounded-3xl bg-gradient-to-br ${product.brand_gradient} p-5 text-white ring-1 ring-white/25 transition-transform duration-300 hover:scale-105 sm:h-44 sm:w-44`}
                style={{
                  boxShadow: `0 20px 44px -10px ${product.glow_color}`,
                }}
              >
                <BrandIcon
                  iconKey={product.icon_key}
                  className="h-16 w-16 sm:h-20 sm:w-20"
                />
                <span className="mt-2 text-[11px] font-bold uppercase tracking-widest text-white/85">
                  {product.short_name}
                </span>
              </div>
            </div>

            {/* Feature Spec Pill Tags */}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {product.features.slice(0, 3).map((feat) => (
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
            <div className="glass-inset mt-6 grid w-full grid-cols-3 items-center divide-x divide-slate-400/20 rounded-2xl p-3 text-center">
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
          </div>

          {/* Card 2: More About Product */}
          <div className="glass-card glass-float glass-float-delay-1 flex flex-col gap-5 rounded-3xl p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <div className="theme-chip flex h-9 w-9 items-center justify-center rounded-full">
                <Info className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="theme-text-primary text-lg font-extrabold tracking-tight">
                More About {product.short_name}
              </h2>
            </div>

            <div>
              <h3 className="theme-text-primary flex items-center gap-1.5 text-sm font-bold">
                <CheckCircle2
                  className="h-4 w-4 text-emerald-500"
                  aria-hidden="true"
                />
                What&apos;s Included
              </h3>
              <ul className="mt-2.5 space-y-2">
                {product.features.map((feat) => (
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
              </ul>
            </div>

            <div className="theme-divider border-t pt-4">
              <h3 className="theme-text-primary flex items-center gap-1.5 text-sm font-bold">
                <Zap className="theme-text-accent h-4 w-4" aria-hidden="true" />
                Instant Delivery Process
              </h3>
              <p className="theme-text-secondary mt-1.5 text-xs font-medium leading-relaxed sm:text-sm">
                Credentials or official invite links are dispatched directly to
                your <strong className="theme-text-primary">WhatsApp</strong>{' '}
                and <strong className="theme-text-primary">Email</strong> within{' '}
                <strong className="theme-text-accent">2 to 10 minutes</strong>{' '}
                after bKash/Nagad confirmation.
              </p>
            </div>

            <div className="glass-inset rounded-2xl p-4">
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
          </div>
        </div>

        {/* RIGHT COLUMN (7 Cols): Configurator & Action Cards */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* Card 1: Title, Rating & Profile Type Selection */}
          <div className="glass-card glass-float glass-float-delay-1 flex flex-col gap-5 rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <span className="theme-text-accent text-xs font-bold uppercase tracking-widest">
                  {product.category} · Original Subscription
                </span>
                <h1 className="theme-text-primary mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {product.name}
                </h1>
              </div>

              <div className="glass-inset inline-flex items-center gap-1.5 self-start rounded-full px-3.5 py-1.5 text-xs font-bold sm:self-center">
                <Star
                  className="h-4 w-4 fill-amber-400 text-amber-400"
                  aria-hidden="true"
                />
                <span className="theme-text-primary">4.9</span>
                <span className="theme-text-muted">(1.8k reviews)</span>
              </div>
            </div>

            <p className="theme-text-secondary text-sm font-medium leading-relaxed sm:text-base">
              {product.description}
            </p>

            {/* Profile / Delivery Type Selector */}
            <div>
              <p className="theme-text-primary mb-2.5 text-xs font-bold uppercase tracking-wider">
                {deliveryTypes.length > 1
                  ? 'Choose Profile / Access Type'
                  : 'Delivery Access Type'}
              </p>
              <div
                className={`glass-inset grid gap-2.5 rounded-2xl p-2 ${
                  deliveryTypes.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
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
                      className={`flex flex-col rounded-xl p-4 text-left transition ${
                        isActive
                          ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/30'
                          : 'glass-pill theme-text-primary hover:scale-[1.01]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-extrabold">{type}</span>
                        {isActive ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <span className="theme-text-accent text-xs font-bold">
                            From {formatBDT(lowestForType)}
                          </span>
                        )}
                      </div>
                      <span
                        className={`mt-1 text-xs font-medium ${
                          isActive ? 'text-white/80' : 'theme-text-muted'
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
            </div>
          </div>

          {/* Card 2: Select Duration Grid */}
          <div className="glass-card glass-float glass-float-delay-2 flex flex-col gap-4 rounded-3xl p-6 sm:p-8">
            <div>
              <h2 className="theme-text-primary text-lg font-extrabold tracking-tight">
                Select Plan Duration
              </h2>
              <p className="theme-text-secondary mt-0.5 text-xs font-medium sm:text-sm">
                Choose your subscription length to unlock multi-month savings.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {variantsForType.map((variant) => {
                const isSelected = variant.id === activeVariant.id;
                const perMonth = Math.round(
                  variant.price_bdt / Math.max(1, variant.duration_months)
                );
                const savePct =
                  variant.original_price_bdt &&
                  variant.original_price_bdt > variant.price_bdt
                    ? Math.round(
                        ((variant.original_price_bdt - variant.price_bdt) /
                          variant.original_price_bdt) *
                          100
                      )
                    : 0;
                const pillText =
                  savePct > 0 ? `Save ${savePct}%` : (variant.badge ?? null);

                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    aria-pressed={isSelected}
                    className={`relative flex flex-col justify-between rounded-2xl p-4 text-left transition ${
                      isSelected
                        ? 'theme-chip ring-2 ring-indigo-500 shadow-lg shadow-indigo-500/15'
                        : 'glass-inset theme-text-primary hover:scale-[1.01]'
                    }`}
                  >
                    {pillText && (
                      <span className="absolute -top-2.5 right-3 rounded-full bg-gradient-to-r from-emerald-500 to-indigo-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                        {pillText}
                      </span>
                    )}

                    <div className="flex items-center justify-between gap-2">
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

                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="theme-text-primary text-xl font-extrabold">
                        {formatBDT(variant.price_bdt)}
                      </span>
                      {variant.original_price_bdt && (
                        <span className="theme-text-muted text-xs line-through">
                          {formatBDT(variant.original_price_bdt)}
                        </span>
                      )}
                    </div>

                    <span className="theme-text-muted mt-1 text-xs font-semibold">
                      {formatBDT(perMonth)} / month effective
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3: Action Bar & Checkout Card */}
          <div className="glass-card glass-float glass-float-delay-3 flex flex-col gap-4 rounded-3xl p-6 sm:p-8">
            <div className="glass-inset flex flex-col justify-between gap-2 rounded-2xl p-4 sm:flex-row sm:items-center">
              <div>
                <span className="theme-text-muted text-[11px] font-bold uppercase tracking-wider">
                  Total Payable
                </span>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2.5">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={activeVariant.id}
                      initial={
                        shouldReduceMotion ? false : { opacity: 0, y: 8 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        shouldReduceMotion ? undefined : { opacity: 0, y: -8 }
                      }
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="theme-text-accent inline-block text-3xl font-extrabold tracking-tight sm:text-4xl"
                    >
                      {formatBDT(activeVariant.price_bdt)}
                    </motion.span>
                  </AnimatePresence>
                  {activeVariant.original_price_bdt && (
                    <span className="theme-text-muted text-sm line-through">
                      {formatBDT(activeVariant.original_price_bdt)}
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30">
                    {formatBDT(monthlyRate)}/mo
                  </span>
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => addItem(product, activeVariant)}
                className="glass-pill theme-text-primary flex h-13 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold transition hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                <span>Add to Cart</span>
              </button>

              <button
                type="button"
                onClick={handleBuyNow}
                className="flex h-13 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 px-6 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98]"
              >
                <Zap className="h-4 w-4" aria-hidden="true" />
                <span>Buy Now with bKash</span>
              </button>
            </div>

            <div className="theme-text-muted flex flex-col items-center justify-between gap-2 pt-1 text-xs font-semibold sm:flex-row">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>bKash, Nagad, Rocket &amp; Cards Accepted</span>
              </div>
              <span>Instant Automated WhatsApp Checkout</span>
            </div>
          </div>

          {/* Card 4: Direct Support Contact Card */}
          <div className="glass-card glass-float flex flex-col gap-4 rounded-3xl p-6">
            <div>
              <h2 className="theme-text-primary text-base font-extrabold tracking-tight">
                Need Help? Contact Us Directly
              </h2>
              <p className="theme-text-secondary mt-0.5 text-xs font-medium">
                Questions about {product.short_name} setup, device limits, or
                bKash payment? Our Dhaka support desk is online 24/7.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <a
                href={settings.whatsapp_url}
                target="_blank"
                rel="noreferrer"
                className="glass-inset group flex items-center gap-2.5 rounded-2xl p-3 transition hover:-translate-y-0.5"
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
                href={settings.facebook_url}
                target="_blank"
                rel="noreferrer"
                className="glass-inset group flex items-center gap-2.5 rounded-2xl p-3 transition hover:-translate-y-0.5"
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
                href={settings.telegram_url}
                target="_blank"
                rel="noreferrer"
                className="glass-inset group flex items-center gap-2.5 rounded-2xl p-3 transition hover:-translate-y-0.5"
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
          </div>
        </div>
      </div>
    </div>
  );
}
