'use client';

import React, { useEffect, useRef, useState } from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { CheckCircle2, ShoppingBag, Sparkles, X } from 'lucide-react';
import { useSupportsPopover } from '@/components/ui/useSupportsPopover';
import { useCart } from '@/context/CartContext';
import { formatBDT } from '@/data/products';

export function CelebrationToast() {
  const { celebration, dismissCelebration, isCartOpen, setIsCartOpen } =
    useCart();
  const shouldReduceMotion = useReducedMotion();
  const supportsPopover = useSupportsPopover();
  const toastRef = useRef<HTMLDivElement | null>(null);
  const lastFiredIdRef = useRef<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!celebration || celebration.id === lastFiredIdRef.current) return;
    lastFiredIdRef.current = celebration.id;

    if (
      shouldReduceMotion ||
      (typeof document !== 'undefined' &&
        document.documentElement.dataset.perf === 'lite')
    ) {
      return;
    }

    let cancelled = false;
    import('canvas-confetti')
      .then(({ default: confetti }) => {
        if (cancelled) return;
        confetti({
          particleCount: 48,
          spread: 64,
          origin: { x: 0.85, y: 0.85 },
          colors: ['#4F46E5', '#10B981', '#8B5CF6', '#38BDF8', '#F59E0B'],
          scalar: 0.9,
          ticks: 150,
          disableForReducedMotion: true,
        });
      })
      .catch(() => {
        // Ignore confetti errors in headless/non-canvas environments
      });

    return () => {
      cancelled = true;
    };
  }, [celebration, shouldReduceMotion]);

  useEffect(() => {
    if (isCartOpen && celebration) {
      dismissCelebration();
    }
  }, [isCartOpen, celebration, dismissCelebration]);

  useEffect(() => {
    if (!celebration || isPaused) return;
    const timer = window.setTimeout(() => {
      dismissCelebration();
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [celebration, isPaused, dismissCelebration]);

  const showToast = Boolean(celebration && !isCartOpen);

  useEffect(() => {
    if (!supportsPopover || !showToast) return;
    const el = toastRef.current;
    if (!el || typeof el.showPopover !== 'function') return;
    try {
      if (!el.matches(':popover-open')) {
        el.showPopover();
      }
    } catch {
      // Fallback gracefully if top-layer promotion is unavailable
    }
  }, [supportsPopover, showToast, celebration?.id]);

  return (
    <div role="region" aria-label="Notifications">
      <p className="visually-hidden">Screen reader cart notifications</p>
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {celebration
          ? `Added ${celebration.productName} (${celebration.variantLabel}) for ${formatBDT(celebration.priceBDT)} to cart.`
          : ''}
      </div>

      {showToast && celebration && (
        <div
          ref={toastRef}
          id="cart-celebration-toast"
          {...(supportsPopover ? { popover: 'manual' } : {})}
          className={
            supportsPopover
              ? 'toast-popover pointer-events-none fixed z-40'
              : 'pointer-events-none fixed bottom-5 right-4 z-40 m-0 border-0 bg-transparent p-0 sm:right-6'
          }
        >
          <m.div
            key={celebration.id}
            initial={
              shouldReduceMotion
                ? false
                : { opacity: 0, y: 16, scale: 0.96 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onFocusCapture={() => setIsPaused(true)}
            onBlurCapture={() => setIsPaused(false)}
            className="pointer-events-auto glass-card w-[min(92vw,375px)] rounded-2xl p-4 shadow-[0_24px_48px_-12px_rgba(79,70,229,0.28)] ring-1 ring-indigo-500/25"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-md shadow-emerald-500/25">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="theme-text-primary text-sm font-bold">
                    Added to Cart! 🎉
                  </span>
                  <Sparkles
                    className="theme-text-accent h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                </div>
                <p className="theme-text-secondary mt-0.5 truncate text-xs font-semibold">
                  {celebration.productName} · {celebration.variantLabel}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30">
                    {formatBDT(celebration.priceBDT)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      dismissCelebration();
                      setIsCartOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white shadow-sm transition-transform duration-150 hover:bg-indigo-700 active:scale-95"
                  >
                    <ShoppingBag className="h-3 w-3" aria-hidden="true" />
                    View Cart ({celebration.totalItems})
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={dismissCelebration}
                aria-label="Dismiss notification"
                className="glass-pill theme-text-secondary flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-95"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </m.div>
        </div>
      )}
    </div>
  );
}
