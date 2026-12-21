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
import { ArrowRight, Check, ShoppingBag, Sparkles } from 'lucide-react';
import { ProductStage } from '@/components/showcase/ProductStage';
import { SubscriptionCard } from '@/components/showcase/SubscriptionCard';
import {
  clamp,
  pad2,
  prefersReducedMotion,
  priceOf,
  useElementWidth,
} from '@/components/showcase/showcaseUtils';
import { useCartAnimation } from '@/context/CartAnimationContext';
import { PRODUCTS, formatBDT, getDefaultVariant } from '@/data/products';
import type { Product } from '@/types/store';

/*
 * Verbatim Aura Store OrbitShowcase geometry & physics constants
 * (commit a3efdf67289fed6986fb6006a3aafe40885837f4, shared/storefront.ts ORBIT defaults).
 */
const ACTIVE_DEG = -31;
const SCALES = [1, 0.63, 0.3, 0.27, 0.22] as const;
const WHEEL_PX_PER_ITEM = 46;
const WHEEL_DEG_PER_ITEM = 17;
const RIB_STEP_DEG = 9;
const RIB_COUNT = Math.ceil(180 / RIB_STEP_DEG) + 1; // fixed pool updated via refs (zero per-frame setState)
const SETTLE_TAU = 0.11;
const SETTLE_EPSILON = 0.0008;
const WHEEL_ACCUM_THRESHOLD = 36;
const THROW_GAIN = 0.22;
const MAX_THROW_ITEMS = 3;
const CARD_ASPECT = 104 / 134;

const DESKTOP_MQ = '(min-width: 1024px)';

function subscribeDesktop(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(DESKTOP_MQ);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function getDesktopSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia(DESKTOP_MQ).matches;
}

function getDesktopServerSnapshot(): boolean {
  return true;
}

function wrapIndex(n: number, count: number): number {
  return count ? ((n % count) + count) % count : 0;
}

/** Signed shortest distance from `pos` to item `i` on a loop of `count`, in [-count/2, count/2). */
function loopDistance(i: number, pos: number, count: number): number {
  let d = wrapIndex(i - pos, count);
  if (d >= count / 2) d -= count;
  return d;
}

function scaleAt(ad: number): number {
  const i = Math.min(Math.floor(ad), SCALES.length - 2);
  const t = clamp(ad - i, 0, 1);
  return SCALES[i] + (SCALES[i + 1] - SCALES[i]) * t;
}

function titleSizePx(name: string, big: number): number {
  return name.length > 24 ? big * 0.72 : name.length > 15 ? big * 0.86 : big;
}

export interface OrbitShowcaseProps {
  id?: string;
  products?: Product[];
  eyebrow?: string;
  eyebrowMuted?: string;
  /** Desktop circle radius in px (Aura Store default: 441). */
  orbitRadius?: number;
  /** Angular spacing between cards in degrees (Aura Store default: 21.5). */
  stepDeg?: number;
  /** Mobile circle radius as fraction of container width (Aura Store default: 0.95). */
  mobileOrbitRadius?: number;
}

interface OrbitMetrics {
  H: number;
  R: number;
  cx: number;
  cy: number;
  baseW: number;
  baseH: number;
  wheelX: number;
  wheelY: number;
  wheelInnerW: number;
  desktop: boolean;
}

function computeOrbitMetrics(
  W: number,
  desktop: boolean,
  orbitRadius: number,
  mobileOrbitRadius: number
): OrbitMetrics {
  if (desktop) {
    const baseW = 204;
    const baseH = baseW / CARD_ASPECT;
    return {
      H: 560,
      R: orbitRadius,
      cx: W * 0.792,
      cy: 535,
      baseW,
      baseH,
      wheelX: W * 0.496,
      wheelY: 410,
      wheelInnerW: 310,
      desktop: true,
    };
  }
  const R = W * mobileOrbitRadius;
  const baseW = clamp(W * 0.44, 134, 176);
  const baseH = baseW / CARD_ASPECT;
  const wheelInnerW = Math.max(180, Math.min(310, W - 56));
  return {
    H: 690,
    R,
    cx: W / 2 + 0.515 * R,
    cy: 292 + 0.857 * R,
    baseW,
    baseH,
    wheelX: W / 2,
    wheelY: 454,
    wheelInnerW,
    desktop: false,
  };
}

