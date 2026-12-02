'use client';

import React, { memo, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCart } from '@/context/CartContext';
import { PRODUCTS, formatBDT } from '@/data/products';
import type { Product } from '@/types/store';

const PopularProductCard = memo(function PopularProductCard({
  product,
  onAdd,
  shouldReduceMotion,
}: {
  product: Product;
  onAdd: (product: Product) => void;
  shouldReduceMotion: boolean;
}) {
  return (
    <GlassCard
      as="article"
      tier="md"
      className="group flex w-[275px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl p-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 sm:w-[295px]"
    >
      <Link
        href={`/products/${product.slug}`}
        draggable={false}
        className="relative z-10 block rounded-2xl focus-visible:outline-offset-4"
      >
        <div className="mb-4 flex items-start justify-between gap-2">
          <div
            className={`flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br ${product.brand_gradient} text-white transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105`}
            style={{
              boxShadow: `0 12px 24px -6px ${product.glow_color}`,
            }}
          >
            <BrandIcon iconKey={product.icon_key} className="h-7 w-7" />
          </div>

          <span className="theme-text-muted text-xs font-bold">
            {product.category}
          </span>
        </div>

        <h3 className="theme-text-primary text-lg font-extrabold group-hover:underline">
          {product.name}
        </h3>
        <p className="theme-text-secondary mt-1 line-clamp-2 text-xs font-medium leading-relaxed">
          {product.tagline}
        </p>
      </Link>

      <div className="theme-divider relative z-10 mt-5 border-t pt-4">
        <div className="mb-3.5 flex items-baseline justify-between">
          <div>
            <span className="theme-text-muted text-[11px] font-semibold uppercase tracking-wide">
              Starting at
            </span>
            <p className="theme-text-primary text-xl font-extrabold tabular-nums">
              {formatBDT(product.starting_price_bdt)}
              <span className="theme-text-muted text-xs font-semibold">
                {product.billing_cycle_label}
              </span>
            </p>
          </div>
          {product.badge && (
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-500 ring-1 ring-emerald-500/30">
              {product.badge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/products/${product.slug}`}
            draggable={false}
            className="glass-sm theme-text-primary inline-flex flex-1 items-center justify-center rounded-full py-2.5 text-xs font-bold transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.02]"
          >
            Details
          </Link>
          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
            onClick={() => onAdd(product)}
            className="group/btn inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:from-indigo-500 hover:to-violet-500"
          >
            <Plus
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:rotate-90"
              aria-hidden="true"
            />
            <span>Add</span>
          </motion.button>
        </div>
      </div>
    </GlassCard>
  );
});

interface PopularStripProps {
  products?: Product[];
}

export function PopularStrip({ products = PRODUCTS }: PopularStripProps) {
  const { addItem, searchQuery, setSearchQuery } = useCart();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.short_name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const scrollByAmount = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStateRef.current = {
      active: true,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el || !dragStateRef.current.active) return;
    const x = e.pageX - el.offsetLeft;
    const walk = (x - dragStateRef.current.startX) * 1.25;
    if (Math.abs(walk) > 8) {
      dragStateRef.current.moved = true;
    }
    if (dragStateRef.current.moved) {
      el.scrollLeft = dragStateRef.current.scrollLeft - walk;
    }
  };

  const stopDragging = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
    window.setTimeout(() => {
      dragStateRef.current.moved = false;
    }, 0);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      dragStateRef.current.moved = false;
    }
  };

  return (
    <section
      id="popular-plans"
      className="mx-auto max-w-7xl scroll-mt-28 px-4 pb-20 pt-16 sm:px-6 lg:pt-20"
    >
      <div className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="glass-sm theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Popular Subscriptions
          </span>
          <h2 className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Drag &amp; Pick Your Next Plan
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="glass-sm rounded-full px-3.5 py-2 text-xs font-bold text-rose-500 transition hover:scale-105"
            >
              Clear filter &ldquo;{searchQuery.trim()}&rdquo;
            </button>
          )}
          <button
            type="button"
            onClick={() => scrollByAmount(-320)}
            aria-label="Scroll products left"
            className="glass-sm theme-text-primary flex h-10 w-10 items-center justify-center rounded-full transition hover:scale-105"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(320)}
            aria-label="Scroll products right"
            className="glass-sm theme-text-primary flex h-10 w-10 items-center justify-center rounded-full transition hover:scale-105"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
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
            className="mt-4 inline-flex items-center rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
          >
            Show All Plans
          </button>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={stopDragging}
          onMouseLeave={stopDragging}
          onClickCapture={handleClickCapture}
          style={{ touchAction: 'pan-y' }}
          className={`custom-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto pb-5 pt-2 select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {filteredProducts.map((product) => (
            <PopularProductCard
              key={product.id}
              product={product}
              onAdd={addItem}
              shouldReduceMotion={shouldReduceMotion}
            />
          ))}
        </div>
      )}
    </section>
  );
}
