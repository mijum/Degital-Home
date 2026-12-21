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
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  RotateCw,
  ShoppingBag,
  X,
} from 'lucide-react';
import { BagCount } from '@/components/showcase/BagCount';
import { CardClip } from '@/components/showcase/RailParts';
import { SubscriptionCard } from '@/components/showcase/SubscriptionCard';
import {
  clamp,
  pad2,
  prefersReducedMotion,
} from '@/components/showcase/showcaseUtils';
import { useCart } from '@/context/CartContext';
import { useCartAnimation } from '@/context/CartAnimationContext';
import { formatBDT, getDefaultVariant } from '@/data/products';
import type { Product } from '@/types/store';

/*
 * Verbatim Aura Store ProductStage physics & timing constants (commit a3efdf67289fed6986fb6006a3aafe40885837f4).
 */
const DEG_PER_PX = 0.6;
const SETTLE_TAU = 0.14;
const SETTLE_SNAP_DEG = 0.5;
const OPEN_MS = 560;
const CLOSE_MS = 440;
const CARD_ASPECT = 104 / 134; // portrait physical gift-card aspect matching CurvedCardRail

type Face = 'front' | 'back';
const faceOf = (angle: number): Face =>
  ((Math.round(angle / 180) % 2) + 2) % 2 === 0 ? 'front' : 'back';

interface StageLayout {
  boxW: number;
  boxH: number;
  left: number;
  top: number;
  mobile: boolean;
}

/** Where the card hangs: centred at a third of viewport width on desktop, upper centre on phones. */
function computeLayout(aspect: number): StageLayout {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const mobile = vw < 768;
  const maxH = mobile ? vh * 0.34 : Math.min(vh * 0.48, 480);
  const maxW = mobile ? Math.min(vw * 0.56, 230) : Math.min(vw * 0.3, 370);
  let boxH = maxH;
  let boxW = boxH * aspect;
  if (boxW > maxW) {
    boxW = maxW;
    boxH = boxW / aspect;
  }
  const cx = mobile ? vw / 2 : vw * 0.33;
  const top = mobile
    ? Math.max(76, vh * 0.11)
    : vh * 0.5 - boxH * 0.5 + vh * 0.03;
  return { boxW, boxH, left: cx - boxW / 2, top, mobile };
}

export interface ProductStageProps {
  product: Product;
  /** Position on the rail it came from, shown as "04 / 13". */
  index: number;
  total: number;
  /** Live DOMRect of the origin card on the rail so FLIP open/close flights track accurately. */
  getOrigin: () => DOMRect | null | undefined;
  /** Invoked once the closing flight (or reduced-motion fade) has finished. */
  onClosed: () => void;
}

/**
 * Full-screen Card Product View (`ProductStage`), ported from Aura Store's `ProductStage.tsx`.
 * Lifts the physical subscription card off the Curved Card Rail via WAAPI FLIP, hangs it from
 * a 1px wire with 3D front/back drag-to-spin physics, provides real plan variant selection +
 * CartAnimationContext fly-to-cart landing in `BagCount`, and returns home via FLIP on close.
 */
