'use client';

import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { AnimatedPriceBDT } from '@/components/ui/AnimatedPriceBDT';
import { getBrandLogoSrc } from '@/components/ui/BrandIcon';
import { PRODUCTS, formatBDT } from '@/data/products';
import { computeRelativeMouseCoords } from '@/lib/liquid-glass';
import type { Product } from '@/types/store';

const AUTO_ADVANCE_MS = 4800;
const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function wrapIndex(idx: number, length: number): number {
  return ((idx % length) + length) % length;
}

function getShortestOffset(
  index: number,
  activeIndex: number,
  total: number
): number {
  let diff = index - activeIndex;
  const half = total / 2;
  if (diff > half) diff -= total;
  if (diff < -half) diff += total;
  return diff;
}

interface CarouselTileProps {
  product: Product;
  index: number;
  offset: number;
  shouldReduceMotion: boolean;
  onActivate: (index: number, isCenter: boolean, slug: string) => void;
}

const CarouselTile = memo(function CarouselTile({
  product,
  index,
  offset,
  shouldReduceMotion,
  onActivate,
}: CarouselTileProps) {
  const isCenter = offset === 0;
  const isFlank = Math.abs(offset) === 1;
  const isVisibleStage = Math.abs(offset) <= 2;

  const translateXPercent = offset * 108;
  const translateYPx = isCenter ? -6 : isFlank ? 2 : 6;
  const scale = isCenter ? 1.08 : isFlank ? 0.9 : 0.76;
  const opacity = isCenter ? 1 : isFlank ? 0.78 : 0;

  return (
    <button
      type="button"
      data-carousel-slot={
        isCenter ? 'center' : offset === -1 ? 'left' : offset === 1 ? 'right' : 'hidden'
      }
      tabIndex={Math.abs(offset) <= 1 ? 0 : -1}
      aria-hidden={Math.abs(offset) > 1}
      onClick={() => onActivate(index, isCenter, product.slug)}
      aria-label={
        isCenter
          ? `Open ${product.name} details (${formatBDT(product.starting_price_bdt)}${product.billing_cycle_label})`
          : `Select ${product.name} (${formatBDT(product.starting_price_bdt)}${product.billing_cycle_label})`
      }
      aria-current={isCenter ? 'true' : undefined}
      style={{
        left: '50%',
        top: '50%',
        width: '29%',
        zIndex: isCenter ? 20 : isFlank ? 10 : 0,
        opacity,
        pointerEvents: Math.abs(offset) <= 1 ? 'auto' : 'none',
        visibility: isVisibleStage ? 'visible' : 'hidden',
        transform: `translate3d(calc(-50% + ${translateXPercent}%), calc(-50% + ${translateYPx}px), 0) scale(${scale})`,
        transition:
          shouldReduceMotion || !isVisibleStage
            ? 'none'
            : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        willChange: 'transform, opacity',
      }}
      className={`absolute flex cursor-pointer flex-col items-center justify-center rounded-2xl p-2 sm:p-2.5 ${
        isCenter
          ? 'glass-pill shadow-lg shadow-indigo-500/20 ring-2 ring-indigo-500'
          : 'glass-inset hover:opacity-95'
      }`}
    >
      <span
        className={`pointer-events-none flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${product.brand_gradient} text-white shadow-sm sm:h-11 sm:w-11`}
      >
        <Image
          src={getBrandLogoSrc(product.icon_key)}
          alt={`${product.short_name} logo`}
          width={20}
          height={20}
          className="h-5 w-5 object-contain"
        />
      </span>
      <span className="theme-text-primary pointer-events-none mt-1.5 w-full truncate text-[11px] font-bold">
        {product.short_name}
      </span>
    </button>
  );
});

interface HeroCarouselBoxProps {
  products?: Product[];
}

