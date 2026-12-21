'use client';

import React, { useSyncExternalStore } from 'react';
import { ShoppingBag } from 'lucide-react';
import { useCart } from '@/context/CartContext';

const EMPTY_SUBSCRIBE = () => () => {};

/**
 * The bag and its count, for full-screen views that cover the navbar's bag. It is a landing spot
 * for the add-to-cart animation, so the piece is seen to drop into the bag and the count to go up.
 */
export function BagCount({
  onClick,
  className = '',
}: {
  onClick?: () => void;
  className?: string;
}) {
  const { totalItems } = useCart();
  const hasHydrated = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false
  );
  const visibleTotalItems = hasHydrated ? totalItems : 0;

  const content = (
    <>
      <ShoppingBag className="h-4 w-4 stroke-[1.9]" aria-hidden="true" />
      <span
        data-cart-badge
        className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums ${
          visibleTotalItems > 0
            ? 'brand-cta cart-badge-enter text-white'
            : 'theme-chip theme-text-primary'
        }`}
      >
        {visibleTotalItems}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        data-cart-animation-target
        aria-label={`Open shopping bag, ${visibleTotalItems} items`}
        className={`glass-pill theme-text-primary relative inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-transform duration-150 active:scale-95 ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      data-cart-animation-target
      role="status"
      aria-label={`Shopping bag, ${visibleTotalItems} items`}
      className={`glass-pill theme-text-primary relative inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${className}`}
    >
      {content}
    </span>
  );
}
