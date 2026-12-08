'use client';

import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { m, useReducedMotion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatedPriceBDT } from '@/components/ui/AnimatedPriceBDT';
import {
  ProductBannerImage,
  ProductIconImage,
} from '@/components/ui/BrandIcon';
import { useIsFinePointer } from '@/components/ui/useSupportsPopover';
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
        className={`glossy-medallion pointer-events-none flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${product.brand_gradient} text-white sm:h-11 sm:w-11`}
        style={{
          boxShadow: `0 8px 18px -4px ${product.glow_color}`,
        }}
      >
        <ProductIconImage
          iconKey={product.icon_key}
          iconUrl={product.icon_url}
          alt={`${product.short_name} logo`}
          width={20}
          height={20}
          className="h-5 w-5"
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
  const isFinePointer = useIsFinePointer();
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
    if (!isFinePointer) return;
    const el = containerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    rectRef.current = {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
    };
  }, [isFinePointer]);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isFinePointer) return;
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
    [isFinePointer]
  );

  return (
    <div
      ref={containerRef}
      onMouseMove={isFinePointer ? handleMouseMove : undefined}
      className={`glass-md glass-card ${isFinePointer ? 'glass-specular-track' : ''} glass-grain glass-float glass-float-delay-1 relative flex h-full flex-col justify-between gap-5 overflow-hidden rounded-[28px] p-5 sm:p-6`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => {
        setIsHovered(false);
        rectRef.current = null;
        handlePointerEnd();
      }}
      onFocusCapture={() => setIsHovered(true)}
      onBlurCapture={() => setIsHovered(false)}
    >
      {isFinePointer && (
        <span
          ref={sheenRef}
          aria-hidden="true"
          className="glass-specular-layer pointer-events-none"
        />
      )}

      {/* Subtle decorative ambient glow inside right container */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full opacity-45 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle, ${activeProduct.brand_color}55 0%, transparent 70%)`,
        }}
      />

      {/* Top micro status bar */}
      <div className="relative z-10 flex items-center justify-between">
        <span className="glass-sm theme-text-emerald float-gentle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider hover:[animation-play-state:paused]">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.9)]"
          />
          Live Spotlight
        </span>
        {activeProduct.badge && (
          <span className="theme-chip rounded-full px-2.5 py-1 text-[10px] font-bold">
            {activeProduct.badge}
          </span>
        )}
      </div>

      {/* Upper Zone: Floating Glossy Pedestal Spotlight Card (88% width) */}
      <Link
        href={`/products/${activeProduct.slug}`}
        prefetch={true}
        draggable={false}
        className="glass-sm group relative z-10 mx-auto flex w-[88%] flex-col items-center overflow-hidden rounded-[24px] p-5 text-center transition-transform duration-200 ease-out hover:-translate-y-1 active:scale-[0.98]"
      >
        {/* Dynamic brand-colored ambient aura behind the centered preview icon */}
        <div
          aria-hidden="true"
          className="pointer-events-none -top-4 h-44 w-44 absolute rounded-full opacity-90 transition-[transform,opacity] duration-300 ease-out group-hover:scale-115 group-hover:opacity-100"
          style={{
            background: `radial-gradient(circle, ${activeProduct.brand_color}68 0%, ${activeProduct.brand_color}22 48%, transparent 74%)`,
          }}
        />

        <m.div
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
          {/* Real 16:10 Product Showcase Banner + Floating Official Brand Emblem */}
          <div className="relative mb-4 aspect-[16/10] w-full overflow-hidden rounded-2xl ring-1 ring-white/30 shadow-lg">
            <ProductBannerImage
              iconKey={activeProduct.icon_key}
              thumbnailUrl={activeProduct.thumbnail_url}
              alt={`${activeProduct.name} showcase banner`}
              sizes="(max-width: 1024px) 90vw, 440px"
              priority
              className="transition-transform duration-500 ease-out group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-white/10"
            />
            <div
              className={`glossy-medallion pointer-events-none absolute bottom-2.5 left-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${activeProduct.brand_gradient} text-white ring-1 ring-white/45`}
              style={{
                boxShadow: `0 10px 24px -4px ${activeProduct.glow_color}`,
              }}
            >
              <ProductIconImage
                iconKey={activeProduct.icon_key}
                iconUrl={activeProduct.icon_url}
                alt={`${activeProduct.name} logo`}
                width={22}
                height={22}
                priority
                className="h-5 w-5"
              />
            </div>
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full bg-slate-950/70 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-md ring-1 ring-white/20">
              {activeProduct.category}
            </span>
          </div>

          <h2 className="theme-text-primary text-lg font-extrabold tracking-tight sm:text-xl">
            {activeProduct.name}
          </h2>

          <p className="theme-text-secondary mt-1 line-clamp-1 max-w-[260px] text-xs font-medium">
            {activeProduct.tagline}
          </p>

          <div className="mt-2.5 flex items-baseline justify-center gap-1">
            <AnimatedPriceBDT
              amount={activeProduct.starting_price_bdt}
              suffix={activeProduct.billing_cycle_label}
              className="theme-text-primary text-2xl font-extrabold"
              suffixClassName="theme-text-muted text-xs font-bold"
            />
          </div>
        </m.div>

        <span className="brand-cta relative z-10 mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white ring-1 ring-white/25 transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
          <span>Click to Buy</span>
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
            aria-hidden="true"
          />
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
            className="glass-pill theme-text-secondary z-30 flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform duration-150 ease-out hover:-translate-y-0.5 hover:scale-105 active:scale-[0.97]"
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
            className="glass-pill theme-text-secondary z-30 flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform duration-150 ease-out hover:-translate-y-0.5 hover:scale-105 active:scale-[0.97]"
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
