'use client';

import React, {
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { useCart } from '@/context/CartContext';
import { formatBDT } from '@/data/products';

const EMPTY_SUBSCRIBE = () => () => {};

/**
 * Centered Water-Bloom Cart modal extracted from FloatingNavbar.
 * Ported from Aura Store (`CartDrawer.tsx` + `cart-water-*` keyframes) using native `<dialog>`.
 */
export function CartDialog() {
  const router = useRouter();
  const {
    items,
    totalItems,
    totalBDT,
    isCartOpen,
    setIsCartOpen,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const skipFocusReturnRef = useRef(false);

  const hasHydrated = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => true,
    () => false
  );

  const visibleItems = hasHydrated ? items : [];
  const visibleTotalItems = hasHydrated ? totalItems : 0;
  const visibleTotalBDT = hasHydrated ? totalBDT : 0;

  const restoreFocus = useCallback(() => {
    if (skipFocusReturnRef.current) {
      skipFocusReturnRef.current = false;
      previousFocusRef.current = null;
      return;
    }

    const trigger = previousFocusRef.current;
    previousFocusRef.current = null;

    if (trigger && trigger.isConnected) {
      trigger.focus({ preventScroll: true });
      return;
    }

    // Fallback if the trigger unmounted (e.g., transient CelebrationToast "View Cart" button)
    const fallbackTarget = document.querySelector<HTMLElement>(
      '[data-cart-animation-target]'
    );
    fallbackTarget?.focus({ preventScroll: true });
  }, []);

  const requestClose = useCallback(
    (skipFocusReturn = false) => {
      skipFocusReturnRef.current = skipFocusReturn;
      const dialog = dialogRef.current;
      if (dialog?.open) {
        dialog.close();
      } else {
        setIsCartOpen(false);
        restoreFocus();
      }
    },
    [restoreFocus, setIsCartOpen]
  );

  const handleNativeClose = useCallback(() => {
    setIsCartOpen(false);
    restoreFocus();
  }, [restoreFocus, setIsCartOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isCartOpen && !dialog.open) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      skipFocusReturnRef.current = false;
      dialog.showModal();
      closeButtonRef.current?.focus({ preventScroll: true });
    } else if (!isCartOpen && dialog.open) {
      dialog.close();
    }
  }, [isCartOpen]);

  // Prevent background body scrolling while the modal is open
  useEffect(() => {
    if (!isCartOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isCartOpen]);

  return (
    <dialog
      ref={dialogRef}
      onClose={handleNativeClose}
      aria-labelledby="cart-dialog-title"
      className="cart-dialog cart-water-overlay fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0"
    >
      {isCartOpen && (
        <>
          {/* Dark blurred backdrop (65% opacity, 520ms fade-in; blur removed in lite mode) */}
          <div
            className="cart-water-backdrop fixed inset-0"
            onClick={() => requestClose(false)}
            aria-hidden="true"
          />

          {/* Three center-origin water ripples staggered 90ms apart (hidden under reduced motion) */}
          <div className="cart-water-ripples" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>

          {/* Centered Water-Bloom modal card */}
          <div className="cart-water-modal glass-lg glass-grain fixed left-1/2 top-1/2 z-10 flex max-h-[85vh] w-[calc(100%-2rem)] max-w-md flex-col overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="theme-divider flex shrink-0 items-center justify-between border-b px-5 pb-4 pt-5">
              <div className="min-w-0 pr-3">
                <h2
                  id="cart-dialog-title"
                  className="theme-text-primary flex items-center gap-2 text-lg font-extrabold"
                >
                  <span>Your Subscription Cart</span>
                  {visibleTotalItems > 0 && (
                    <span className="theme-chip inline-flex items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums">
                      {visibleTotalItems}
                    </span>
                  )}
                </h2>
                <p className="theme-text-muted text-xs font-medium">
                  Instant WhatsApp &amp; Email delivery · bKash / Nagad
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => requestClose(false)}
                aria-label="Close cart"
                className="glass-pill theme-text-secondary flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
              {visibleItems.length === 0 ? (
                <div className="glass-inset flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
                  <div className="theme-chip mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
                    <ShoppingBag className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="theme-text-primary text-sm font-bold">
                    Your cart is empty
                  </p>
                  <p className="theme-text-muted mt-1 text-xs">
                    Tap the bag button on any subscription plan to get started.
                  </p>
                  <Link
                    href="/products"
                    prefetch={true}
                    onClick={() => requestClose(true)}
                    className="brand-cta group mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white ring-1 ring-white/25 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                  >
                    <span>Browse All Plans</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              ) : (
                visibleItems.map((item) => (
                  <div
                    key={item.id}
                    className="glass-inset flex items-center gap-3 rounded-2xl p-3"
                  >
                    <Link
                      href={`/products/${item.slug}`}
                      prefetch={true}
                      onClick={() => requestClose(true)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl"
                    >
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${item.brand_gradient} text-white shadow-md`}
                      >
                        <BrandIcon
                          iconKey={item.icon_key}
                          iconUrl={item.icon_url}
                          className="h-5 w-5"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="theme-text-primary truncate text-sm font-bold hover:underline">
                          {item.product_name}
                        </p>
                        <p className="theme-text-muted truncate text-xs font-medium">
                          {item.variant_label}
                        </p>
                        <p className="theme-text-accent mt-0.5 text-xs font-extrabold tabular-nums">
                          {formatBDT(item.price_bdt * item.quantity)}
                        </p>
                      </div>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.id, item.quantity - 1)
                        }
                        aria-label={`Decrease quantity of ${item.product_name}`}
                        className="glass-pill theme-text-primary flex h-7 w-7 items-center justify-center rounded-full shadow-sm transition-transform duration-150 active:scale-90"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="theme-text-primary w-5 text-center text-xs font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.id, item.quantity + 1)
                        }
                        aria-label={`Increase quantity of ${item.product_name}`}
                        className="glass-pill theme-text-primary flex h-7 w-7 items-center justify-center rounded-full shadow-sm transition-transform duration-150 active:scale-90"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.product_name} from cart`}
                        className="ml-1 flex h-7 w-7 items-center justify-center rounded-full text-rose-500 transition-all duration-150 hover:bg-rose-500/10 active:scale-90"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            {visibleItems.length > 0 && (
              <div className="theme-divider shrink-0 border-t px-5 pb-5 pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="theme-text-secondary text-sm font-semibold">
                    Total Payable (BDT)
                  </span>
                  <span className="theme-text-primary text-xl font-extrabold tabular-nums">
                    {formatBDT(visibleTotalBDT)}
                  </span>
                </div>
                <div className="theme-text-emerald mb-3 flex items-center justify-between rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold ring-1 ring-emerald-500/30">
                  <span>bKash &amp; Nagad Send Money</span>
                  <span>0% Extra Fee</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={clearCart}
                    className="glass-pill theme-text-secondary rounded-full px-4 py-2.5 text-xs font-bold transition-transform duration-150 active:scale-95"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      requestClose(true);
                      router.push('/checkout');
                    }}
                    className="brand-cta group flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold text-white ring-1 ring-white/25 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                  >
                    <span>Proceed to Checkout</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