export function ProductStage({
  product,
  index,
  total,
  getOrigin,
  onClosed,
}: ProductStageProps) {
  const { setIsCartOpen } = useCart();
  const { animateAddToCart } = useCartAnimation();
  const titleId = useId();

  const defaultVariant = useMemo(() => getDefaultVariant(product), [product]);
  const [layout, setLayout] = useState<StageLayout>(() =>
    computeLayout(CARD_ASPECT)
  );
  const [face, setFace] = useState<Face>('front');
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    defaultVariant?.id ?? ''
  );
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hint, setHint] = useState(true);

  const selectedVariant = useMemo(
    () =>
      product.variants.find((v) => v.id === selectedVariantId) ??
      defaultVariant,
    [product.variants, selectedVariantId, defaultVariant]
  );

  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const layoutRef = useRef(layout);

  const closingRef = useRef(false);
  const reducedRef = useRef(false);
  const spinRefState = useRef({ x: 0, v: 0 });
  const spinTargetRef = useRef(0);
  const rafRef = useRef(0);
  const lastTickRef = useRef(0);
  const isMountedRef = useRef(true);
  const addedTimerRef = useRef<number | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const skipFocusRestoreRef = useRef(false);
  const dragRef = useRef<{
    id: number;
    x0: number;
    a0: number;
    lastX: number;
    lastT: number;
    moved: number;
    onPiece: boolean;
  } | null>(null);

  useLayoutEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  const setRafFlag = useCallback((active: boolean) => {
    rootRef.current?.setAttribute(
      'data-stage-raf-active',
      active ? 'true' : 'false'
    );
  }, []);

  const applySpin = useCallback(() => {
    if (spinRef.current) {
      spinRef.current.style.transform = `rotateY(${spinRefState.current.x.toFixed(
        2
      )}deg)`;
    }
  }, []);

  const stopSpin = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setRafFlag(false);
  }, [setRafFlag]);

  const runSpin = useCallback(() => {
    if (rafRef.current || document.hidden) return;
    lastTickRef.current = performance.now();
    setRafFlag(true);
    const tick = (now: number) => {
      if (document.hidden) {
        rafRef.current = 0;
        setRafFlag(false);
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTickRef.current) / 1000));
      lastTickRef.current = now;
      const target = spinTargetRef.current;
      spinRefState.current.x =
        target + (spinRefState.current.x - target) * Math.exp(-dt / SETTLE_TAU);
      if (Math.abs(spinRefState.current.x - target) < SETTLE_SNAP_DEG) {
        spinRefState.current = { x: target, v: 0 };
        applySpin();
        rafRef.current = 0;
        setRafFlag(false);
        setFace(faceOf(spinTargetRef.current));
        return;
      }
      applySpin();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [applySpin, setRafFlag]);

  const settleTo = useCallback(
    (target: number) => {
      spinTargetRef.current = target;
      spinRefState.current.v = 0;
      if (reducedRef.current || document.hidden) {
        stopSpin();
        spinRefState.current = { x: target, v: 0 };
        applySpin();
        setFace(faceOf(target));
        return;
      }
      runSpin();
    },
    [applySpin, runSpin, stopSpin]
  );

  const turnTo = useCallback(
    (want: Face) => {
      const base = want === 'front' ? 0 : 180;
      settleTo(base + Math.round((spinRefState.current.x - base) / 360) * 360);
    },
    [settleTo]
  );

  const finishClose = useCallback(() => {
    stopSpin();
    const trigger = previousFocusRef.current;
    const skipRestore = skipFocusRestoreRef.current;
    onClosed();
    if (!skipRestore && trigger && trigger.isConnected) {
      window.requestAnimationFrame(() => {
        if (trigger.isConnected) {
          trigger.focus({ preventScroll: true });
        }
      });
    }
  }, [onClosed, stopSpin]);

  // ---- Open: FLIP flight out of the rail -------------------------------------------------------
  useLayoutEffect(() => {
    reducedRef.current = prefersReducedMotion();
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const fly = flyRef.current;
    const backdrop = backdropRef.current;
    const panel = panelRef.current;
    if (!fly || !backdrop || !panel) return;

    const anims: Animation[] = [];
    const origin = getOrigin();
    const { boxW, boxH, left, top } = layoutRef.current;
    const originOnScreen =
      Boolean(origin) &&
      origin!.height > 0 &&
      origin!.bottom > 0 &&
      origin!.top < window.innerHeight;

    if (origin && originOnScreen && !reducedRef.current) {
      const s = origin.height / boxH;
      const dx = origin.left + origin.width / 2 - (left + boxW / 2);
      const dy = origin.top - top;
      anims.push(
        fly.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
            { transform: 'none' },
          ],
          {
            duration: OPEN_MS,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards',
          }
        )
      );
    } else {
      anims.push(
        fly.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 220,
          easing: 'ease-out',
          fill: 'backwards',
        })
      );
    }

    anims.push(
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 240,
        easing: 'ease-out',
        fill: 'backwards',
      })
    );
    anims.push(
      panel.animate(
        [
          { opacity: 0, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: 320,
          delay: reducedRef.current ? 0 : 170,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards',
        }
      )
    );

    closeRef.current?.focus({ preventScroll: true });
    return () => anims.forEach((a) => a.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Close: turn back to front & FLIP return home --------------------------------------------
  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    dragRef.current = null;
    setDragging(false);

    const root = rootRef.current;
    const fly = flyRef.current;
    const backdrop = backdropRef.current;
    const panel = panelRef.current;
    if (!root || !fly || !backdrop || !panel) {
      finishClose();
      return;
    }

    const origin = getOrigin();
    const originVisible =
      Boolean(origin) &&
      origin!.height > 0 &&
      origin!.bottom > 0 &&
      origin!.top < window.innerHeight;

    if (reducedRef.current || !origin || !originVisible) {
      stopSpin();
      const fadeAnim = root.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 180,
        fill: 'forwards',
      });
      fadeAnim.onfinish = () => finishClose();
      fadeAnim.oncancel = () => finishClose();
      return;
    }

    stopSpin();
    settleTo(Math.round(spinRefState.current.x / 360) * 360);

    const { boxW, boxH, left, top } = layoutRef.current;
    const s = origin.height / boxH;
    const dx = origin.left + origin.width / 2 - (left + boxW / 2);
    const dy = origin.top - top;

    const from = {
      fly: getComputedStyle(fly).transform,
      backdrop: getComputedStyle(backdrop).opacity,
      panel: getComputedStyle(panel).opacity,
    };
    [fly, backdrop, panel].forEach((el) =>
      el.getAnimations().forEach((a) => a.cancel())
    );
    panel.animate([{ opacity: from.panel }, { opacity: 0 }], {
      duration: 140,
      easing: 'ease-in',
      fill: 'forwards',
    });
    backdrop.animate([{ opacity: from.backdrop }, { opacity: 0 }], {
      duration: 280,
      delay: 40,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
    const returnAnim = fly.animate(
      [
        { transform: from.fly === 'none' ? 'none' : from.fly },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
      ],
      {
        duration: CLOSE_MS,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
        fill: 'forwards',
      }
    );
    returnAnim.onfinish = () => finishClose();
    returnAnim.oncancel = () => finishClose();
  }, [finishClose, getOrigin, settleTo, stopSpin]);

  // ---- Page plumbing: scroll lock, resize, visibility pause, unmount cleanup -------------------
  useEffect(() => {
    isMountedRef.current = true;
    const html = document.documentElement;
    const gutter = window.innerWidth - html.clientWidth;
    const prevOverflow = html.style.overflow;
    const prevPadding = document.body.style.paddingRight;
    html.style.overflow = 'hidden';
    if (gutter > 0) document.body.style.paddingRight = `${gutter}px`;

    const onResize = () => setLayout(computeLayout(CARD_ASPECT));
    const onVisibility = () => {
      if (document.hidden) {
        stopSpin();
      } else if (
        !closingRef.current &&
        Math.abs(spinRefState.current.x - spinTargetRef.current) >=
          SETTLE_SNAP_DEG
      ) {
        runSpin();
      }
    };

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Let native top-layer <dialog> (e.g., CartDialog) handle Escape first when open.
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      close();
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onWindowKeyDown);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      isMountedRef.current = false;
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
      html.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPadding;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onWindowKeyDown);
      document.removeEventListener('visibilitychange', onVisibility);
      stopSpin();
    };
  }, [close, runSpin, stopSpin]);

  // ---- Keyboard: Escape, ArrowLeft/ArrowRight spin, Tab focus trap -----------------------------
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setHint(false);
      settleTo(
        Math.round(spinTargetRef.current / 180) * 180 +
          (e.key === 'ArrowRight' ? 180 : -180)
      );
    } else if (e.key === 'Tab') {
      const focusable = rootRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  // ---- Pointer drag-to-spin (exact 0.6°/px + velocity projection) ------------------------------
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || closingRef.current) return;
    stopSpin();
    spinRefState.current.v = 0;
    dragRef.current = {
      id: e.pointerId,
      x0: e.clientX,
      a0: spinRefState.current.x,
      lastX: e.clientX,
      lastT: performance.now(),
      moved: 0,
      onPiece: Boolean((e.target as HTMLElement).closest('[data-stage-piece]')),
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Drag still works without capture if pointer already released
    }
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT) / 1000;
    const instant = ((e.clientX - d.lastX) * DEG_PER_PX) / dt;
    spinRefState.current.v = spinRefState.current.v * 0.55 + instant * 0.45;
    spinRefState.current.x = d.a0 + (e.clientX - d.x0) * DEG_PER_PX;
    d.lastX = e.clientX;
    d.lastT = now;
    d.moved = Math.max(d.moved, Math.abs(e.clientX - d.x0));
    if (d.moved > 4) setHint(false);
    applySpin();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (d.moved < 4) {
      if (!d.onPiece) close();
      else settleTo(Math.round(spinRefState.current.x / 180) * 180);
      return;
    }
    const velocity =
      performance.now() - d.lastT > 90
        ? 0
        : clamp(spinRefState.current.v, -1600, 1600);
    settleTo(Math.round((spinRefState.current.x + velocity * 0.16) / 180) * 180);
  };

  // ---- Add to Cart strictly via CartAnimationContext (lands in stage BagCount) -----------------
  const handleAdd = async () => {
    if (adding || !selectedVariant) return;
    setAdding(true);
    const ok = await animateAddToCart({
      product,
      variant: selectedVariant,
      sourceElement: spinRef.current,
    });
    if (!isMountedRef.current) return;
    setAdding(false);
    if (ok) {
      setAdded(true);
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
      addedTimerRef.current = window.setTimeout(() => {
        if (isMountedRef.current) setAdded(false);
      }, 1500);
    }
  };

  if (typeof document === 'undefined') return null;

  const { boxW, boxH, left, top, mobile } = layout;
  const isLowStock = product.stock_status === 'low_stock';
  const neck = Math.max(8, boxW * 0.075);

  return createPortal(
    <div
      ref={rootRef}
      data-testid="product-stage"
      data-stage-raf-active="false"
      className="fixed inset-0 z-[45] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
    >
      {/* Theme-adaptive frosted backdrop (88% opacity, 22px blur; blur removed in lite mode) */}
      <div
        ref={backdropRef}
        className="stage-backdrop absolute inset-0"
        onClick={close}
        aria-hidden="true"
      />

      {/* Drag-to-spin surface */}
      <div
        data-testid="stage-drag-surface"
        className={`absolute inset-y-0 left-0 touch-none select-none ${
          mobile ? 'right-0 bottom-[46%]' : 'w-[54vw]'
        } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          ref={flyRef}
          data-stage-piece
          className="absolute will-change-transform"
          style={{
            left,
            top,
            width: boxW,
            height: boxH,
            transformOrigin: '50% 0',
          }}
        >
          {/* 1px hanging wire running up off the top of the screen */}
          <div
            aria-hidden="true"
            className="stage-wire absolute left-1/2 w-px -translate-x-1/2"
            style={{
              bottom: `calc(100% + ${neck}px)`,
              height: '140vh',
            }}
          />
          <CardClip width={boxW} />

          {/* 2600px perspective 3D container with distinct backface-hidden Front & Back faces */}
          <div className="absolute inset-0" style={{ perspective: 2600 }}>
            <div
              ref={spinRef}
              data-testid="stage-spin-card"
              data-stage-face={face}
              className="absolute inset-0"
              style={{
                transformStyle: 'preserve-3d',
                transformOrigin: '50% 50%',
              }}
            >
              <div
                className="absolute inset-0"
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                }}
              >
                <SubscriptionCard
                  product={product}
                  face="front"
                  size="stage"
                  showSlot={true}
                />
              </div>
              <div
                className="absolute inset-0"
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                }}
              >
                <SubscriptionCard
                  product={product}
                  face="back"
                  size="stage"
                  showSlot={true}
                />
              </div>
            </div>
          </div>
        </div>

        <p
          aria-hidden="true"
          className={`theme-text-muted pointer-events-none absolute flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap text-xs font-semibold transition-opacity duration-500 ${
            hint ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ left: left + boxW / 2, top: top + boxH + 18 }}
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Drag or press ← → to spin</span>
        </p>
      </div>

      {/* Info & Variant Panel */}
      <div
        className={
          mobile
            ? 'custom-scrollbar absolute inset-x-0 bottom-0 max-h-[48%] overflow-y-auto overscroll-contain px-5 pb-7 pt-2'
            : 'custom-scrollbar absolute left-[56vw] top-1/2 max-h-[82vh] w-[clamp(300px,32vw,440px)] -translate-y-1/2 overflow-y-auto overscroll-contain pr-1'
        }
      >
        <div
          ref={panelRef}
          className="glass-lg glass-grain rounded-3xl p-5 shadow-2xl sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="theme-text-muted text-[11px] font-bold tabular-nums tracking-[0.2em]">
              {pad2(index + 1)} / {pad2(total)}
            </p>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isLowStock
                  ? 'bg-amber-500/15 text-amber-500 ring-1 ring-amber-500/30'
                  : 'theme-text-emerald bg-emerald-500/15 ring-1 ring-emerald-500/30'
              }`}
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {isLowStock ? 'Low Stock' : 'Verified In Stock'}
            </span>
          </div>

          <h2
            id={titleId}
            className="theme-text-primary mt-2 text-2xl font-extrabold tracking-tight sm:text-[26px]"
          >
            {product.name}
          </h2>

          {selectedVariant && (
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
              <span className="theme-text-primary text-xl font-extrabold tabular-nums">
                {formatBDT(selectedVariant.price_bdt)}
              </span>
              {selectedVariant.original_price_bdt !== undefined &&
                selectedVariant.original_price_bdt >
                  selectedVariant.price_bdt && (
                  <s className="theme-text-muted text-sm font-semibold tabular-nums">
                    {formatBDT(selectedVariant.original_price_bdt)}
                  </s>
                )}
              <span className="theme-chip rounded-full px-2 py-0.5 text-[10px] font-bold">
                {selectedVariant.delivery_type}
              </span>
            </div>
          )}

          {/* Front / Back Keyboard & Click Flip Controls */}
          <div
            className="mt-4 flex items-center gap-2"
            role="group"
            aria-label="Card side"
          >
            {(['front', 'back'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => {
                  setHint(false);
                  turnTo(side);
                }}
                aria-pressed={face === side}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition-colors ${
                  face === side
                    ? 'brand-cta text-white ring-1 ring-white/25'
                    : 'glass-pill theme-text-secondary hover:opacity-90'
                }`}
              >
                {side} Face
              </button>
            ))}
          </div>

          {/* Real Plan Variants Selector */}
          <p className="theme-text-muted mt-5 text-[11px] font-bold uppercase tracking-[0.18em]">
            Choose Plan Variant
          </p>
          <div
            className="mt-2 grid gap-2"
            role="radiogroup"
            aria-label="Subscription plan variant"
          >
            {product.variants.map((variant) => {
              const active = selectedVariant?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedVariantId(variant.id)}
                  className={`flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left transition-all duration-150 ${
                    active
                      ? 'theme-chip ring-2 ring-[var(--brand-primary,#4f46e5)]'
                      : 'glass-inset theme-text-primary hover:opacity-90'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="theme-text-primary truncate text-xs font-bold sm:text-sm">
                      {variant.label}
                    </p>
                    <p className="theme-text-muted text-[11px] font-medium">
                      {variant.delivery_type}
                      {variant.badge ? ` · ${variant.badge}` : ''}
                    </p>
                  </div>
                  <span className="theme-text-primary shrink-0 text-sm font-extrabold tabular-nums">
                    {formatBDT(variant.price_bdt)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Add to Cart via CartAnimationContext */}
          <button
            type="button"
            onClick={handleAdd}
            disabled={adding || !selectedVariant}
            className={`mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-bold text-white ring-1 ring-white/25 transition-transform duration-150 ease-out active:scale-[0.98] disabled:cursor-not-allowed ${
              added
                ? 'bg-emerald-600 shadow-lg shadow-emerald-500/30'
                : 'brand-cta hover:-translate-y-0.5'
            }`}
          >
            {added ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Added to Cart</span>
              </>
            ) : (
              <>
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span>
                  Add to Cart
                  {selectedVariant
                    ? ` · ${formatBDT(selectedVariant.price_bdt)}`
                    : ''}
                </span>
              </>
            )}
          </button>

          {/* Footer link to full PDP */}
          <div className="theme-divider mt-5 flex items-center justify-between gap-3 border-t pt-4 text-xs">
            <span className="theme-text-muted truncate font-medium">
              Instant bKash / Nagad delivery
            </span>
            <Link
              href={`/products/${product.slug}`}
              prefetch={true}
              onClick={() => {
                skipFocusRestoreRef.current = true;
                stopSpin();
                onClosed();
              }}
              className="theme-text-accent group inline-flex shrink-0 items-center gap-1 font-extrabold underline-offset-4 hover:underline"
            >
              <span>Full Plan Page</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>

      {/* Top-right BagCount (Fly-to-cart target inside full-screen stage) & Close button */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-7 sm:top-6">
        <BagCount onClick={() => setIsCartOpen(true)} />
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label="Close product stage"
          className="glass-pill theme-text-primary inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-transform duration-150 active:scale-95"
        >
          <span>Close</span>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>,
    document.body
  );
}
