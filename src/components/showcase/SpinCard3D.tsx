'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { SubscriptionCard } from '@/components/showcase/SubscriptionCard';
import {
  clamp,
  prefersReducedMotion,
} from '@/components/showcase/showcaseUtils';
import type { Product } from '@/types/store';

/* Verbatim Aura Store ProductStage spin constants */
const DEG_PER_PX = 0.6;
const SETTLE_TAU = 0.14;
const SETTLE_SNAP_DEG = 0.5;

type Face = 'front' | 'back';
const faceOf = (angle: number): Face =>
  ((Math.round(angle / 180) % 2) + 2) % 2 === 0 ? 'front' : 'back';

export interface SpinCard3DProps {
  product: Product;
  /** Forwarded ref to the card visual element so Fly-to-cart can launch from it cleanly. */
  cardRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
}

/**
 * Reusable inline 3D front/back drag-to-spin SubscriptionCard for the Product Detail Page.
 * Uses the exact Aura Store `ProductStage` spin physics (0.6°/px drag, τ=0.14s settle, 2600px
 * perspective, single rAF cancelling on settle/unmount/document.hidden, keyboard ←/→ + Front/Back tabs).
 */
export function SpinCard3D({ product, cardRef, className = '' }: SpinCard3DProps) {
  const [face, setFace] = useState<Face>('front');
  const [dragging, setDragging] = useState(false);

  const spinRef = useRef<HTMLDivElement>(null);
  const spinState = useRef({ x: 0, v: 0 });
  const spinTarget = useRef(0);
  const rafRef = useRef(0);
  const lastTickRef = useRef(0);
  const dragRef = useRef<{
    id: number;
    x0: number;
    a0: number;
    lastX: number;
    lastT: number;
    moved: number;
  } | null>(null);

  const applySpin = useCallback(() => {
    if (spinRef.current) {
      spinRef.current.style.transform = `rotateY(${spinState.current.x.toFixed(
        2
      )}deg)`;
    }
  }, []);

  const stopSpin = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const runSpin = useCallback(() => {
    if (rafRef.current || document.hidden) return;
    lastTickRef.current = performance.now();
    const tick = (now: number) => {
      if (document.hidden) {
        rafRef.current = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTickRef.current) / 1000));
      lastTickRef.current = now;
      const target = spinTarget.current;
      spinState.current.x =
        target + (spinState.current.x - target) * Math.exp(-dt / SETTLE_TAU);
      if (Math.abs(spinState.current.x - target) < SETTLE_SNAP_DEG) {
        spinState.current = { x: target, v: 0 };
        applySpin();
        rafRef.current = 0;
        setFace(faceOf(spinTarget.current));
        return;
      }
      applySpin();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [applySpin]);

  const settleTo = useCallback(
    (target: number) => {
      spinTarget.current = target;
      spinState.current.v = 0;
      if (prefersReducedMotion() || document.hidden) {
        stopSpin();
        spinState.current = { x: target, v: 0 };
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
      settleTo(base + Math.round((spinState.current.x - base) / 360) * 360);
    },
    [settleTo]
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopSpin();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopSpin();
    };
  }, [stopSpin]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    stopSpin();
    spinState.current.v = 0;
    dragRef.current = {
      id: e.pointerId,
      x0: e.clientX,
      a0: spinState.current.x,
      lastX: e.clientX,
      lastT: performance.now(),
      moved: 0,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT) / 1000;
    const instant = ((e.clientX - d.lastX) * DEG_PER_PX) / dt;
    spinState.current.v = spinState.current.v * 0.55 + instant * 0.45;
    spinState.current.x = d.a0 + (e.clientX - d.x0) * DEG_PER_PX;
    d.lastX = e.clientX;
    d.lastT = now;
    d.moved = Math.max(d.moved, Math.abs(e.clientX - d.x0));
    applySpin();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (d.moved < 4) {
      turnTo(face === 'front' ? 'back' : 'front');
      return;
    }
    const velocity =
      performance.now() - d.lastT > 90
        ? 0
        : clamp(spinState.current.v, -1600, 1600);
    settleTo(Math.round((spinState.current.x + velocity * 0.16) / 180) * 180);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      settleTo(
        Math.round(spinTarget.current / 180) * 180 +
          (e.key === 'ArrowRight' ? 180 : -180)
      );
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      turnTo(face === 'front' ? 'back' : 'front');
    }
  };

  return (
    <div className={`flex w-full flex-col items-center ${className}`}>
      <div
        ref={cardRef}
        tabIndex={0}
        role="group"
        aria-label={`Interactive 3D ${product.name} subscription card, showing ${face} face. Drag or press Left and Right arrow keys to flip.`}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ perspective: 2600, touchAction: 'pan-y' }}
        className={`relative mx-auto aspect-[104/134] w-[min(248px,74vw)] select-none rounded-[22px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)] focus-visible:ring-offset-4 ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div
          ref={spinRef}
          data-pdp-spin-face={face}
          className="relative h-full w-full"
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
              showSlot={false}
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
              showSlot={false}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <div
          className="glass-inset inline-flex items-center rounded-full p-0.5"
          role="group"
          aria-label="Flip 3D subscription card"
        >
          {(['front', 'back'] as const).map((side) => (
            <button
              key={side}
              type="button"
              onClick={() => turnTo(side)}
              aria-pressed={face === side}
              className={`rounded-full px-3 py-1 text-[11px] font-bold capitalize transition-colors ${
                face === side
                  ? 'brand-cta text-white'
                  : 'theme-text-secondary hover:opacity-90'
              }`}
            >
              {side}
            </button>
          ))}
        </div>
        <span className="theme-text-muted inline-flex items-center gap-1 text-[11px] font-semibold">
          <RotateCw className="h-3 w-3" aria-hidden="true" />
          <span>Drag or click to flip</span>
        </span>
      </div>
    </div>
  );
}
