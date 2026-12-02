'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpDown,
  CheckCircle2,
  Headphones,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Zap,
} from 'lucide-react';
import { AnimatedPriceBDT } from '@/components/ui/AnimatedPriceBDT';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCart } from '@/context/CartContext';
import { PRODUCTS } from '@/data/products';
import type { Product, ProductCategory } from '@/types/store';

type CategoryFilter = 'All' | ProductCategory;
type SortMode = 'popular' | 'price-low' | 'price-high';

const CATEGORY_FILTERS: CategoryFilter[] = [
  'All',
  'Streaming',
  'AI & Productivity',
  'Music & Audio',
];

const FLOAT_DELAYS = [
  '',
  'glass-float-delay-1',
  'glass-float-delay-2',
  'glass-float-delay-3',
];

interface ProductsCatalogClientProps {
  products?: Product[];
}

export function ProductsCatalogClient({
  products = PRODUCTS,
}: ProductsCatalogClientProps) {
  const { addItem, searchQuery, setSearchQuery } = useCart();
  const shouldReduceMotion = Boolean(useReducedMotion());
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

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8">
      {/* Header Hero Card */}
      <section className="mb-6">
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="overflow-hidden rounded-3xl p-6 sm:p-10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none -top-16 left-1/4 absolute h-64 w-64 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(99, 102, 241, 0.2) 0%, transparent 70%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none top-4 right-1/4 absolute h-72 w-72 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(16, 185, 129, 0.16) 0%, transparent 70%)',
            }}
          />

          <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-3">
              <div className="glass-sm inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold">
                <span className="theme-text-primary">
                  Instant Delivery · bKash &amp; Nagad Accepted · Replacement
                  Warranty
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

            {/* Trust Indicator Metric Glass Tiles */}
            <div className="grid w-full grid-cols-3 gap-2.5 sm:w-auto sm:gap-3">
              <div className="glass-inset flex min-w-[100px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:px-4">
                <span className="theme-text-accent text-lg font-extrabold tabular-nums sm:text-xl">
                  50k+
                </span>
                <span className="theme-text-muted text-[11px] font-semibold">
                  Active Users
                </span>
              </div>

              <div className="glass-inset flex min-w-[100px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:px-4">
                <div className="flex items-center gap-1">
                  <span className="theme-text-primary text-lg font-extrabold tabular-nums sm:text-xl">
                    4.9
                  </span>
                  <Star
                    className="h-4 w-4 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                </div>
                <span className="theme-text-muted text-[11px] font-semibold">
                  5.2k Reviews
                </span>
              </div>

              <div className="glass-inset flex min-w-[100px] flex-col items-center justify-center rounded-2xl px-3 py-3 text-center sm:px-4">
                <span className="theme-text-emerald text-lg font-extrabold tabular-nums sm:text-xl">
                  2 min
                </span>
                <span className="theme-text-muted text-[11px] font-semibold">
                  Avg. Delivery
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
                <motion.button
                  key={cat}
                  type="button"
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                  onClick={() => setSelectedCategory(cat)}
                  aria-pressed={active}
                  className={`relative shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'text-white'
                      : 'glass-inset theme-text-secondary hover:opacity-90'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="catalog-category-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm shadow-indigo-500/30"
                    />
                  )}
                  <span className="relative z-10 tabular-nums">
                    {cat} ({count})
                  </span>
                </motion.button>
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

      {/* 3-Column Bento Product Grid */}
      <section id="catalog-grid" className="mb-10">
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
              className="mt-4 inline-flex items-center rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
            >
              Reset Filters
            </button>
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product, idx) => (
              <GlassCard
                key={product.id}
                as="article"
                tier="md"
                floatClassName={`glass-float ${FLOAT_DELAYS[idx % FLOAT_DELAYS.length]}`}
                className="group flex flex-col justify-between overflow-hidden rounded-3xl p-6 hover:-translate-y-1.5"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none -right-8 -top-8 absolute h-32 w-32 rounded-full opacity-25 transition-transform duration-500 group-hover:scale-125"
                  style={{
                    background: `radial-gradient(circle, ${product.brand_color} 0%, transparent 70%)`,
                  }}
                />

                <Link
                  href={`/products/${product.slug}`}
                  draggable={false}
                  className="relative z-10 block rounded-2xl focus-visible:outline-offset-4"
                >
                  {/* Top Row: Glowing Brand Tile + Category & Discount Kicker */}
                  <div className="mb-4 flex items-start justify-between gap-2">
                    <div
                      className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${product.brand_gradient} text-white transition-transform duration-300 group-hover:scale-105`}
                      style={{
                        boxShadow: `0 12px 26px -6px ${product.glow_color}`,
                      }}
                    >
                      <BrandIcon iconKey={product.icon_key} className="h-8 w-8" />
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <span className="theme-text-muted whitespace-nowrap text-xs font-bold">
                        {product.category}
                      </span>
                      {(() => {
                        const maxSave = Math.max(
                          0,
                          ...product.variants.map((v) =>
                            v.original_price_bdt &&
                            v.original_price_bdt > v.price_bdt
                              ? Math.round(
                                  ((v.original_price_bdt - v.price_bdt) /
                                    v.original_price_bdt) *
                                    100
                                )
                              : 0
                          )
                        );
                        return maxSave > 0 ? (
                          <span className="whitespace-nowrap rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-500 ring-1 ring-emerald-500/30">
                            Save up to {maxSave}%
                          </span>
                        ) : product.badge ? (
                          <span className="glass-sm theme-text-primary whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                            {product.badge}
                          </span>
                        ) : null;
                      })()}
                    </div>
                  </div>

                  {/* Delivery Indicator + Title + Tagline */}
                  <div className="mb-4 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="theme-text-emerald text-[11px] font-bold">
                        {product.variants[0]?.delivery_type ?? 'Instant Delivery'}
                      </span>
                    </div>
                    <h2 className="theme-text-primary text-lg font-extrabold tracking-tight group-hover:underline">
                      {product.name}
                    </h2>
                    <p className="theme-text-secondary text-xs font-medium leading-relaxed">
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
                      className="glass-sm theme-text-primary inline-flex items-center justify-center rounded-full px-3.5 py-2 text-xs font-bold transition hover:scale-105"
                    >
                      Details
                    </Link>
                    <motion.button
                      type="button"
                      whileTap={
                        shouldReduceMotion ? undefined : { scale: 0.97 }
                      }
                      onClick={() => addItem(product)}
                      className="group/add inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-violet-500"
                    >
                      <Plus
                        className="h-3.5 w-3.5 transition-transform duration-200 group-hover/add:rotate-90"
                        aria-hidden="true"
                      />
                      <span>Add</span>
                    </motion.button>
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </section>

      {/* Bottom 3-Column Trust Strip Card */}
      <section aria-label="Service guarantees">
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="grid grid-cols-1 gap-6 rounded-3xl p-6 sm:p-8 md:grid-cols-3"
        >
          <div className="relative z-10 flex items-start gap-3.5">
            <div className="theme-chip flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="theme-text-primary text-sm font-extrabold">
                Instant Auto-Delivery
              </h3>
              <p className="theme-text-secondary mt-1 text-xs font-medium leading-relaxed">
                Credentials arrive on your WhatsApp and Email in minutes after
                payment verification.
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="theme-text-primary text-sm font-extrabold">
                bKash &amp; Nagad Verified
              </h3>
              <p className="theme-text-secondary mt-1 text-xs font-medium leading-relaxed">
                Local BDT payments with zero hidden USD conversion fees and
                instant order receipt.
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-500">
              <Headphones className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="theme-text-primary text-sm font-extrabold">
                24/7 Replacement Desk
              </h3>
              <p className="theme-text-secondary mt-1 text-xs font-medium leading-relaxed">
                Account glitch or PIN reset needed? Our Dhaka support team
                resolves issues under 15 minutes.
              </p>
            </div>
          </div>
        </GlassCard>
      </section>
    </div>
  );
}
