'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Sparkles,
  Tv,
  Laptop,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { ProductStage } from '@/components/showcase/ProductStage';
import {
  clamp,
  pad2,
  prefersReducedMotion,
  priceOf,
  useElementWidth,
} from '@/components/showcase/showcaseUtils';
import { BrandIcon, getProductBannerSrc } from '@/components/ui/BrandIcon';
import { useCartAnimation } from '@/context/CartAnimationContext';
import { PRODUCTS, formatBDT, getDefaultVariant } from '@/data/products';
import type { Product } from '@/types/store';

/*
 * Verbatim Aura Store TryTheLook physics, ring geometry & timing constants
 * (github.com/mijum/aurastore, branch feature/editorial-showcase,
 *  commit a3efdf67289fed6986fb6006a3aafe40885837f4, shared/storefront.ts RUNWAY_LOOKS defaults).
 */
const SLIDE_TAU = 0.12;
const ZOOM_TAU = 0.085;
const CURSOR_TAU = 0.045;
const DEFAULT_ZOOM_SCALE = 1.38;
const DEFAULT_AUTOPLAY_MS = 5000;
const DEFAULT_PIN_DELAY_MS = 560;
const PIN_STAGGER_MS = 100;
const PIN_EXIT_MS = 160;
const DRAG_THRESHOLD = 5;
const THROW_GAIN = 0.16;
const MAX_THROW_LOOKS = 1.5;

const RING = [
  { x: 0, s: 1, blur: 0, o: 1 },
  { x: 0.292, s: 0.89, blur: 2.4, o: 1 },
  { x: 0.452, s: 0.79, blur: 4.6, o: 0.92 },
  { x: 0.35, s: 0.64, blur: 7, o: 0.22 },
  { x: 0.3, s: 0.58, blur: 8, o: 0 },
] as const;

type DeviceRole = 'tv' | 'laptop' | 'tablet' | 'phone';

interface BundleSlotPreset {
  slug: string;
  device: DeviceRole;
  deviceLabel: string;
  xPct: number;
  yPct: number;
}

interface BundleScenePreset {
  id: string;
  title: string;
  subtitle: string;
  eyebrowTag: string;
  slots: [BundleSlotPreset, BundleSlotPreset, BundleSlotPreset];
}

interface ResolvedBundleItem {
  product: Product;
  device: DeviceRole;
  deviceLabel: string;
  xPct: number;
  yPct: number;
}

interface ResolvedBundle {
  id: string;
  title: string;
  subtitle: string;
  eyebrowTag: string;
  items: ResolvedBundleItem[];
}

/**
 * Curated multi-device digital subscription bundle scenes.
 * Every price, title, variant, stock status, and banner asset is resolved dynamically
 * from live CMS `products` with ZERO bundle discounts (exact individual CMS pricing).
 */
const BUNDLE_PRESETS: BundleScenePreset[] = [
  {
    id: 'cinema-night',
    title: 'Cinema Night Setup',
    subtitle: '4K Smart TV, tablet & pocket anime lounge',
    eyebrowTag: 'Entertainment Stack',
    slots: [
      { slug: 'netflix-premium', device: 'tv', deviceLabel: '4K Living Room TV', xPct: 50, yPct: 33 },
      { slug: 'amazon-prime-video', device: 'tablet', deviceLabel: 'Lounge Tablet', xPct: 26, yPct: 73 },
      { slug: 'crunchyroll-mega-fan', device: 'phone', deviceLabel: 'Mobile Stream', xPct: 77, yPct: 71 },
    ],
  },
  {
    id: 'ai-power-stack',
    title: 'AI Power Stack',
    subtitle: 'Flagship reasoning, deep coding & 2TB cloud AI',
    eyebrowTag: 'Pro Productivity',
    slots: [
      { slug: 'chatgpt-plus', device: 'laptop', deviceLabel: 'Workstation Laptop', xPct: 50, yPct: 34 },
      { slug: 'claude-pro', device: 'tablet', deviceLabel: 'Research Tablet', xPct: 26, yPct: 73 },
      { slug: 'google-one-gemini-advanced', device: 'phone', deviceLabel: 'Workspace Mobile', xPct: 77, yPct: 71 },
    ],
  },
  {
    id: 'creator-focus',
    title: 'Creator & Focus Desk',
    subtitle: 'Long-context writing, cloud sync & lossless audio',
    eyebrowTag: 'Studio Desk',
    slots: [
      { slug: 'claude-pro', device: 'laptop', deviceLabel: 'Studio Display', xPct: 50, yPct: 34 },
      { slug: 'google-one-gemini-advanced', device: 'tablet', deviceLabel: 'Cloud Drive Pad', xPct: 26, yPct: 73 },
      { slug: 'spotify-premium', device: 'phone', deviceLabel: 'Hi-Fi Audio Player', xPct: 77, yPct: 71 },
    ],
  },
  {
    id: 'student-essentials',
    title: 'Student Essential Pack',
    subtitle: 'Study tutor, ad-free focus beats & weekend cinema',
    eyebrowTag: 'Campus Kit',
    slots: [
      { slug: 'chatgpt-plus', device: 'laptop', deviceLabel: 'Study Laptop', xPct: 50, yPct: 34 },
      { slug: 'netflix-premium', device: 'tablet', deviceLabel: 'Dorm Tablet', xPct: 26, yPct: 73 },
      { slug: 'spotify-premium', device: 'phone', deviceLabel: 'Commute Audio', xPct: 77, yPct: 71 },
    ],
  },
  {
    id: 'anime-chill',
    title: 'Anime & Chill Lounge',
    subtitle: 'Simulcast anime, Prime Originals & soundtrack playlists',
    eyebrowTag: 'Weekend Lounge',
    slots: [
      { slug: 'crunchyroll-mega-fan', device: 'tv', deviceLabel: 'OLED TV', xPct: 50, yPct: 33 },
      { slug: 'amazon-prime-video', device: 'tablet', deviceLabel: 'Bedside Tablet', xPct: 26, yPct: 73 },
      { slug: 'spotify-premium', device: 'phone', deviceLabel: 'Soundtrack Phone', xPct: 77, yPct: 71 },
    ],
  },
];

