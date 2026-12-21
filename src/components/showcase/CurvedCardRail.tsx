'use client';

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ShoppingBag, Sparkles } from 'lucide-react';
import { ProductStage } from '@/components/showcase/ProductStage';
import { CardClip, HangTag, RailHook } from '@/components/showcase/RailParts';
import { SubscriptionCard } from '@/components/showcase/SubscriptionCard';
import {
  clamp,
  fillTo,
  prefersReducedMotion,
  priceOf,
  useElementWidth,
} from '@/components/showcase/showcaseUtils';
import { useCartAnimation } from '@/context/CartAnimationContext';
import { PRODUCTS, formatBDT, getDefaultVariant } from '@/data/products';
import type { Product } from '@/types/store';

/*
 * Verbatim Aura Store CurvedRail physics constants (commit a3efdf67289fed6986fb6006a3aafe40885837f4).
 * Each hanging card is a damped pendulum suspended from its hook (angle in degrees, positive = bottom swings left).
 * Three forces drive it: a slow drifting breeze along the rail, pointer aerodynamic drag, and the hook's own
 * acceleration when neighbours part.
 */
const SPRING = 48; // stiffness: about 1.1 swings a second
const DAMPING = 2.1; // settles within a few swings
const MAX_SWING = 18;
const BREEZE_DEG = 1.4;
const AIR_GAIN = 0.3; // quadratic pointer air push
const AIR_CAP = 1200; // cap so a fast flick swings ~10°, not over the rod
const AIR_REACH = 0.9; // Gaussian reach in card spacings
const PART_REACH = 3; // cards this many places away don't slide aside
const HOOK_GAIN = 0.1; // swing induced by hook acceleration
const FOCUS_IN = 9; // presence ease-in rate (per second)
const FOCUS_OUT = 3.2; // presence ease-out rate (per second)
const MAX_STEP = 1 / 60; // physics substep cap
const HANGER_NECK = 8; // clip neck height above card top
const DRAG_THRESHOLD_PX = 5; // swallow accidental click after dragging
const WHEEL_STEP_THRESHOLD = 36; // horizontal trackpad scroll units per card step

export interface CurvedCardRailProps {
  id?: string;
  products?: Product[];
  eyebrow?: string;
  eyebrowMuted?: string;
  headline?: string;
  ctaLabel?: string;
  ctaHref?: string;
  /** Desktop parabolic rod sag in px (Aura Store default: 26). */
  curveIntensity?: number;
  /** Phone parabolic rod sag in px (Aura Store default: 16). */
  mobileCurveIntensity?: number;
  /** Resting side-angle turn in degrees (Aura Store default: 66). */
  turnDeg?: number;
  /** Desktop focused scale bonus (Aura Store default: 0.3 -> 1.3×). */
  hoverScale?: number;
  /** Focus tracking speed 0.01..1 (Aura Store default: 0.16). */
  followSpeed?: number;
  /** Show hanging price tags on cards. */
  showPriceTags?: boolean;
  /** Optional custom card activation hook; defaults to opening the 3D FLIP ProductStage overlay. */
  onActivateProduct?: (
    product: Product,
    index: number,
    originRect: DOMRect | null
  ) => void;
}

/**
 * Curved Card Rail showcase ported from Aura Store's `CurvedRail.tsx`.
 * Physical subscription gift cards hang from a curved metallic rod, sway in a gentle breeze,
 * swing from pointer air, part neighbours on hover/drag/keyboard, and turn square-on when focused.
 */
