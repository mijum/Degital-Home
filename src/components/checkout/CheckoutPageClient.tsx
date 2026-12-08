'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, Home, LogOut, ShoppingBag, UserCheck } from 'lucide-react';
import {
  CheckoutAuthGate,
  type AuthenticatedCustomer,
} from '@/components/checkout/CheckoutAuthGate';
import { OrderInvoiceCard } from '@/components/checkout/OrderInvoiceCard';
import {
  CartCheckoutForm,
  type CompletedOrderInvoice,
} from '@/components/layout/CartCheckoutForm';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCart } from '@/context/CartContext';
import type { SiteSettings } from '@/types/store';

interface CheckoutPageClientProps {
  siteSettings?: SiteSettings;
}

export function CheckoutPageClient({ siteSettings }: CheckoutPageClientProps) {
  const { items, totalBDT, clearCart } = useCart();
  const [completedInvoice, setCompletedInvoice] =
    useState<CompletedOrderInvoice | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [customerUser, setCustomerUser] =
    useState<AuthenticatedCustomer | null>(null);

  const hasHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; user?: AuthenticatedCustomer | null } | null) => {
        if (!active) return;
        setCustomerUser(data?.authenticated && data.user ? data.user : null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setCustomerUser(null);
        setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setCustomerUser(null);
    window.dispatchEvent(new Event('digital-home-auth-updated'));
  };

  const visibleItems = hasHydrated ? items : [];
  const visibleTotalBDT = hasHydrated ? totalBDT : 0;

  return (
    <div className="checkout-page-shell mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Breadcrumb (hidden in print) */}
      <nav
        aria-label="Breadcrumb"
        className="print-hidden glass-sm mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold"
      >
        <Link
          href="/"
          prefetch={true}
          className="theme-text-secondary inline-flex items-center gap-1 transition hover:text-indigo-500"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Home</span>
        </Link>
        <span className="theme-text-muted">/</span>
        <span className="theme-text-accent font-bold">
          {completedInvoice ? 'Order Invoice' : 'Checkout'}
        </span>
      </nav>

      <GlassCard
        tier="lg"
        className="invoice-print-container rounded-3xl p-5 sm:p-8"
      >
        <div className="relative z-10">
          {completedInvoice ? (
            <OrderInvoiceCard
              invoice={completedInvoice}
              siteSettings={siteSettings}
            />
          ) : !hasHydrated || !authChecked ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="theme-chip mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
                <ShoppingBag className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="theme-text-secondary text-sm font-semibold">
                Loading your checkout details...
              </p>
            </div>
          ) : visibleItems.length === 0 ? (
            <div
              data-testid="empty-checkout-card"
              className="flex flex-col items-center justify-center py-12 text-center"
            >
              <div className="theme-chip mb-4 flex h-14 w-14 items-center justify-center rounded-2xl">
                <ShoppingBag className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1 className="theme-text-primary text-xl font-extrabold tracking-tight">
                Your Cart Is Empty
              </h1>
              <p className="theme-text-muted mt-2 max-w-md text-sm font-medium">
                Add a subscription plan to your cart first, then return here to
                complete your bKash or Nagad payment and receive your invoice.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/products"
                  prefetch={true}
                  className="brand-cta inline-flex min-h-11 items-center gap-2 rounded-full px-6 text-sm font-bold text-white shadow-lg ring-1 ring-white/20 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  <span>Browse All Plans</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/"
                  prefetch={true}
                  className="glass-pill theme-text-primary inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold transition-transform duration-150 active:scale-95"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  <span>Back to Home</span>
                </Link>
              </div>
            </div>
          ) : !customerUser ? (
            <CheckoutAuthGate
              onAuthenticated={(user) => {
                setCustomerUser(user);
                window.dispatchEvent(new Event('digital-home-auth-updated'));
              }}
            />
          ) : (
            <div className="space-y-5">
              <div className="glass-inset flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <UserCheck
                    className="h-4 w-4 text-emerald-500"
                    aria-hidden="true"
                  />
                  <span className="theme-text-secondary font-medium">
                    Signed in as{' '}
                    <strong className="theme-text-primary">
                      {customerUser.fullName}
                    </strong>{' '}
                    ({customerUser.email})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="theme-text-muted inline-flex items-center gap-1 font-bold hover:text-rose-500"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>

              <CartCheckoutForm
                items={visibleItems}
                totalBDT={visibleTotalBDT}
                siteSettings={siteSettings}
                defaultCustomer={customerUser}
                onOrderSuccess={(invoice) => {
                  setCompletedInvoice(invoice);
                  clearCart();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