const DESKTOP_MQ = '(min-width: 1024px)';
const FINE_POINTER_MQ = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION_MQ = '(prefers-reduced-motion: reduce)';

function subscribeMedia(query: string) {
  return (onChange: () => void): (() => void) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const mq = window.matchMedia(query);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  };
}

function getMediaSnapshot(query: string, fallback: boolean): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return fallback;
  return window.matchMedia(query).matches;
}

const subscribeDesktop = subscribeMedia(DESKTOP_MQ);
const subscribeFinePointer = subscribeMedia(FINE_POINTER_MQ);
const subscribeReducedMotion = subscribeMedia(REDUCED_MOTION_MQ);

function wrapIndex(n: number, count: number): number {
  return count ? ((n % count) + count) % count : 0;
}

function loopDistance(i: number, pos: number, count: number): number {
  let d = wrapIndex(i - pos, count);
  if (d >= count / 2) d -= count;
  return d;
}

function ringAt(dist: number) {
  const ad = Math.abs(dist);
  const sgn = Math.sign(dist);
  const last = RING.length - 1;
  const idx = Math.min(Math.floor(ad), last - 1);
  const t = clamp(ad - idx, 0, 1);
  const a = RING[idx];
  const b = RING[idx + 1];
  return {
    x: sgn * (a.x + (b.x - a.x) * t),
    s: a.s + (b.s - a.s) * t,
    blur: a.blur + (b.blur - a.blur) * t,
    o: a.o + (b.o - a.o) * t,
  };
}

function isLiteMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.getAttribute('data-perf') === 'lite';
}

function DeviceRoleIcon({
  role,
  className = 'h-3 w-3',
}: {
  role: DeviceRole;
  className?: string;
}) {
  if (role === 'tv') return <Tv className={className} aria-hidden="true" />;
  if (role === 'laptop') return <Laptop className={className} aria-hidden="true" />;
  if (role === 'tablet') return <Tablet className={className} aria-hidden="true" />;
  return <Smartphone className={className} aria-hidden="true" />;
}

/**
 * Multi-device physical composition for each subscription bundle.
 * Renders a bezel-less 4K TV / Aluminum Laptop top stage plus a paired Tablet & Smartphone
 * resting on a floating glass desk base (pivot 50% 100%). Uses real Nano Banana 3 banners
 * and BrandIcon medallions — zero raw inline-SVG logo approximations and zero hardcoded prices.
 */