export function HeroCarouselBox({ products = PRODUCTS }: HeroCarouselBoxProps) {
  const items = products.length > 0 ? products : PRODUCTS;
  const router = useRouter();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isInView, setIsInView] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLSpanElement>(null);
  const rectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const lastStepXRef = useRef<number | null>(null);
  const didDragRef = useRef(false);

  const isPaused = shouldReduceMotion || isHovered || !isInView;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const safeActiveIndex = wrapIndex(activeIndex, items.length);

  const advance = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => wrapIndex(prev + delta, items.length));
    },
    [items.length]
  );

  useEffect(() => {
    if (isPaused || items.length <= 1) return;
    const timeoutId = window.setTimeout(() => {
      advance(1);
    }, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [isPaused, safeActiveIndex, items.length, advance]);

  const activeProduct = items[safeActiveIndex];

  const handleTileActivate = useCallback(
    (index: number, isCenter: boolean, slug: string) => {
      if (didDragRef.current) return;
      if (isCenter) {
        router.push(`/products/${slug}`);
        return;
      }
      setActiveIndex(index);
    },
    [router]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartXRef.current = e.clientX;
    lastStepXRef.current = e.clientX;
    didDragRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null || lastStepXRef.current === null) return;
    const totalDiff = e.clientX - dragStartXRef.current;
    if (Math.abs(totalDiff) > 14) {
      didDragRef.current = true;
    }
    const stepDiff = e.clientX - lastStepXRef.current;
    if (Math.abs(stepDiff) > 48) {
      advance(stepDiff < 0 ? 1 : -1);
      lastStepXRef.current = e.clientX;
    }
  };

  const handlePointerEnd = () => {
    dragStartXRef.current = null;
    lastStepXRef.current = null;
    window.setTimeout(() => {
      didDragRef.current = false;
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      advance(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      advance(1);
    }
  };

  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
    const el = containerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    rectRef.current = {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
    };
  }, []);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const sheen = sheenRef.current;
      if (!sheen) return;
      let rect = rectRef.current;
      if (!rect) {
        const el = containerRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        rect = { left: r.left, top: r.top, width: r.width, height: r.height };
        rectRef.current = rect;
      }
      const coords = computeRelativeMouseCoords(
        event.clientX,
        event.clientY,
        rect
      );
      sheen.style.setProperty('--mouse-x', `${coords.x}px`);
      sheen.style.setProperty('--mouse-y', `${coords.y}px`);
    },
    []
  );

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="glass-md glass-card glass-specular-track glass-grain glass-float glass-float-delay-1 relative flex h-full flex-col justify-between gap-5 overflow-hidden rounded-3xl p-5 sm:p-6"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => {
        setIsHovered(false);
        rectRef.current = null;
        handlePointerEnd();
      }}
      onFocusCapture={() => setIsHovered(true)}
      onBlurCapture={() => setIsHovered(false)}
    >
      <span
        ref={sheenRef}
        aria-hidden="true"
        className="glass-specular-layer pointer-events-none"
      />

      {/* Subtle decorative ambient glow inside right container */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full opacity-45 transition-all duration-500"
        style={{
          background: `radial-gradient(circle, ${activeProduct.brand_color}55 0%, transparent 70%)`,
        }}
      />

      {/* Top micro status bar */}
      <div className="relative z-10 flex items-center justify-between">
        <span className="glass-sm theme-text-secondary float-gentle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
          <Sparkles className="theme-text-accent h-3 w-3" aria-hidden="true" />
          Live Plans Spotlight
        </span>
      </div>

      {/* Upper Zone: Centered Preview Card (74% width) */}
      <Link
        href={`/products/${activeProduct.slug}`}
        prefetch={true}
        draggable={false}
        className="glass-sm group relative z-10 mx-auto flex w-[74%] flex-col items-center overflow-hidden rounded-2xl p-5 text-center transition-transform duration-150 ease-out hover:shadow-xl active:scale-[0.98]"
      >
        {/* Dynamic brand-colored ambient aura behind the centered preview icon */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1 h-32 w-32 rounded-full opacity-75 transition-all duration-500 ease-out group-hover:scale-115 group-hover:opacity-95"
          style={{
            background: `radial-gradient(circle, ${activeProduct.brand_color}55 0%, ${activeProduct.brand_color}1a 48%, transparent 72%)`,
          }}
        />

        <motion.div
          key={activeProduct.id}
          initial={
            shouldReduceMotion
              ? false
              : { opacity: 0.85, y: 6, scale: 0.97 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
          className="relative z-10 flex w-full flex-col items-center"
        >
          <div
            className={`float-slow mb-3.5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${activeProduct.brand_gradient} text-white ring-1 ring-white/25 transition-transform duration-200 ease-out group-hover:scale-105`}
            style={{
              boxShadow: `0 16px 32px -8px ${activeProduct.glow_color}`,
            }}
          >
            <Image
              src={getBrandLogoSrc(activeProduct.icon_key)}
              alt={`${activeProduct.name} logo`}
              width={32}
              height={32}
              priority
              className="h-8 w-8 object-contain"
            />
          </div>

          <span className="theme-chip mb-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold">
            {activeProduct.category}
          </span>

          <h2 className="theme-text-primary text-base font-extrabold tracking-tight sm:text-lg">
            {activeProduct.name}
          </h2>

          <p className="theme-text-secondary mt-1 flex items-center justify-center gap-1.5 text-sm font-bold">
            <span>{activeProduct.short_name}</span>
            <span className="theme-text-muted">·</span>
            <AnimatedPriceBDT
              amount={activeProduct.starting_price_bdt}
              suffix={activeProduct.billing_cycle_label}
              className="theme-text-accent"
              suffixClassName="theme-text-accent text-xs font-bold"
            />
          </p>
        </motion.div>

        <span className="relative z-10 mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 group-hover:gap-2">
          Click to Buy
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </Link>

      {/* Lower Zone: GPU-Animated 3-Slot Inset Carousel Tray */}
      <div className="relative z-10">
        <div
          role="region"
          aria-label="Subscription showcase carousel"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{ touchAction: 'pan-y' }}
          className="glass-inset relative flex select-none items-center justify-between gap-2 rounded-2xl px-2 py-2.5 sm:px-3"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              advance(-1);
            }}
            aria-label="Previous subscription"
            className="glass-pill theme-text-secondary z-30 flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform duration-150 ease-out hover:scale-105 active:scale-95"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="relative h-[98px] flex-1 overflow-hidden sm:h-[106px]">
            {items.map((product, index) => (
              <CarouselTile
                key={product.id}
                product={product}
                index={index}
                offset={getShortestOffset(
                  index,
                  safeActiveIndex,
                  items.length
                )}
                shouldReduceMotion={shouldReduceMotion}
                onActivate={handleTileActivate}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              advance(1);
            }}
            aria-label="Next subscription"
            className="glass-pill theme-text-secondary z-30 flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform duration-150 ease-out hover:scale-105 active:scale-95"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Dot indicators */}
        <div className="mt-2.5 flex items-center justify-center gap-1.5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Show ${item.name}`}
              className={`h-2 rounded-full transition-all duration-200 ease-out ${
                idx === safeActiveIndex
                  ? 'w-5 bg-indigo-500'
                  : 'w-2 bg-slate-400/50 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