/**
 * Circular Orbit Showcase ported from Aura Store's `OrbitShowcase.tsx`.
 * All 7 subscriptions ride an endless orbital ring controlled by a tactile ribbed cylinder wheel,
 * stage drag/flick with momentum (up to ±3 items), mouse wheel/trackpad, or arrow keys.
 * Uses a single on-demand rAF loop with direct ref DOM mutations (zero per-frame React state),
 * pauses completely off-screen / when hidden / while ProductStage is open, and launches the
 * existing FLIP `ProductStage` on activation.
 */
export function OrbitShowcase({
  id = 'orbit-showcase',
  products = PRODUCTS,
  eyebrow = 'Subscription Orbit',
  eyebrowMuted = 'Drag Wheel or Swipe',
  orbitRadius = 441,
  stepDeg = 21.5,
  mobileOrbitRadius = 0.95,
}: OrbitShowcaseProps) {
  const { animateAddToCart } = useCartAnimation();
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getDesktopServerSnapshot
  );
  const [wrapRef, W] = useElementWidth<HTMLDivElement>();

  const items = useMemo(
    () => (products.length > 0 ? products : PRODUCTS).slice(0, 9),
    [products]
  );
  const count = items.length;

  /** Discrete active index for caption/readout/a11y — only updates when rounded active slot changes. */
  const [activeIndex, setActiveIndex] = useState(() => (count > 1 ? 1 : 0));
  const [stageIndex, setStageIndex] = useState<number | null>(null);
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<
    Record<string, string>
  >({});
  const [quickAddedId, setQuickAddedId] = useState<string | null>(null);
  const [isDraggingUI, setIsDraggingUI] = useState(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const wheelElRef = useRef<HTMLDivElement | null>(null);
  const readoutRef = useRef<HTMLDivElement | null>(null);
  const cardBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardVisualRefs = useRef<(HTMLDivElement | null)[]>([]);
  const ribRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const simRef = useRef({ pos: count > 1 ? 1 : 0, last: 0 });
  const targetRef = useRef(count > 1 ? 1 : 0);
  const shownActiveRef = useRef(count > 1 ? 1 : 0);
  const pendingOpenRef = useRef<number | null>(null);
  const stageIndexRef = useRef<number | null>(null);
  const inViewRef = useRef(false);
  const rafRef = useRef(0);
  const swallowClickRef = useRef(false);
  const isMountedRef = useRef(true);
  const quickAddedTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startPos: number;
    lastX: number;
    lastT: number;
    v: number;
    active: boolean;
    px: number;
    wheel: boolean;
  } | null>(null);

  const metrics = useMemo(
    () =>
      computeOrbitMetrics(
        W || 1200,
        desktop,
        orbitRadius,
        mobileOrbitRadius
      ),
    [W, desktop, orbitRadius, mobileOrbitRadius]
  );

  const geomRef = useRef({
    W,
    count,
    stepDeg,
    metrics,
  });

  const setRafFlag = useCallback((active: boolean) => {
    sectionRef.current?.setAttribute(
      'data-orbit-raf-active',
      active ? 'true' : 'false'
    );
  }, []);

  /** Directly writes GPU transforms, opacity, z-index, and cylinder wheel ribs via refs (zero setState). */
  const writeOrbitDom = useCallback((pos: number) => {
    const { W: width, count: n, stepDeg: step, metrics: m } = geomRef.current;
    if (width <= 0 || n === 0) return;

    const currentStage = stageIndexRef.current;

    for (let i = 0; i < n; i++) {
      const btn = cardBtnRefs.current[i];
      if (!btn) continue;
      const d = loopDistance(i, pos, n);
      const ad = Math.abs(d);
      const s = scaleAt(ad);
      const stepD = d < 0 ? d * (1 + 0.12 * Math.min(1, -d)) : d;
      const phi = ((ACTIVE_DEG + stepD * step) * Math.PI) / 180;
      const behind = d < 0 ? 1 - 0.2 * Math.min(1, -d) : 1;
      const scale = s * behind;
      const x = m.cx + m.R * Math.sin(phi);
      const y = m.cy - m.R * Math.cos(phi);
      const rot = -2 + d * 9;
      const opacity =
        clamp((3.5 - ad) / 0.6, 0, 1) *
        clamp((n / 2 - ad) / 0.45, 0, 1) *
        (d < 0 ? clamp((1.8 - ad) / 0.55, 0, 1) : 1);

      const visible = opacity > 0.01;
      btn.style.transform = `translate3d(${(x - m.baseW / 2).toFixed(1)}px, ${(
        y -
        m.baseH / 2
      ).toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(
        2
      )}deg)`;
      btn.style.opacity =
        currentStage === i || !visible ? '0' : opacity.toFixed(3);
      btn.style.zIndex = String(100 - Math.round(ad * 10));
      btn.style.pointerEvents =
        visible && currentStage !== i ? 'auto' : 'none';
      btn.style.visibility =
        currentStage === i || !visible ? 'hidden' : 'visible';
    }

    // Update ribbed cylinder wheel lines via refs (evenly spaced in cylinder angle -90°..90°)
    const ribPhase =
      (((pos * WHEEL_DEG_PER_ITEM) % RIB_STEP_DEG) + RIB_STEP_DEG) %
      RIB_STEP_DEG;
    for (let k = 0; k < RIB_COUNT; k++) {
      const rib = ribRefs.current[k];
      if (!rib) continue;
      const angle = -90 + ribPhase + k * RIB_STEP_DEG;
      if (angle >= 90) {
        rib.style.opacity = '0';
        continue;
      }
      const rad = (angle * Math.PI) / 180;
      const rx = (m.wheelInnerW / 2) * (1 + Math.sin(rad));
      const edge = Math.abs(Math.sin(rad));
      rib.style.transform = `translate3d(${rx.toFixed(1)}px, 0, 0)`;
      rib.style.opacity = (0.35 + edge * 0.55).toFixed(2);
    }

    // Fade readout gently while moving, return crisp at rest
    const isMoving =
      Boolean(dragRef.current?.active) ||
      Math.abs(pos - targetRef.current) > 0.02;
    if (readoutRef.current) {
      readoutRef.current.style.opacity = isMoving ? '0.36' : '1';
    }

    const nextActive = wrapIndex(Math.round(pos), n);
    if (nextActive !== shownActiveRef.current) {
      shownActiveRef.current = nextActive;
      setActiveIndex(nextActive);
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== 0) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    simRef.current.last = 0;
    setRafFlag(false);
  }, [setRafFlag]);

  const openStageAt = useCallback((idx: number) => {
    pendingOpenRef.current = null;
    stageIndexRef.current = idx;
    setStageIndex(idx);
  }, []);

  const ensureLoop = useCallback(() => {
    if (
      rafRef.current !== 0 ||
      !inViewRef.current ||
      document.hidden ||
      stageIndexRef.current !== null
    ) {
      return;
    }

    const reduced = prefersReducedMotion();
    if (reduced) {
      simRef.current.pos = targetRef.current;
      writeOrbitDom(simRef.current.pos);
      if (pendingOpenRef.current !== null) {
        openStageAt(pendingOpenRef.current);
      }
      setRafFlag(false);
      return;
    }

    const tick = (now: number) => {
      if (
        !inViewRef.current ||
        document.hidden ||
        stageIndexRef.current !== null
      ) {
        rafRef.current = 0;
        simRef.current.last = 0;
        setRafFlag(false);
        return;
      }

      const s = simRef.current;
      const dt = s.last ? Math.min(0.05, Math.max(0, (now - s.last) / 1000)) : 1 / 60;
      s.last = now;

      if (!dragRef.current?.active) {
        const goal = targetRef.current;
        if (s.pos !== goal) {
          s.pos = s.pos + (goal - s.pos) * (1 - Math.exp(-dt / SETTLE_TAU));
          if (Math.abs(goal - s.pos) < SETTLE_EPSILON) {
            s.pos = goal;
          }
          writeOrbitDom(s.pos);
        }

        if (s.pos === goal) {
          if (pendingOpenRef.current !== null) {
            const openIdx = pendingOpenRef.current;
            rafRef.current = 0;
            s.last = 0;
            setRafFlag(false);
            openStageAt(openIdx);
            return;
          }
          // Settled cleanly at rest — stop rAF so zero idle frames run!
          rafRef.current = 0;
          s.last = 0;
          setRafFlag(false);
          return;
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    setRafFlag(true);
    rafRef.current = requestAnimationFrame(tick);
  }, [openStageAt, setRafFlag, writeOrbitDom]);

  const setOrbitTarget = useCallback(
    (nextTarget: number) => {
      targetRef.current = nextTarget;
      if (prefersReducedMotion()) {
        simRef.current.pos = nextTarget;
        writeOrbitDom(nextTarget);
        if (pendingOpenRef.current !== null) {
          openStageAt(pendingOpenRef.current);
        }
        return;
      }
      ensureLoop();
    },
    [ensureLoop, openStageAt, writeOrbitDom]
  );

  /** Turn the shortest direction around the endless ring to item `i`. */
  const goTo = useCallback(
    (i: number) => {
      if (count === 0) return;
      let delta = wrapIndex(i, count) - wrapIndex(targetRef.current, count);
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      setOrbitTarget(targetRef.current + delta);
    },
    [count, setOrbitTarget]
  );

  useLayoutEffect(() => {
    geomRef.current = { W, count, stepDeg, metrics };
    stageIndexRef.current = stageIndex;
    writeOrbitDom(simRef.current.pos);
  }, [W, count, stepDeg, metrics, stageIndex, writeOrbitDom]);

  useEffect(() => {
    if (stageIndex !== null) {
      stopLoop();
    } else if (
      inViewRef.current &&
      !document.hidden &&
      Math.abs(simRef.current.pos - targetRef.current) > SETTLE_EPSILON
    ) {
      ensureLoop();
    }
  }, [stageIndex, ensureLoop, stopLoop]);

  useEffect(() => {
    isMountedRef.current = true;
    const section = sectionRef.current;
    if (!section) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        inViewRef.current = Boolean(entry?.isIntersecting);
        if (!inViewRef.current) {
          stopLoop();
        } else if (
          !document.hidden &&
          stageIndexRef.current === null &&
          Math.abs(simRef.current.pos - targetRef.current) > SETTLE_EPSILON
        ) {
          ensureLoop();
        }
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else if (
        inViewRef.current &&
        stageIndexRef.current === null &&
        Math.abs(simRef.current.pos - targetRef.current) > SETTLE_EPSILON
      ) {
        ensureLoop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Sync initial visibility
    const rect = section.getBoundingClientRect();
    inViewRef.current = rect.bottom > 0 && rect.top < window.innerHeight;

    return () => {
      isMountedRef.current = false;
      if (quickAddedTimerRef.current !== null) {
        window.clearTimeout(quickAddedTimerRef.current);
      }
      stopLoop();
      io.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [ensureLoop, stopLoop]);

  // Mouse wheel / trackpad over the ribbed wheel turns the orbit 1 item per 36 units.
  useEffect(() => {
    const el = wheelElRef.current;
    if (!el || count === 0) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(acc) >= WHEEL_ACCUM_THRESHOLD) {
        const dir = Math.sign(acc);
        acc = 0;
        pendingOpenRef.current = null;
        setOrbitTarget(Math.round(targetRef.current) + dir);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [count, setOrbitTarget]);

  const getStageOrigin = useCallback(
    () =>
      stageIndex !== null
        ? cardVisualRefs.current[stageIndex]?.getBoundingClientRect()
        : null,
    [stageIndex]
  );

  if (count === 0) return null;

  const safeActive = wrapIndex(activeIndex, count);
  const activeProduct = items[safeActive];
  const defaultVariant = getDefaultVariant(activeProduct);
  const chosenVariantId =
    selectedVariantByProduct[activeProduct.id] ?? defaultVariant?.id ?? '';
  const activeVariant =
    activeProduct.variants.find((v) => v.id === chosenVariantId) ??
    defaultVariant;
  const isQuickAdded = quickAddedId === activeProduct.id;

  const startDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    px: number,
    wheel: boolean
  ) => {
    if (e.button !== 0 || stageIndexRef.current !== null) return;
    pendingOpenRef.current = null;
    if (wheel) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture error
      }
    }
    dragRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startPos: simRef.current.pos,
      lastX: e.clientX,
      lastT: performance.now(),
      v: 0,
      active: false,
      px,
      wheel,
    };
  };

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (!d.active) {
      if (Math.abs(dx) < (d.wheel ? 2 : 6)) return;
      d.active = true;
      setIsDraggingUI(true);
      stopLoop();
      if (!d.wheel) {
        try {
          (e.target as Element).setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore capture error
        }
      }
    }
    const now = performance.now();
    const dt = Math.max(0.001, (now - d.lastT) / 1000);
    const instant = -(e.clientX - d.lastX) / d.px / dt;
    d.v = d.v * 0.7 + instant * 0.3;
    d.lastX = e.clientX;
    d.lastT = now;
    simRef.current.pos = d.startPos - dx / d.px;
    writeOrbitDom(simRef.current.pos);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.id !== e.pointerId || !d.active) return;
    setIsDraggingUI(false);
    swallowClickRef.current = true;
    window.setTimeout(() => {
      swallowClickRef.current = false;
    }, 0);
    const v = performance.now() - d.lastT > 90 ? 0 : d.v;
    const throwItems = prefersReducedMotion()
      ? 0
      : clamp(v * THROW_GAIN, -MAX_THROW_ITEMS, MAX_THROW_ITEMS);
    const to = Math.round(simRef.current.pos + throwItems);
    setOrbitTarget(to);
  };

  const onItemClick = (i: number) => {
    if (swallowClickRef.current) return;
    const isSettledOnItem =
      i === safeActive &&
      Math.abs(simRef.current.pos - targetRef.current) < 0.04;
    if (isSettledOnItem) {
      openStageAt(i);
      return;
    }
    pendingOpenRef.current = i;
    goTo(i);
  };

  const onWheelKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      pendingOpenRef.current = null;
      setOrbitTarget(Math.round(targetRef.current) + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      pendingOpenRef.current = null;
      setOrbitTarget(Math.round(targetRef.current) - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      pendingOpenRef.current = null;
      goTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      pendingOpenRef.current = null;
      goTo(count - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openStageAt(safeActive);
    }
  };

  const handleQuickAdd = async () => {
    if (!activeVariant) return;
    const ok = await animateAddToCart({
      product: activeProduct,
      variant: activeVariant,
      sourceElement: cardVisualRefs.current[safeActive] ?? null,
    });
    if (!ok || !isMountedRef.current) return;
    setQuickAddedId(activeProduct.id);
    if (quickAddedTimerRef.current !== null) {
      window.clearTimeout(quickAddedTimerRef.current);
    }
    quickAddedTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) setQuickAddedId(null);
    }, 1500);
  };

  return (
    <section
      id={id}
      ref={sectionRef}
      data-orbit-raf-active="false"
      aria-roledescription="carousel"
      aria-label="Subscription orbit showcase"
      className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 sm:pt-16"
    >
      <div className="glass-md glass-grain relative overflow-hidden rounded-[28px]">
        <div
          ref={wrapRef}
          data-testid="orbit-stage-wrap"
          className="relative w-full overflow-hidden"
          style={{ height: metrics.H }}
        >
          {/* Dashed concentric orbital guide rings */}
          {W > 0 && (
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <circle
                cx={metrics.cx}
                cy={metrics.cy}
                r={metrics.R}
                fill="none"
                strokeWidth="1"
                strokeDasharray="3 5"
                className="orbit-guide-ring"
              />
              <circle
                cx={metrics.cx}
                cy={metrics.cy}
                r={metrics.R * 0.703}
                fill="none"
                strokeWidth="1"
                strokeDasharray="3 5"
                className="orbit-guide-ring-inner"
              />
            </svg>
          )}

          {/* Active Readout (left on desktop, top on mobile) */}
          <div
            ref={readoutRef}
            className="absolute left-5 top-6 z-[60] w-[min(360px,calc(100%-2.5rem))] transition-opacity duration-300 sm:left-8 lg:left-10 lg:top-12"
            aria-live="polite"
          >
            <p className="theme-text-muted flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em]">
              <Sparkles
                className="theme-text-accent h-3.5 w-3.5"
                aria-hidden="true"
              />
              <span>{eyebrow}</span>
              <span aria-hidden="true" className="opacity-40">
                ·
              </span>
              <span className="tabular-nums">
                {pad2(safeActive + 1)} / {pad2(count)}
              </span>
            </p>

            <div key={activeProduct.id} className="orbit-readout-in">
              <h2
                className="theme-text-primary mt-3 font-extrabold uppercase leading-[0.96] tracking-tight"
                style={{
                  fontSize: titleSizePx(
                    activeProduct.name,
                    desktop ? 44 : 28
                  ),
                }}
              >
                {activeProduct.name}
              </h2>
              <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                <span className="theme-text-primary text-xl font-extrabold tabular-nums">
                  {formatBDT(activeVariant?.price_bdt ?? priceOf(activeProduct))}
                </span>
                <span className="theme-text-muted text-xs font-semibold">
                  {activeProduct.billing_cycle_label}
                </span>
                {activeVariant && (
                  <span className="theme-chip rounded-full px-2 py-0.5 text-[10px] font-bold">
                    {activeVariant.delivery_type}
                  </span>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openStageAt(safeActive)}
                  className="brand-cta group inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white ring-1 ring-white/25 transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-95"
                >
                  <span>Inspect 3D Card</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={handleQuickAdd}
                  aria-label={`Add ${activeProduct.name} to cart`}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-transform duration-150 ease-out active:scale-95 ${
                    isQuickAdded
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30'
                      : 'glass-pill theme-text-primary hover:scale-[1.02]'
                  }`}
                >
                  {isQuickAdded ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Added</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>Add</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Orbital Card Ring (all transforms & opacity written directly via refs) */}
          <div
            data-testid="orbit-drag-stage"
            className={`pointer-events-none absolute inset-0 z-[30] touch-pan-y select-none ${
              isDraggingUI ? 'cursor-grabbing' : ''
            }`}
            onPointerDown={(e) => startDrag(e, desktop ? 150 : 110, false)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {items.map((product, i) => (
              <button
                key={product.id}
                ref={(el) => {
                  cardBtnRefs.current[i] = el;
                }}
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                data-orbit-slug={product.slug}
                onClick={() => onItemClick(i)}
                className="pointer-events-auto absolute left-0 top-0 block cursor-pointer touch-pan-y opacity-0 outline-none will-change-transform"
                style={{
                  width: metrics.baseW,
                  height: metrics.baseH,
                  transformOrigin: 'center center',
                }}
              >
                <div
                  ref={(el) => {
                    cardVisualRefs.current[i] = el;
                  }}
                  className="orbit-card-drop h-full w-full"
                >
                  <SubscriptionCard
                    product={product}
                    face="front"
                    size="stage"
                    showSlot={false}
                  />
                </div>
              </button>
            ))}
          </div>

          {/* Tactile Ribbed Cylinder Wheel Control */}
          {W > 0 && (
            <div
              className="absolute z-[45] flex flex-col items-center"
              style={{
                left: metrics.wheelX,
                top: metrics.wheelY,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <span
                className="orbit-wheel-dot mb-1.5 h-1.5 w-1.5 rounded-full"
                aria-hidden="true"
              />
              <div
                ref={wheelElRef}
                data-testid="orbit-wheel-slider"
                role="slider"
                tabIndex={0}
                aria-label="Drag or use arrow keys to rotate the subscription orbit, press Enter to inspect in 3D"
                aria-valuemin={1}
                aria-valuemax={count}
                aria-valuenow={safeActive + 1}
                aria-valuetext={`${safeActive + 1} of ${count}: ${activeProduct.name}`}
                onKeyDown={onWheelKey}
                onPointerDown={(e) => startDrag(e, WHEEL_PX_PER_ITEM, true)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={`orbit-wheel-shell relative touch-none rounded-full p-[2px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] focus-visible:ring-offset-2 ${
                  isDraggingUI ? 'cursor-grabbing' : 'cursor-ew-resize'
                }`}
              >
                <div
                  className="orbit-wheel-barrel relative h-[18px] overflow-hidden rounded-full"
                  style={{ width: metrics.wheelInnerW }}
                >
                  {Array.from({ length: RIB_COUNT }, (_, k) => (
                    <span
                      key={k}
                      ref={(el) => {
                        ribRefs.current[k] = el;
                      }}
                      aria-hidden="true"
                      className="orbit-wheel-rib absolute inset-y-0 left-0 w-px"
                    />
                  ))}
                  <span
                    className="pointer-events-none absolute inset-x-0 top-[44%] h-px bg-white/70"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <div
                className="theme-text-muted mt-2 flex items-center justify-between text-[10px] font-bold tracking-[0.26em]"
                style={{ width: metrics.wheelInnerW + 8 }}
              >
                <span className="tabular-nums">01</span>
                <span className="uppercase">{eyebrowMuted}</span>
                <span className="tabular-nums">{pad2(count)}</span>
              </div>
            </div>
          )}

          {/* Active Plan Variant Selector */}
          <div
            key={activeProduct.id}
            className="orbit-readout-in absolute z-[40] max-lg:inset-x-5 lg:right-8 lg:w-[320px]"
            style={desktop ? { bottom: 32 } : { top: 506 }}
          >
            <p className="theme-text-muted mb-2 text-[10px] font-bold uppercase tracking-[0.18em]">
              Quick Plan Tiers
            </p>
            <div
              className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1"
              role="radiogroup"
              aria-label={`${activeProduct.name} plan variants`}
            >
              {activeProduct.variants.slice(0, 3).map((variant) => {
                const selected = activeVariant?.id === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() =>
                      setSelectedVariantByProduct((prev) => ({
                        ...prev,
                        [activeProduct.id]: variant.id,
                      }))
                    }
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-all duration-150 ${
                      selected
                        ? 'theme-chip ring-1 ring-[var(--brand-primary,#4f46e5)]'
                        : 'glass-inset theme-text-primary hover:opacity-90'
                    }`}
                  >
                    <span className="theme-text-primary truncate font-bold">
                      {variant.label}
                    </span>
                    <span className="theme-text-accent shrink-0 font-extrabold tabular-nums">
                      {formatBDT(variant.price_bdt)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* FLIP open/close ProductStage reusing Milestone 4 */}
      {stageIndex !== null && items[stageIndex] && (
        <ProductStage
          product={items[stageIndex]}
          index={stageIndex}
          total={count}
          getOrigin={getStageOrigin}
          onClosed={() => setStageIndex(null)}
        />
      )}
    </section>
  );
}