function BundleDeviceScene({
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

export interface BundleRunwayProps {
  id?: string;
  products?: Product[];
  eyebrow?: string;
  eyebrowMuted?: string;
  /** Autoplay interval in ms (Aura Store default: 5000). */
  autoplayMs?: number;
  /** Center scene zoom scale in detail mode (Aura Store default: 1.38). */
  zoomScale?: number;
  /** Delay before numbered pins pop in after zoom starts (Aura Store default: 560 ms). */
  pinDelayMs?: number;
}

/**
 * Milestone 6 — Bundle Runway (Try the Look), ported from Aura Store's `TryTheLook.tsx`.
 * Features exact ring depth table, 0.12s slide & 0.085s zoom physics, 5s segmented autoplay
 * progress bar, 1.38× feet-fixed zoom with staggered breathing hotspot pins, mouse-only
 * 84px → 18px ring cursor (45ms lag), single on-demand rAF loop with zero per-frame React state,
 * FLIP handoff into `ProductStage`, and strict zero-discount individual CMS cart additions.
 */
export function BundleRunway({
  id = 'bundle-runway',
  products = PRODUCTS,
  eyebrow = 'Bundle Runway',
  eyebrowMuted = 'Try the Setup',
  autoplayMs = DEFAULT_AUTOPLAY_MS,
  zoomScale = DEFAULT_ZOOM_SCALE,
  pinDelayMs = DEFAULT_PIN_DELAY_MS,
}: BundleRunwayProps) {
  const { animateAddToCart } = useCartAnimation();

  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => getMediaSnapshot(DESKTOP_MQ, true),
    () => true
  );
  const finePointer = useSyncExternalStore(
    subscribeFinePointer,
    () => getMediaSnapshot(FINE_POINTER_MQ, true),
    () => false
  );
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => getMediaSnapshot(REDUCED_MOTION_MQ, false),
    () => false
  );

  // Resolve curated bundles dynamically against live CMS products (never hardcode prices).
  const bundles = useMemo<ResolvedBundle[]>(() => {
    const active = products.filter((p) => p.is_active !== false);
    const pool = active.length > 0 ? active : PRODUCTS;
    if (pool.length === 0) return [];

    const bySlug = new Map(pool.map((p) => [p.slug, p]));
    return BUNDLE_PRESETS.map((preset, presetIdx) => {
      const items: ResolvedBundleItem[] = preset.slots.map((slot, slotIdx) => {
        const matched =
          bySlug.get(slot.slug) ?? pool[(presetIdx + slotIdx) % pool.length];
        return {
          product: matched,
          device: slot.device,
          deviceLabel: slot.deviceLabel,
          xPct: slot.xPct,
          yPct: slot.yPct,
        };
      });
      return {
        id: preset.id,
        title: preset.title,
        subtitle: preset.subtitle,
        eyebrowTag: preset.eyebrowTag,
        items,
      };
    });
  }, [products]);

  const count = bundles.length;

  const sectionRef = useRef<HTMLElement>(null);
  const [stageMeasureRef, measuredW] = useElementWidth<HTMLDivElement>();
  const stageElRef = useRef<HTMLDivElement | null>(null);
  const setStageRef = useCallback(
    (el: HTMLDivElement | null) => {
      stageElRef.current = el;
      stageMeasureRef(el);
    },
    [stageMeasureRef]
  );

  // Discrete React states ONLY (zero per-frame setState)
  const [activeIndex, setActiveIndex] = useState(0);
  const [detail, setDetail] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [inView, setInView] = useState(true);
  const [docHidden, setDocHidden] = useState(false);
  const [pinsVisible, setPinsVisible] = useState(false);
  const [pinsExiting, setPinsExiting] = useState(false);
  const [hoveredPinIdx, setHoveredPinIdx] = useState<number | null>(null);
  const [progressTick, setProgressTick] = useState(0);
  const [addedPieces, setAddedPieces] = useState<Set<string>>(() => new Set());
  const [bundleAdding, setBundleAdding] = useState(false);
  const [bundleAdded, setBundleAdded] = useState(false);
  const [stageModal, setStageModal] = useState<{
    product: Product;
    index: number;
    originEl: HTMLElement | null;
  } | null>(null);

  // DOM refs mutated directly inside the single rAF loop
  const figureRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pinOverlayRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pinButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const cursorWrapRef = useRef<HTMLDivElement | null>(null);
  const cursorRingRef = useRef<HTMLDivElement | null>(null);
  const cursorLabelRef = useRef<HTMLSpanElement | null>(null);

  // Animation state refs (never trigger React renders)
  const posRef = useRef(0);
  const targetRef = useRef(0);
  const zoomRef = useRef(0);
  const zoomGoalRef = useRef(0);
  const draggingRef = useRef(false);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startPos: number;
    moved: boolean;
    lastX: number;
    lastT: number;
    v: number;
  } | null>(null);
  const swallowClickRef = useRef(false);

  // Mouse ring cursor refs (45ms lag)
  const curRef = useRef({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    inside: false,
    pressed: false,
    overCenter: false,
    overInteractive: false,
  });

  // Live mirrors synced in useLayoutEffect
  const countRef = useRef(count);
  const inViewRef = useRef(inView);
  const docHiddenRef = useRef(docHidden);
  const stageOpenRef = useRef(false);
  const detailRef = useRef(detail);
  const finePointerRef = useRef(finePointer);
  const reducedMotionRef = useRef(reducedMotion);
  const zoomScaleRef = useRef(zoomScale);
  const metricsRef = useRef({
    W: 900,
    H: 600,
    figW: 330,
    figH: 430,
    feetY: 534,
    belowAnchor: 170,
  });

  const rafIdRef = useRef(0);
  const lastTimeRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const W = measuredW || (desktop ? 820 : 375);
  const H = desktop ? 590 : 500;
  const figH = Math.round(H * (desktop ? 0.77 : 0.75));
  const figW = Math.round(
    Math.min(figH * (desktop ? 0.76 : 0.74), Math.max(250, W - 36))
  );
  const feetY = Math.round(H * 0.895);
  const zoomAnchor = (zoomScale * feetY - (H - 59)) / (zoomScale - 1);
  const belowAnchor = clamp(feetY - zoomAnchor, figH * 0.25, figH * 0.7);

  useLayoutEffect(() => {
    countRef.current = count;
    inViewRef.current = inView;
    docHiddenRef.current = docHidden;
    stageOpenRef.current = stageModal !== null;
    detailRef.current = detail;
    finePointerRef.current = finePointer;
    reducedMotionRef.current = reducedMotion;
    zoomScaleRef.current = zoomScale;
    metricsRef.current = { W, H, figW, figH, feetY, belowAnchor };
  }, [
    count,
    inView,
    docHidden,
    stageModal,
    detail,
    finePointer,
    reducedMotion,
    zoomScale,
    W,
    H,
    figW,
    figH,
    feetY,
    belowAnchor,
  ]);

  const setRafFlag = useCallback((active: boolean) => {
    if (sectionRef.current) {
      sectionRef.current.dataset.runwayRafActive = active ? 'true' : 'false';
    }
  }, []);

  /** Directly paint all scene figures and ring cursor via DOM refs (zero React re-renders). */
  const paintFrame = useCallback(() => {
    const n = countRef.current;
    if (n <= 0) return;

    const { W: mW, belowAnchor: mBelow } = metricsRef.current;
    const pos = posRef.current;
    const zoom = zoomRef.current;
    const zScale = zoomScaleRef.current;
    const lite = isLiteMode();

    for (let i = 0; i < n; i++) {
      const el = figureRefs.current[i];
      if (!el) continue;

      const dist = loopDistance(i, pos, n);
      const row = ringAt(dist);
      const isCenter = Math.abs(dist) < 0.5;
      const spread = zoom * (isCenter ? 0 : Math.sign(dist) * mW * 0.22);
      const scale = isCenter
        ? row.s + (zScale - row.s) * zoom
        : row.s * (1 - zoom * 0.1);
      const opacity = isCenter ? 1 : row.o * (1 - zoom);
      const blurPx = lite ? 0 : isCenter ? 0 : row.blur;
      const drop = scale > 1 ? mBelow * (scale - 1) : 0;
      const tx = row.x * mW + spread;

      el.style.transform = `translate3d(${tx.toFixed(2)}px, ${drop.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.filter = blurPx > 0.1 ? `blur(${blurPx.toFixed(2)}px)` : '';
      el.style.zIndex = String(100 - Math.round(Math.abs(dist) * 10));
      el.style.pointerEvents =
        opacity < 0.08 || (!isCenter && zoom > 0.25) ? 'none' : 'auto';

      // Counter-scale pin overlay so numbered dots stay crisp 1:1 size when scene zooms 1.38×
      const pinOverlay = pinOverlayRefs.current[i];
      if (pinOverlay) {
        const inv = scale > 0.01 ? 1 / scale : 1;
        pinOverlay.style.setProperty('--pin-inv-scale', inv.toFixed(4));
      }
    }

    // Ring cursor direct ref update (mouse fine-pointer only, disabled in lite & reduced-motion)
    const wrap = cursorWrapRef.current;
    const ring = cursorRingRef.current;
    const label = cursorLabelRef.current;
    if (wrap && ring && label) {
      const c = curRef.current;
      const show =
        finePointerRef.current &&
        !lite &&
        !reducedMotionRef.current &&
        c.inside &&
        !c.overInteractive &&
        !stageOpenRef.current;
      wrap.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`;
      wrap.style.opacity = show ? '1' : '0';

      const isView = c.overCenter && !detailRef.current && !c.pressed;
      ring.classList.toggle('is-view', isView);
      ring.classList.toggle('is-pressed', c.pressed);

      const nextText = detailRef.current
        ? 'Close'
        : c.overCenter
          ? 'View'
          : 'Drag';
      if (label.textContent !== nextText) {
        label.textContent = nextText;
      }
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    lastTimeRef.current = 0;
    setRafFlag(false);
  }, [setRafFlag]);

  const tickRef = useRef<(now: number) => void>(() => {});

  const ensureLoop = useCallback(() => {
    if (
      rafIdRef.current ||
      !inViewRef.current ||
      docHiddenRef.current ||
      stageOpenRef.current ||
      countRef.current <= 0
    ) {
      return;
    }
    lastTimeRef.current = 0;
    setRafFlag(true);
    rafIdRef.current = requestAnimationFrame((t) => tickRef.current(t));
  }, [setRafFlag]);

  useLayoutEffect(() => {
    tickRef.current = (now: number) => {
      if (
        !inViewRef.current ||
        docHiddenRef.current ||
        stageOpenRef.current ||
        countRef.current <= 0
      ) {
        rafIdRef.current = 0;
        lastTimeRef.current = 0;
        setRafFlag(false);
        return;
      }

      const dt = lastTimeRef.current
        ? Math.min(0.05, (now - lastTimeRef.current) / 1000)
        : 1 / 60;
      lastTimeRef.current = now;

      const reduced = reducedMotionRef.current || prefersReducedMotion();

      // 1. Slide settle (τ = 0.12 s)
      let posMoving = false;
      if (!draggingRef.current) {
        const diff = targetRef.current - posRef.current;
        if (reduced || Math.abs(diff) < 0.0005) {
          posRef.current = targetRef.current;
        } else {
          posRef.current += diff * (1 - Math.exp(-dt / SLIDE_TAU));
          posMoving = true;
        }
      } else {
        posMoving = true;
      }

      // 2. Zoom settle (τ = 0.085 s)
      let zoomMoving = false;
      const zDiff = zoomGoalRef.current - zoomRef.current;
      if (reduced || Math.abs(zDiff) < 0.002) {
        zoomRef.current = zoomGoalRef.current;
      } else {
        zoomRef.current += zDiff * (1 - Math.exp(-dt / ZOOM_TAU));
        zoomMoving = true;
      }

      // 3. Mouse ring cursor follow (45 ms lag)
      let cursorMoving = false;
      const c = curRef.current;
      if (finePointerRef.current && !isLiteMode() && !reduced && c.inside) {
        const dx = c.tx - c.x;
        const dy = c.ty - c.y;
        if (Math.hypot(dx, dy) < 0.15) {
          c.x = c.tx;
          c.y = c.ty;
        } else {
          const k = 1 - Math.exp(-dt / CURSOR_TAU);
          c.x += dx * k;
          c.y += dy * k;
          cursorMoving = true;
        }
      }

      paintFrame();

      if (posMoving || zoomMoving || cursorMoving) {
        rafIdRef.current = requestAnimationFrame((t) => tickRef.current(t));
      } else {
        rafIdRef.current = 0;
        lastTimeRef.current = 0;
        setRafFlag(false);
      }
    };
  }, [paintFrame, setRafFlag]);

  // Initial & resize layout paint
  useLayoutEffect(() => {
    paintFrame();
  }, [paintFrame, W, H, count]);

  // Pause completely off-screen via IntersectionObserver
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        inViewRef.current = visible;
        setInView(visible);
        if (!visible) {
          stopLoop();
        } else {
          paintFrame();
          ensureLoop();
        }
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      stopLoop();
    };
  }, [ensureLoop, paintFrame, stopLoop]);

  // Pause completely when document is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      const hidden = document.hidden;
      docHiddenRef.current = hidden;
      setDocHidden(hidden);
      if (hidden) {
        stopLoop();
      } else {
        ensureLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [ensureLoop, stopLoop]);

  // Pause Runway rAF while ProductStage is open; resume cleanly on close
  useEffect(() => {
    if (stageModal) {
      stopLoop();
    } else if (inViewRef.current && !docHiddenRef.current) {
      paintFrame();
      ensureLoop();
    }
  }, [stageModal, stopLoop, paintFrame, ensureLoop]);

  // Cleanup any pending feedback timers on unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const exitDetail = useCallback(() => {
    if (!detailRef.current) return;
    setHoveredPinIdx(null);
    if (pinsVisible) {
      setPinsExiting(true);
      scheduleTimeout(() => {
        setPinsVisible(false);
        setPinsExiting(false);
      }, PIN_EXIT_MS);
    }
    detailRef.current = false;
    setDetail(false);
    zoomGoalRef.current = 0;
    if (reducedMotionRef.current || prefersReducedMotion()) {
      zoomRef.current = 0;
      paintFrame();
    } else {
      ensureLoop();
    }
  }, [pinsVisible, scheduleTimeout, paintFrame, ensureLoop]);

  const enterDetail = useCallback(() => {
    if (detailRef.current) return;
    detailRef.current = true;
    setDetail(true);
    setPinsExiting(false);
    zoomGoalRef.current = 1;
    if (reducedMotionRef.current || prefersReducedMotion()) {
      zoomRef.current = 1;
      paintFrame();
      setPinsVisible(true);
    } else {
      ensureLoop();
    }
  }, [paintFrame, ensureLoop]);

  // Pop pins in after pinDelayMs (560ms verbatim) once detail opens (cancelled if closed early)
  useEffect(() => {
    if (!detail) return;
    if (reducedMotion) return;
    const t = window.setTimeout(() => {
      setPinsVisible(true);
    }, pinDelayMs);
    return () => window.clearTimeout(t);
  }, [detail, pinDelayMs, reducedMotion]);

  const go = useCallback(
    (nextTarget: number) => {
      if (count <= 0) return;
      if (detailRef.current) {
        exitDetail();
      }
      targetRef.current = nextTarget;
      const wrapped = wrapIndex(Math.round(nextTarget), count);
      setActiveIndex(wrapped);
      setProgressTick((k) => k + 1);
      setBundleAdded(false);

      if (reducedMotionRef.current || prefersReducedMotion()) {
        posRef.current = nextTarget;
        paintFrame();
      } else {
        ensureLoop();
      }
    },
    [count, exitDetail, paintFrame, ensureLoop]
  );

  const stepBy = useCallback(
    (delta: number) => {
      go(Math.round(targetRef.current) + delta);
    },
    [go]
  );

  const jumpTo = useCallback(
    (idx: number) => {
      if (count <= 0) return;
      const cur = Math.round(targetRef.current);
      const diff = loopDistance(idx, cur, count);
      go(cur + diff);
    },
    [count, go]
  );

  // Autoplay every 5 s (paused on drag, detail zoom, off-screen, hidden tab, ProductStage open, or reduced motion)
  const autoplayPaused =
    dragging ||
    detail ||
    !inView ||
    docHidden ||
    stageModal !== null ||
    reducedMotion ||
    count <= 1;

  useEffect(() => {
    if (autoplayPaused) return;
    const timer = window.setTimeout(() => {
      go(Math.round(targetRef.current) + 1);
    }, autoplayMs);
    return () => window.clearTimeout(timer);
  }, [autoplayPaused, autoplayMs, activeIndex, progressTick, go]);

  // Escape exits zoom detail ONLY when no dialog/ProductStage is open above it
  useEffect(() => {
    if (!detail) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (stageOpenRef.current) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      exitDetail();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detail, exitDetail]);

  // Pointer drag + ring cursor tracking on the runway stage
  const updateCursorTarget = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || !stageElRef.current) return;
      const rect = stageElRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const c = curRef.current;
      if (!c.inside) {
        c.x = x;
        c.y = y;
      }
      c.tx = x;
      c.ty = y;
      c.inside = true;
      const centerHalf = metricsRef.current.figW * 0.52;
      c.overCenter = Math.abs(x - rect.width / 2) <= centerHalf;
      const targetEl = e.target as HTMLElement | null;
      c.overInteractive = Boolean(
        targetEl?.closest('button, a, [data-runway-pin="true"]')
      );
      ensureLoop();
    },
    [ensureLoop]
  );

  const onStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('button, a, [data-runway-pin="true"]')) return;

      if (e.pointerType === 'mouse') {
        curRef.current.pressed = true;
        updateCursorTarget(e);
      }

      if (detailRef.current) return; // Zoomed scene does not slide horizontally while inspecting pins

      // Not captured yet: a captured pointer sends its click to the stage, never to the card under it
      const now = performance.now();
      dragRef.current = {
        id: e.pointerId,
        startX: e.clientX,
        startPos: posRef.current,
        moved: false,
        lastX: e.clientX,
        lastT: now,
        v: 0,
      };
      draggingRef.current = true;
      setDragging(true);
      ensureLoop();
    },
    [ensureLoop, updateCursorTarget]
  );

  const onStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') {
        updateCursorTarget(e);
      }
      const d = dragRef.current;
      if (!d || d.id !== e.pointerId) return;

      const dx = e.clientX - d.startX;
      if (!d.moved && Math.abs(dx) >= DRAG_THRESHOLD) {
        d.moved = true;
        // A real drag from here on: keep following it outside the stage
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      if (!d.moved) return;

      const pxPerItem = Math.max(220, metricsRef.current.W * 0.292);
      const nextPos = d.startPos - dx / pxPerItem;
      const now = performance.now();
      const dtSec = Math.max(0.008, (now - d.lastT) / 1000);
      const instantV = -(e.clientX - d.lastX) / pxPerItem / dtSec;
      d.v = d.v * 0.7 + instantV * 0.3;
      d.lastX = e.clientX;
      d.lastT = now;

      posRef.current = nextPos;
      targetRef.current = nextPos;
      paintFrame();
    },
    [paintFrame, updateCursorTarget]
  );

  const endDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') {
        curRef.current.pressed = false;
        paintFrame();
      }
      const d = dragRef.current;
      if (!d || d.id !== e.pointerId) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragRef.current = null;
      draggingRef.current = false;
      setDragging(false);

      if (d.moved) {
        swallowClickRef.current = true;
        window.setTimeout(() => {
          swallowClickRef.current = false;
        }, 60);
        const now = performance.now();
        const v = now - d.lastT > 90 ? 0 : d.v;
        const throwItems = clamp(v * THROW_GAIN, -MAX_THROW_LOOKS, MAX_THROW_LOOKS);
        const dest = Math.round(posRef.current + throwItems);
        go(dest);
      } else {
        go(Math.round(targetRef.current));
      }
    },
    [go, paintFrame]
  );

  const onStagePointerLeave = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Pressed, then left before it became a drag: the release will not reach the stage
      if (dragRef.current && !dragRef.current.moved) endDrag(e);
      curRef.current.inside = false;
      curRef.current.pressed = false;
      paintFrame();
    },
    [endDrag, paintFrame]
  );

  const onStageKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('button, a')) return;
        e.preventDefault();
        if (detailRef.current) {
          exitDetail();
        } else {
          enterDetail();
        }
      }
    },
    [stepBy, enterDetail, exitDetail]
  );

  const activeBundle = bundles[activeIndex] ?? bundles[0];

  const addSinglePiece = useCallback(
    async (
      product: Product,
      slotIdx: number,
      sourceElement: HTMLElement | null,
      silent = false
    ) => {
      const variant = getDefaultVariant(product);
      if (!variant) return false;
      const ok = await animateAddToCart({
        product,
        variant,
        sourceElement,
        imageUrl: getProductBannerSrc(product.icon_key, product.thumbnail_url) ?? undefined,
        silent,
      });
      if (ok && activeBundle) {
        const key = `${activeBundle.id}-${slotIdx}`;
        setAddedPieces((prev) => {
          const next = new Set(prev);
          next.add(key);
          return next;
        });
        scheduleTimeout(() => {
          setAddedPieces((prev) => {
            const next = new Set(prev);
            next.delete(key);
            return next;
          });
        }, 1500);
      }
      return ok;
    },
    [animateAddToCart, activeBundle, scheduleTimeout]
  );

  const addFullBundle = useCallback(async () => {
    if (!activeBundle || bundleAdding || dragging) return;
    setBundleAdding(true);
    let anyOk = false;
    for (let n = 0; n < activeBundle.items.length; n++) {
      const item = activeBundle.items[n];
      const sourceEl =
        thumbRefs.current[n] ?? pinButtonRefs.current[n] ?? stageElRef.current;
      const silent = n < activeBundle.items.length - 1;
      const ok = await addSinglePiece(item.product, n, sourceEl, silent);
      if (ok) anyOk = true;
      if (n < activeBundle.items.length - 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 140));
      }
    }
    setBundleAdding(false);
    if (anyOk) {
      setBundleAdded(true);
      scheduleTimeout(() => setBundleAdded(false), 1800);
    }
  }, [activeBundle, bundleAdding, dragging, addSinglePiece, scheduleTimeout]);

  if (!activeBundle || count === 0) return null;

  // Exact individual CMS sum — ZERO bundle discount
  const bundleTotal = activeBundle.items.reduce(
    (sum, item) => sum + priceOf(item.product),
    0
  );

  return (
    <section
      id={id}
      ref={sectionRef}
      data-runway-raf-active="false"
      aria-label="Subscription bundle runway"
      className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      {/* Section Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] theme-text-accent">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {eyebrow}
          </span>
          <h2 className="theme-text-primary mt-2.5 text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl">
            {eyebrowMuted}
          </h2>
          <p className="theme-text-secondary mt-1.5 max-w-2xl text-sm sm:text-base">
            Drag across curated multi-device setups, tap the center scene to zoom in and inspect
            hotspot pins, or add any individual plan directly to your bag at exact CMS pricing.
          </p>
        </div>

        {/* Desktop Prev / Next & Counter */}
        <div className="flex items-center gap-2">
          <span className="theme-text-muted mr-1 text-xs font-bold tracking-[0.18em] tabular-nums">
            {pad2(activeIndex + 1)} / {pad2(count)}
          </span>
          <button
            type="button"
            onClick={() => stepBy(-1)}
            aria-label="Previous bundle setup"
            className="glass-pill inline-flex h-10 w-10 items-center justify-center rounded-full theme-text-primary transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => stepBy(1)}
            aria-label="Next bundle setup"
            className="glass-pill inline-flex h-10 w-10 items-center justify-center rounded-full theme-text-primary transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Runway Grid: Interactive Stage + Bundle Breakdown Sidebar */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left/Center: Runway Carousel Stage */}
        <div className="glass-lg relative overflow-hidden rounded-[32px] lg:col-span-8">
          {/* Top-left Back control when zoomed in */}
          {detail && (
            <button
              type="button"
              onClick={exitDetail}
              className="look-label-in glass-pill absolute left-4 top-4 z-[140] inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold theme-text-primary shadow-md transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Runway
            </button>
          )}

          {/* Top-right Inspect / Zoom toggle for keyboard & touch discoverability */}
          <button
            type="button"
            onClick={() => (detail ? exitDetail() : enterDetail())}
            aria-pressed={detail}
            className="glass-pill absolute right-4 top-4 z-[140] inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold theme-text-secondary transition-colors hover:theme-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
          >
            {detail ? 'Exit Zoom (Esc)' : 'Inspect Pins'}
          </button>

          {/* Draggable Carousel Canvas */}
          <div
            ref={setStageRef}
            role="region"
            aria-roledescription="carousel"
            aria-label={`Bundle runway stage — ${activeBundle.title}`}
            tabIndex={0}
            onPointerDown={onStagePointerDown}
            onPointerMove={onStagePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onPointerLeave={onStagePointerLeave}
            onKeyDown={onStageKeyDown}
            style={{ height: H, touchAction: 'pan-y' }}
            className="runway-stage relative w-full overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-primary)]"
          >
            {/* Subtle architectural runway floor reflection line at feetY */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 h-px opacity-30"
              style={{
                top: feetY,
                background:
                  'linear-gradient(90deg, transparent, var(--text-muted), transparent)',
              }}
            />

            {/* Scene Figures (mutated directly via figureRefs in single rAF loop) */}
            {bundles.map((bundle, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <div
                  key={bundle.id}
                  ref={(el) => {
                    figureRefs.current[idx] = el;
                  }}
                  onClick={() => {
                    if (swallowClickRef.current) return;
                    if (isCurrent) {
                      if (detailRef.current) {
                        exitDetail();
                      } else {
                        enterDetail();
                      }
                    } else {
                      jumpTo(idx);
                    }
                  }}
                  style={{
                    width: figW,
                    height: figH,
                    left: `calc(50% - ${figW / 2}px)`,
                    top: feetY - figH,
                    transformOrigin: '50% 100%',
                    willChange: 'transform, opacity',
                  }}
                  className="absolute cursor-pointer"
                >
                  <BundleDeviceScene
                    bundle={bundle}
                    isCenter={isCurrent}
                    zoomed={isCurrent && detail}
                  />

                  {/* Hotspot Pins Overlay (popped in after 560ms, 100ms stagger, breathing 2.4s ring) */}
                  <div
                    ref={(el) => {
                      pinOverlayRefs.current[idx] = el;
                    }}
                    className="pointer-events-none absolute inset-0 z-30"
                  >
                    {isCurrent &&
                      pinsVisible &&
                      bundle.items.map((item, pinIdx) => {
                        const isHovered = hoveredPinIdx === pinIdx;
                        const delayMs = pinIdx * PIN_STAGGER_MS;
                        return (
                          <div
                            key={`${bundle.id}-pin-${item.product.slug}-${pinIdx}`}
                            style={{
                              left: `${item.xPct}%`,
                              top: `${item.yPct}%`,
                              transform:
                                'translate(-50%, -50%) scale(var(--pin-inv-scale, 1))',
                              transition: pinsExiting
                                ? `opacity ${PIN_EXIT_MS}ms ease-out`
                                : undefined,
                              opacity: pinsExiting ? 0 : 1,
                            }}
                            className="pointer-events-auto absolute"
                          >
                            <button
                              ref={(el) => {
                                pinButtonRefs.current[pinIdx] = el;
                              }}
                              type="button"
                              data-runway-pin="true"
                              onClick={(e) => {
                                e.stopPropagation();
                                setStageModal({
                                  product: item.product,
                                  index: pinIdx,
                                  originEl: e.currentTarget,
                                });
                              }}
                              onMouseEnter={() => setHoveredPinIdx(pinIdx)}
                              onMouseLeave={() => setHoveredPinIdx(null)}
                              onFocus={() => setHoveredPinIdx(pinIdx)}
                              onBlur={() => setHoveredPinIdx(null)}
                              style={{ animationDelay: `${delayMs}ms` }}
                              aria-label={`Inspect ${item.product.name} (${formatBDT(priceOf(item.product))})`}
                              className="look-pin-pop relative grid h-8 w-8 place-items-center rounded-full border border-white/85 bg-slate-950/90 text-[11px] font-black text-white shadow-lg transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
                            >
                              <span
                                aria-hidden="true"
                                className="look-pin-ring pointer-events-none"
                                style={{ animationDelay: `${delayMs}ms` }}
                              />
                              <span className="relative z-10">{pinIdx + 1}</span>
                            </button>

                            {/* Floating hotspot callout pill */}
                            {isHovered && (
                              <div className="look-label-in glass-pill pointer-events-none absolute left-1/2 top-full z-40 mt-2 -translate-x-1/2 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-center shadow-xl">
                                <p className="theme-text-primary text-[11px] font-extrabold leading-tight">
                                  {item.product.short_name}
                                </p>
                                <p className="theme-text-accent text-[10px] font-bold tabular-nums">
                                  {formatBDT(priceOf(item.product))} · Inspect 3D
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              );
            })}

            {/* Mouse-only 84px → 18px Ring Cursor (45ms lag, hidden on touch / lite / reduced-motion) */}
            <div
              ref={cursorWrapRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 z-[150] opacity-0"
              style={{ willChange: 'transform, opacity' }}
            >
              <div ref={cursorRingRef} className="look-cursor">
                <span ref={cursorLabelRef} className="look-cursor-label">
                  Drag
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Segmented Autoplay Timeline Bar (5000ms) */}
          <div className="relative z-[130] flex items-center gap-2 px-5 pb-4 pt-1">
            {bundles.map((bundle, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${bundle.id}-seg`}
                  type="button"
                  onClick={() => jumpTo(idx)}
                  aria-label={`Show ${bundle.title}`}
                  aria-current={isActive ? 'true' : undefined}
                  className="group relative flex h-6 flex-1 items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
                >
                  <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-[var(--glass-border)]">
                    {isActive &&
                      (reducedMotion ? (
                        <span className="block h-full w-full rounded-full bg-[var(--brand-primary)]" />
                      ) : (
                        <span
                          key={`${activeIndex}-${progressTick}`}
                          className="block h-full rounded-full bg-[var(--brand-primary)]"
                          style={{
                            animation: `look-progress ${autoplayMs}ms linear forwards`,
                            animationPlayState: autoplayPaused ? 'paused' : 'running',
                          }}
                        />
                      ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Active Bundle Breakdown & Individual Plan Quick-Add Sidebar */}
        <aside className="glass-lg flex flex-col justify-between rounded-[32px] p-5 sm:p-6 lg:col-span-4">
          <div className="min-h-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="theme-text-accent text-[11px] font-bold uppercase tracking-[0.16em]">
                  {activeBundle.eyebrowTag}
                </p>
                <h3 className="theme-text-primary mt-1 text-xl font-black tracking-tight">
                  {activeBundle.title}
                </h3>
                <p className="theme-text-secondary mt-1 text-xs leading-relaxed">
                  {activeBundle.subtitle}
                </p>
              </div>
              <span className="theme-chip shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums">
                {pad2(activeIndex + 1)}/{pad2(count)}
              </span>
            </div>

            {/* Included Subscriptions List */}
            <ul className="look-list mt-5 space-y-2.5">
              {activeBundle.items.map((item, n) => {
                const { product } = item;
                const variant = getDefaultVariant(product);
                const unitPrice = priceOf(product);
                const bannerSrc = getProductBannerSrc(
                  product.icon_key,
                  product.thumbnail_url
                );
                const addedKey = `${activeBundle.id}-${n}`;
                const isAdded = addedPieces.has(addedKey);
                const isHighlighted = hoveredPinIdx === n;

                return (
                  <li
                    key={`${activeBundle.id}-item-${product.slug}-${n}`}
                    onMouseEnter={() => setHoveredPinIdx(n)}
                    onMouseLeave={() => setHoveredPinIdx(null)}
                    className={`glass-inset relative flex items-center gap-3 rounded-2xl p-2.5 pr-12 transition-colors ${
                      isHighlighted
                        ? 'ring-1 ring-[var(--brand-primary)]'
                        : ''
                    }`}
                  >
                    {/* Click thumbnail to launch ProductStage FLIP 3D inspection */}
                    <button
                      ref={(el) => {
                        thumbRefs.current[n] = el;
                      }}
                      type="button"
                      onClick={(e) =>
                        setStageModal({
                          product,
                          index: n,
                          originEl: e.currentTarget,
                        })
                      }
                      aria-label={`Inspect ${product.name} in 3D card view`}
                      className="relative h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--glass-border)] bg-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
                    >
                      {bannerSrc && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={bannerSrc}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute left-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-slate-950/85 text-[9px] font-black text-white">
                        {n + 1}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="theme-text-muted flex items-center gap-1 truncate text-[10px] font-bold uppercase tracking-[0.12em]">
                        <DeviceRoleIcon role={item.device} className="h-3 w-3 shrink-0" />
                        <span className="truncate">{item.deviceLabel}</span>
                      </p>
                      <Link
                        href={`/products/${product.slug}`}
                        className="theme-text-primary mt-0.5 block truncate text-sm font-extrabold hover:underline"
                      >
                        {product.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="theme-text-primary font-extrabold tabular-nums">
                          {formatBDT(unitPrice)}
                        </span>
                        {variant && (
                          <span className="theme-text-muted truncate text-[11px]">
                            {variant.label}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Exact +1 Fly-to-cart quick-add button */}
                    <button
                      type="button"
                      onClick={(e) =>
                        void addSinglePiece(
                          product,
                          n,
                          thumbRefs.current[n] ?? e.currentTarget
                        )
                      }
                      disabled={!variant}
                      aria-label={`Add ${product.name} to bag`}
                      className={`absolute right-2.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-40 ${
                        isAdded
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-[var(--glass-border)] bg-[var(--glass-pill-bg)] theme-text-primary hover:bg-[var(--brand-primary)] hover:text-white'
                      }`}
                    >
                      {isAdded ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Bottom Summary — Zero bundle discounts, exact sum of individual CMS prices */}
          <div className="mt-6 border-t border-[var(--glass-border)] pt-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="theme-text-primary text-sm font-extrabold">
                  Complete this setup
                </p>
                <p className="theme-text-muted mt-0.5 text-[11px]">
                  {activeBundle.items.length} plans · Exact individual CMS pricing
                </p>
              </div>
              <p className="theme-text-primary shrink-0 text-lg font-black tabular-nums">
                {formatBDT(bundleTotal)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void addFullBundle()}
              disabled={dragging || bundleAdding}
              className={`mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold text-white transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] disabled:opacity-60 ${
                bundleAdded ? 'bg-emerald-600' : 'brand-cta'
              }`}
            >
              {bundleAdded ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  All {activeBundle.items.length} plans added to bag
                </>
              ) : (
                <>
                  Add all {activeBundle.items.length} plans to bag
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </aside>
      </div>

      {/* FLIP ProductStage Handoff when a hotspot pin or bundle item thumbnail is clicked */}
      {stageModal && (
        <ProductStage
          product={stageModal.product}
          index={stageModal.index}
          total={activeBundle.items.length}
          getOrigin={() => stageModal.originEl?.getBoundingClientRect()}
          onClosed={() => setStageModal(null)}
        />
      )}
    </section>
  );
}