export function CurvedCardRail({
  id = 'curved-card-rail',
  products = PRODUCTS,
  eyebrow = 'Interactive Rail',
  eyebrowMuted = '7 Verified Plans',
  headline = 'Hover, glide, or swipe across the curved rail to inspect every subscription.',
  ctaLabel = 'Explore All Plans',
  ctaHref = '/products',
  curveIntensity = 26,
  mobileCurveIntensity = 16,
  turnDeg = 66,
  hoverScale: hoverScaleProp = 0.3,
  followSpeed = 0.16,
  showPriceTags = true,
  onActivateProduct,
}: CurvedCardRailProps) {
  const { animateAddToCart } = useCartAnimation();
  const rodGradientId = useId();
  const [stageRef, width] = useElementWidth<HTMLDivElement>();
  const sectionEl = useRef<HTMLElement | null>(null);
  const stageEl = useRef<HTMLDivElement | null>(null);

  const catalog = useMemo(
    () => (products.length > 0 ? products : PRODUCTS),
    [products]
  );

  const mobile = width > 0 && width < 640;
  const count = width
    ? clamp(Math.floor(width / (mobile ? 48 : 88)), 7, 15)
    : 0;
  const items = useMemo(() => fillTo(catalog, count), [catalog, count]);

  /** Discrete focused card index (null at rest) — only updates when the focused slot changes. */
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const [stageIndex, setStageIndex] = useState<number | null>(null);
  const [quickAddedId, setQuickAddedId] = useState<string | null>(null);

  const visuals = useRef<(HTMLDivElement | null)[]>([]);
  const slots = useRef<(HTMLDivElement | null)[]>([]);
  const swings = useRef<(HTMLDivElement | null)[]>([]);
  const restEls = useRef<(HTMLSpanElement | null)[]>([]);
  const frontEls = useRef<(HTMLSpanElement | null)[]>([]);
  const pointer = useRef({ x: 0, active: false, vx: 0, lastX: 0, lastT: 0 });
  const chosen = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef(false);
  const wheelAccumRef = useRef(0);
  const reducedSyncRef = useRef<(() => void) | null>(null);
  const stagePauseRef = useRef<((paused: boolean) => void) | null>(null);
  const stageOpenRef = useRef(false);
  const quickAddedTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (quickAddedTimerRef.current !== null) {
        window.clearTimeout(quickAddedTimerRef.current);
      }
    };
  }, []);

  const cardW = mobile ? 66 : 104;
  const cardH = mobile ? 86 : 134;
  const hookLen = mobile ? 18 : 24;
  const stageH = mobile ? 236 : 300;
  const rodTop = mobile ? 34 : 44;
  const sag = mobile ? mobileCurveIntensity : curveIntensity;
  const span =
    count > 1
      ? Math.min(width - (mobile ? 44 : 156), (count - 1) * (mobile ? 44 : 74))
      : 0;
  const x0 = (width - span) / 2;
  const step = count > 1 ? span / (count - 1) : 0;
  const push = cardW * (mobile ? 0.5 : 0.62);
  const mid = (count - 1) / 2;
  const hoverScale = hoverScaleProp * (mobile ? 5 / 6 : 1);

  const rodY = useCallback(
    (x: number) => {
      const u = (x - width / 2) / (width / 2 + 20);
      return rodTop + sag * (1 - u * u);
    },
    [width, rodTop, sag]
  );

  const restSide = (i: number) => (i < mid ? -1 : 1);

  // Keep latest geometry accessible to the single rAF loop without restarting it on resize.
  const geometry = useRef({
    count,
    x0,
    step,
    push,
    mid,
    cardW,
    hookLen,
    turnDeg,
    hoverScale,
    rodY,
    followSpeed,
  });

  useLayoutEffect(() => {
    geometry.current = {
      count,
      x0,
      step,
      push,
      mid,
      cardW,
      hookLen,
      turnDeg,
      hoverScale,
      rodY,
      followSpeed,
    };
    reducedSyncRef.current?.();
  }, [
    count,
    x0,
    step,
    push,
    mid,
    cardW,
    hookLen,
    turnDeg,
    hoverScale,
    rodY,
    followSpeed,
  ]);

  useEffect(() => {
    const el = stageEl.current;
    if (!el || count === 0) return;

    const reduced = prefersReducedMotion();
    const theta = new Float64Array(count);
    const omega = new Float64Array(count);
    const lastX = new Float64Array(count).fill(NaN);
    const lastV = new Float64Array(count);
    let presence = 0;
    let focusX = geometry.current.x0 + geometry.current.mid * geometry.current.step;
    let shownFocus: number | null = null;
    let frame = 0;
    let last = performance.now();
    let inView = true;
    let pausedByStage = stageOpenRef.current;

    const placeOf = (
      i: number,
      a: number,
      g: typeof geometry.current,
      pres: number
    ) => {
      const d = i - a;
      return (
        g.x0 +
        i * g.step +
        g.push *
          clamp(d, -1, 1) *
          clamp((PART_REACH - Math.abs(d)) / (PART_REACH - 1), 0, 1) *
          pres
      );
    };

    const writeDom = (g: typeof geometry.current, a: number, pres: number) => {
      for (let i = 0; i < g.count; i++) {
        const slot = slots.current[i];
        const swing = swings.current[i];
        if (!slot || !swing) continue;

        const d = i - a;
        const toward = clamp(d, -1, 1);
        const f = pres * toward + (1 - pres) * (i < g.mid ? -1 : 1);
        const near = pres * Math.max(0, 1 - Math.abs(d));
        const x = placeOf(i, a, g, pres);

        slot.style.left = `${x - g.cardW / 2}px`;
        slot.style.top = `${g.rodY(x)}px`;
        slot.style.zIndex = String(100 - Math.round(Math.abs(d) * 4 * pres));
        swing.style.transform = `rotate(${theta[i].toFixed(2)}deg) scale(${(
          1 +
          g.hoverScale * near
        ).toFixed(4)})`;

        const restEl = restEls.current[i];
        const frontEl = frontEls.current[i];
        if (restEl && frontEl) {
          const facing = 1 - Math.abs(f); // 0 = angled side rest, 1 = square-on front
          const dir = f < 0 ? -1 : 1;
          const base = g.turnDeg;
          const out = clamp(facing / 0.5, 0, 1);
          const into = clamp((facing - 0.5) / 0.5, 0, 1);
          restEl.style.transform = `perspective(700px) rotateY(${(
            -dir *
            (base + (90 - base) * out)
          ).toFixed(2)}deg)`;
          restEl.style.opacity = facing < 0.5 ? '1' : '0';
          frontEl.style.transform = `perspective(700px) rotateY(${(
            dir *
            90 *
            (1 - into)
          ).toFixed(2)}deg)`;
          frontEl.style.opacity = facing < 0.5 ? '0' : '1';
        }
      }

      const front = pres > 0.5 ? clamp(Math.round(a), 0, g.count - 1) : null;
      if (front !== shownFocus) {
        shownFocus = front;
        setFocusIndex(front);
      }
    };

    const setRafFlag = (active: boolean) => {
      sectionEl.current?.setAttribute(
        'data-rail-raf-active',
        active ? 'true' : 'false'
      );
    };

    // Under prefers-reduced-motion: no continuous rAF loop or pendulum inertia — snap deterministically on interaction.
    const syncReducedNow = () => {
      if (!reduced) return;
      const g = geometry.current;
      const ptr = pointer.current;
      const engaged = ptr.active || chosen.current !== null;
      const targetX =
        chosen.current !== null ? g.x0 + chosen.current * g.step : ptr.x;
      presence = engaged ? 1 : 0;
      if (engaged) focusX = targetX;
      const a = g.step ? (focusX - g.x0) / g.step : g.mid;
      writeDom(g, a, presence);
      setRafFlag(false);
    };
    reducedSyncRef.current = syncReducedNow;

    if (reduced) {
      syncReducedNow();
      return () => {
        reducedSyncRef.current = null;
        setRafFlag(false);
      };
    }

    const tick = (now: number) => {
      if (!inView || document.hidden || pausedByStage) {
        frame = 0;
        setRafFlag(false);
        return;
      }
      frame = requestAnimationFrame(tick);

      // Substep late frames to MAX_STEP (1/60s) with elapsed capped at 0.25s.
      const elapsed = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;
      const steps = Math.max(1, Math.ceil(elapsed / MAX_STEP));
      const dt = elapsed / steps;
      const g = geometry.current;
      const ptr = pointer.current;
      const engaged = ptr.active || chosen.current !== null;
      const targetX =
        chosen.current !== null ? g.x0 + chosen.current * g.step : ptr.x;

      if (engaged && presence < 0.02) {
        focusX = targetX; // arrive at pointer without sweeping across the rail
      }

      for (let s = 1; s <= steps; s++) {
        const t = now / 1000 - elapsed + s * dt;
        ptr.vx *= Math.exp(-dt * 10); // still pointer stops pushing air
        if (engaged) {
          focusX +=
            (targetX - focusX) *
            (1 - Math.pow(1 - clamp(g.followSpeed, 0.01, 1), dt * 60));
        }
        presence +=
          ((engaged ? 1 : 0) - presence) *
          (1 - Math.exp(-dt * (engaged ? FOCUS_IN : FOCUS_OUT)));

        const a = g.step ? (focusX - g.x0) / g.step : g.mid;
        for (let i = 0; i < g.count; i++) {
          const x = placeOf(i, a, g, presence);
          let accel = 0;
          if (!Number.isNaN(lastX[i])) {
            const v = (x - lastX[i]) / Math.max(dt, 1e-3);
            accel = clamp((v - lastV[i]) / Math.max(dt, 1e-3), -3000, 3000);
            lastV[i] = v;
          }
          lastX[i] = x;

          const breeze =
            BREEZE_DEG *
            (0.6 * Math.sin(t * 0.7 + x * 0.005) +
              0.4 * Math.sin(t * 1.6 + x * 0.013 + i));
          const dx = ptr.active ? (x - ptr.x) / (AIR_REACH * g.step || 1) : 9;
          const air =
            -AIR_GAIN *
            clamp((ptr.vx * Math.abs(ptr.vx)) / 1000, -AIR_CAP, AIR_CAP) *
            Math.exp(-dx * dx);

          omega[i] +=
            (-SPRING * (theta[i] - breeze) -
              DAMPING * omega[i] +
              air +
              HOOK_GAIN * accel) *
            dt;
          theta[i] = clamp(theta[i] + omega[i] * dt, -MAX_SWING, MAX_SWING);
        }
      }

      const a = g.step ? (focusX - g.x0) / g.step : g.mid;
      writeDom(g, a, presence);
    };

    const startLoop = () => {
      if (frame !== 0 || !inView || document.hidden || pausedByStage) return;
      last = performance.now();
      setRafFlag(true);
      frame = requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      setRafFlag(false);
    };

    stagePauseRef.current = (paused: boolean) => {
      pausedByStage = paused;
      if (paused) stopLoop();
      else if (inView && !document.hidden) startLoop();
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = Boolean(entry?.isIntersecting);
        if (inView && !document.hidden && !pausedByStage) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    io.observe(el);

    const handleVisibility = () => {
      if (document.hidden) stopLoop();
      else if (inView && !pausedByStage) startLoop();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Initial check
    const rect = el.getBoundingClientRect();
    inView = rect.bottom > 0 && rect.top < window.innerHeight;
    if (inView && !document.hidden && !pausedByStage) startLoop();
    else setRafFlag(false);

    return () => {
      reducedSyncRef.current = null;
      stagePauseRef.current = null;
      stopLoop();
      io.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [count]);

  useEffect(() => {
    const isOpen = stageIndex !== null;
    stageOpenRef.current = isOpen;
    stagePauseRef.current?.(isOpen);
  }, [stageIndex]);

  const getStageOrigin = useCallback(
    () =>
      stageIndex !== null
        ? visuals.current[stageIndex]?.getBoundingClientRect()
        : null,
    [stageIndex]
  );

  if (catalog.length === 0) return null;

  const openCard = (i: number) => {
    const product = items[i];
    if (!product) return;
    if (onActivateProduct) {
      onActivateProduct(
        product,
        i,
        visuals.current[i]?.getBoundingClientRect() ?? null
      );
      return;
    }
    setStageIndex(i);
  };

  const indexAt = (clientX: number) => {
    const rect = stageEl.current?.getBoundingClientRect();
    if (!rect || step === 0) return Math.round(mid);
    return clamp(Math.round((clientX - rect.left - x0) / step), 0, count - 1);
  };

  const trackPointer = (e: React.PointerEvent) => {
    const rect = stageEl.current?.getBoundingClientRect();
    if (!rect) return;
    const ptr = pointer.current;
    const x = e.clientX - rect.left;
    const now = performance.now();
    const dt = (now - ptr.lastT) / 1000;
    if (ptr.active && dt > 0 && dt < 0.1) {
      ptr.vx = 0.6 * ptr.vx + 0.4 * ((x - ptr.lastX) / dt);
    }
    ptr.x = x;
    ptr.lastX = x;
    ptr.lastT = now;
  };

  /** Only the vertical band where cards hang responds to pointer hover/drag. */
  const overCards = (e: React.PointerEvent) => {
    const rect = stageEl.current?.getBoundingClientRect();
    if (!rect) return false;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const top = rodY(x);
    return (
      x >= x0 - cardW / 2 &&
      x <= x0 + span + cardW / 2 &&
      y >= top - 8 &&
      y <= top + hookLen + HANGER_NECK + cardH + 10
    );
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.buttons === 0) return;
    if (dragStartRef.current) {
      const dx = Math.abs(e.clientX - dragStartRef.current.x);
      if (dx > DRAG_THRESHOLD_PX) {
        didDragRef.current = true;
      }
    }
    trackPointer(e);
    pointer.current.active = overCards(e);
    chosen.current = null;
    reducedSyncRef.current?.();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    didDragRef.current = false;
    trackPointer(e);
    pointer.current.active = overCards(e);
    pointer.current.vx = 0;
    if (e.pointerType !== 'mouse') {
      chosen.current = null;
    }
    reducedSyncRef.current?.();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    dragStartRef.current = null;
    if (e.pointerType !== 'mouse') {
      chosen.current = overCards(e) ? indexAt(e.clientX) : null;
      pointer.current.active = false;
      reducedSyncRef.current?.();
    }
  };

  const onPointerLeave = (e: React.PointerEvent) => {
    dragStartRef.current = null;
    if (e.pointerType !== 'mouse') return;
    pointer.current.active = false;
    chosen.current = null;
    reducedSyncRef.current?.();
  };

  /** Trackpad / horizontal wheel scroll steps across cards without blocking vertical scroll. */
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || count <= 1) return;
    e.preventDefault();
    wheelAccumRef.current += e.deltaX;
    if (Math.abs(wheelAccumRef.current) < WHEEL_STEP_THRESHOLD) return;
    const dir = wheelAccumRef.current > 0 ? 1 : -1;
    wheelAccumRef.current = 0;
    const from = chosen.current ?? focusIndex ?? Math.round(mid);
    chosen.current = clamp(from + dir, 0, count - 1);
    pointer.current.active = false;
    reducedSyncRef.current?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (count === 0) return;
    const from = chosen.current ?? focusIndex ?? Math.round(mid);
    if (e.key === 'ArrowRight') {
      chosen.current = clamp(focusIndex === null ? from : from + 1, 0, count - 1);
    } else if (e.key === 'ArrowLeft') {
      chosen.current = clamp(focusIndex === null ? from : from - 1, 0, count - 1);
    } else if (e.key === 'Home') {
      chosen.current = 0;
    } else if (e.key === 'End') {
      chosen.current = count - 1;
    } else if (e.key === 'Escape') {
      chosen.current = null;
      pointer.current.active = false;
    } else if ((e.key === 'Enter' || e.key === ' ') && focusIndex !== null) {
      e.preventDefault();
      openCard(focusIndex);
      return;
    } else {
      return;
    }
    e.preventDefault();
    reducedSyncRef.current?.();
  };

  const handleQuickAdd = async (product: Product, slotIdx: number) => {
    const variant = getDefaultVariant(product);
    if (!variant) return;
    const sourceElement = visuals.current[slotIdx] ?? null;
    const ok = await animateAddToCart({
      product,
      variant,
      sourceElement,
    });
    if (!ok || !isMountedRef.current) return;
    setQuickAddedId(product.id);
    if (quickAddedTimerRef.current !== null) {
      window.clearTimeout(quickAddedTimerRef.current);
    }
    quickAddedTimerRef.current = window.setTimeout(() => {
      if (isMountedRef.current) setQuickAddedId(null);
    }, 1500);
  };

  const current = focusIndex !== null ? items[focusIndex] : undefined;
  const currentVariant = current ? getDefaultVariant(current) : undefined;
  const isQuickAdded = Boolean(current && quickAddedId === current.id);

  return (
    <section
      ref={sectionEl}
      id={id}
      data-rail-raf-active="false"
      className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 sm:pt-14"
    >
      <div className="glass-md glass-grain relative overflow-hidden rounded-[28px] pt-8 sm:pt-11">
        {/* Eyebrow Header */}
        <div className="mb-3 flex flex-wrap items-center justify-center gap-3 px-4 text-[11px] font-bold uppercase tracking-[0.22em] sm:mb-5 sm:text-xs">
          <span className="theme-text-primary inline-flex items-center gap-1.5">
            <Sparkles
              className="theme-text-accent h-3.5 w-3.5"
              aria-hidden="true"
            />
            {eyebrow}
          </span>
          <span
            aria-hidden="true"
            className="h-3.5 w-px bg-current opacity-25"
          />
          <span className="theme-text-muted">{eyebrowMuted}</span>
        </div>

        {/* Interactive Curved Hanging Stage */}
        <div
          ref={(node) => {
            stageRef(node);
            stageEl.current = node;
          }}
          data-testid="curved-card-rail-stage"
          className="relative w-full touch-pan-y select-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] focus-visible:ring-inset"
          style={{ height: stageH }}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
          onWheel={onWheel}
          onKeyDown={onKeyDown}
          onBlur={(e) => {
            if (!sectionEl.current?.contains(e.relatedTarget as Node | null)) {
              chosen.current = null;
              reducedSyncRef.current?.();
            }
          }}
          tabIndex={0}
          role="listbox"
          aria-label="Curved subscription card rail. Use Left and Right arrow keys to browse cards, and Enter to open the selected plan."
          aria-activedescendant={
            current && focusIndex !== null ? `rail-card-${focusIndex}` : undefined
          }
        >
          {width > 0 && (
            <>
              {/* Parabolic Brushed-Metal Hanging Rod */}
              <svg
                className="pointer-events-none absolute inset-0"
                width={width}
                height={stageH}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id={rodGradientId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0" stopColor="#fbfbfc" />
                    <stop offset="0.45" stopColor="#c3c6cc" />
                    <stop offset="0.75" stopColor="#8e939b" />
                    <stop offset="1" stopColor="#d7d9dd" />
                  </linearGradient>
                </defs>
                <path
                  d={`M -20 ${rodTop} Q ${width / 2} ${rodTop + sag * 2} ${
                    width + 20
                  } ${rodTop}`}
                  stroke="rgba(0,0,0,0.14)"
                  strokeWidth={mobile ? 7 : 10}
                  fill="none"
                  transform="translate(0 5)"
                  className="rail-rod-shadow"
                />
                <path
                  d={`M -20 ${rodTop} Q ${width / 2} ${rodTop + sag * 2} ${
                    width + 20
                  } ${rodTop}`}
                  stroke={`url(#${rodGradientId})`}
                  strokeWidth={mobile ? 6 : 9}
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>

              {items.map((product, i) => {
                const restX = x0 + i * step;
                const price = priceOf(product);
                return (
                  <div
                    key={`${product.id}-${i}`}
                    ref={(node) => {
                      slots.current[i] = node;
                    }}
                    id={`rail-card-${i}`}
                    data-rail-slug={product.slug}
                    role="option"
                    aria-selected={i === focusIndex}
                    aria-label={`${product.name}, starting at ${formatBDT(
                      price
                    )}${product.billing_cycle_label}`}
                    className="absolute cursor-pointer"
                    style={{
                      left: restX - cardW / 2,
                      top: rodY(restX),
                      width: cardW,
                      visibility: stageIndex === i ? 'hidden' : undefined,
                    }}
                    onClick={() => {
                      if (didDragRef.current) {
                        didDragRef.current = false;
                        return;
                      }
                      if (i === focusIndex) {
                        openCard(i);
                      } else {
                        chosen.current = i;
                        reducedSyncRef.current?.();
                      }
                    }}
                  >
                    <RailHook length={hookLen} />
                    {showPriceTags && (
                      <HangTag
                        label={formatBDT(price)}
                        tilt={-10 + ((i * 7) % 9)}
                        style={{
                          left: cardW / 2 + 3,
                          top: 5,
                          transform: `scale(${mobile ? 0.85 : 1})`,
                          transformOrigin: 'top left',
                        }}
                      />
                    )}

                    {/* Pendulum pivot at the hook (transform-origin: 50% 0) */}
                    <div
                      ref={(node) => {
                        swings.current[i] = node;
                      }}
                      className="absolute left-0"
                      style={{
                        top: hookLen,
                        width: cardW,
                        height: cardH + HANGER_NECK,
                        transformOrigin: '50% 0',
                      }}
                    >
                      <div
                        ref={(node) => {
                          visuals.current[i] = node;
                        }}
                        className="absolute left-0"
                        style={{
                          top: HANGER_NECK,
                          width: cardW,
                          height: cardH,
                        }}
                      >
                        {/* Rest face: angled side-on card at ±66° and 82% brightness (Aura Store fallback) */}
                        <span
                          ref={(node) => {
                            restEls.current[i] = node;
                          }}
                          className="absolute inset-0 block"
                          style={{
                            transform: `perspective(700px) rotateY(${
                              -restSide(i) * turnDeg
                            }deg)`,
                            filter: 'brightness(0.82)',
                          }}
                        >
                          <CardClip width={cardW} />
                          <SubscriptionCard
                            product={product}
                            face="front"
                            size="rail"
                          />
                        </span>

                        {/* Active front face: rotates square-on past 90° */}
                        <span
                          ref={(node) => {
                            frontEls.current[i] = node;
                          }}
                          className="absolute inset-0 block"
                          style={{ opacity: 0 }}
                        >
                          <CardClip width={cardW} />
                          <SubscriptionCard
                            product={product}
                            face="front"
                            size="rail"
                          />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Bottom Caption, Quick Actions & Editorial CTA */}
        <div className="theme-divider flex flex-col gap-5 border-t px-5 pb-7 pt-5 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:pb-8">
          <div
            key={current ? `${current.id}-${focusIndex}` : 'rest'}
            className="rail-caption-in min-h-[60px] flex-1"
            aria-live="polite"
          >
            {current && focusIndex !== null ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="theme-text-primary text-base font-extrabold tracking-tight">
                      {current.name}
                    </p>
                    <span className="theme-chip rounded-full px-2 py-0.5 text-[10px] font-bold">
                      {currentVariant?.delivery_type ?? current.category}
                    </span>
                  </div>
                  <p className="theme-text-secondary mt-0.5 text-sm font-bold tabular-nums">
                    {formatBDT(priceOf(current))}
                    <span className="theme-text-muted font-medium">
                      {current.billing_cycle_label}
                    </span>
                    <span className="theme-text-muted ml-2 text-xs font-medium">
                      · {currentVariant?.label}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(current, focusIndex)}
                    aria-label={`Add ${current.name} to cart`}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-transform duration-150 ease-out active:scale-95 ${
                      isQuickAdded
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30'
                        : 'glass-pill theme-text-primary hover:scale-[1.03]'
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
                  <Link
                    href={`/products/${current.slug}`}
                    prefetch={true}
                    className="brand-cta inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white ring-1 ring-white/25 transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-95"
                  >
                    <span>Open Plan</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : (
              <div>
                <p className="theme-text-primary text-sm font-bold">
                  Curved Subscription Rack
                </p>
                <p className="theme-text-muted mt-0.5 text-xs font-medium">
                  Hover, swipe, or use ← → arrow keys to turn a card forward,
                  then press Enter or click to inspect in 3D.
                </p>
              </div>
            )}
          </div>

          <div className="shrink-0 sm:text-right">
            <p className="theme-text-primary max-w-xs text-sm font-bold leading-snug sm:ml-auto sm:text-base">
              {headline}
            </p>
            <Link
              href={ctaHref}
              prefetch={true}
              className="theme-text-accent group mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider"
            >
              <span>{ctaLabel}</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>

      {stageIndex !== null && items[stageIndex] && (
        <ProductStage
          product={items[stageIndex]}
          index={stageIndex}
          total={items.length}
          getOrigin={getStageOrigin}
          onClosed={() => setStageIndex(null)}
        />
      )}
    </section>
  );
}
