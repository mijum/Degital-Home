'use client';

import React, {
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Menu,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SpotlightCommandPalette } from '@/components/layout/SpotlightCommandPalette';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useCart } from '@/context/CartContext';
import { formatBDT } from '@/data/products';

const NAV_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'Products', href: '/products' },
  { label: 'Why Us', href: '/#why-us' },
  { label: 'Reviews', href: '/#reviews' },
];

function isNavLinkActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  if (href === '/products') return pathname.startsWith('/products');
  return false;
}

function DesktopNavLinks() {
  const pathname = usePathname();
  return (
    <ul className="hidden items-center gap-1 lg:flex">
      {NAV_LINKS.map((link) => {
        const active = isNavLinkActive(pathname, link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className={`relative inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                active
                  ? 'theme-text-accent'
                  : 'theme-text-secondary hover:bg-indigo-500/10 hover:text-indigo-500'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="navbar-active-pill"
                  transition={{
                    type: 'spring',
                    stiffness: 400,
                    damping: 32,
                  }}
                  className="theme-chip pointer-events-none absolute inset-0 -z-10 rounded-full ring-1 ring-indigo-500/30"
                />
              )}
              <span>{link.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function MobileNavLinks({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="grid gap-1.5">
      {NAV_LINKS.map((link) => {
        const active = isNavLinkActive(pathname, link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-between rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'glass-inset theme-text-primary hover:opacity-90'
              }`}
            >
              <span>{link.label}</span>
              <ArrowRight className="h-4 w-4 opacity-70" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NavLinksFallback({ variant }: { variant: 'desktop' | 'mobile' }) {
  if (variant === 'desktop') {
    return (
      <ul className="hidden items-center gap-1 lg:flex">
        {NAV_LINKS.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="theme-text-secondary inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid gap-1.5">
      {NAV_LINKS.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="glass-inset theme-text-primary flex items-center justify-between rounded-2xl px-4 py-2.5 text-sm font-semibold transition"
          >
            <span>{link.label}</span>
            <ArrowRight className="h-4 w-4 opacity-70" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function FloatingNavbar() {
  const router = useRouter();
  const searchInputId = useId();
  const mobileMenuId = useId();
  const shouldReduceMotion = useReducedMotion();
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);

  const {
    items,
    totalItems,
    totalBDT,
    badgePulseKey,
    searchQuery,
    setSearchQuery,
    isCartOpen,
    setIsCartOpen,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const mobilePopoverRef = useRef<HTMLDivElement>(null);
  const hasHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const visibleTotalItems = hasHydrated ? totalItems : 0;
  const visibleItems = hasHydrated ? items : [];
  const visibleTotalBDT = hasHydrated ? totalBDT : 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isCartOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isCartOpen && dialog.open) {
      dialog.close();
    }
  }, [isCartOpen]);

  // Global Ctrl+K / Cmd+K shortcut for Spotlight Command Palette
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      window.location.pathname !== '/' &&
      !window.location.pathname.startsWith('/products')
    ) {
      router.push('/products');
      return;
    }
    const target =
      document.getElementById('catalog-grid') ??
      document.getElementById('popular-plans');
    target?.scrollIntoView({ behavior: shouldReduceMotion ? 'auto' : 'smooth' });
  };

  const closeMobileMenu = () => {
    const pop = mobilePopoverRef.current;
    if (!pop) return;
    try {
      if (pop.matches(':popover-open')) {
        pop.hidePopover();
      }
    } catch {
      // Ignore if popover is unavailable
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="glass-lg glass-grain mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-full px-2.5 py-1.5 sm:gap-3 sm:px-5 sm:py-2.5">
          {/* Left: Brand + Vertical Divider + Nav Links */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-5">
            <Link
              href="/"
              className="group flex shrink-0 items-center gap-2 rounded-full pr-1 transition sm:gap-2.5"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 text-white shadow-md shadow-indigo-500/30 transition-transform duration-200 group-hover:scale-105 sm:h-9 sm:w-9">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="theme-text-primary whitespace-nowrap text-sm font-extrabold tracking-tight sm:text-lg">
                Digital <span className="theme-text-accent">Home</span>
              </span>
            </Link>

            <div
              className="hidden h-6 w-px bg-slate-400/30 lg:block"
              aria-hidden="true"
            />

            <nav aria-label="Primary" className="flex items-center">
              <Suspense fallback={<NavLinksFallback variant="desktop" />}>
                <DesktopNavLinks />
              </Suspense>
            </nav>
          </div>

          {/* Right: Spotlight Search Trigger + Theme Switch + Cart Button + Mobile Menu Trigger */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              data-testid="spotlight-trigger-desktop"
              onClick={() => setIsSpotlightOpen(true)}
              aria-label="Open Spotlight subscription search (Ctrl+K)"
              aria-keyshortcuts="Control+K Meta+K"
              className="glass-inset theme-text-secondary hover:border-indigo-500/40 hidden h-9 items-center gap-2.5 rounded-full pl-3 pr-2.5 text-xs font-medium transition md:inline-flex lg:w-56"
            >
              <Search
                className="theme-text-muted h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1 truncate text-left">
                {searchQuery ? searchQuery : 'Search plans & AI...'}
              </span>
              <kbd className="glass-sm theme-text-muted shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-tight">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              data-testid="spotlight-trigger-mobile"
              onClick={() => setIsSpotlightOpen(true)}
              aria-label="Open Spotlight subscription search"
              className="glass-sm theme-text-primary inline-flex h-8 w-8 items-center justify-center rounded-full transition hover:scale-105 sm:h-9 sm:w-9 md:hidden"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            <ThemeToggle />

            <motion.button
              key={badgePulseKey}
              type="button"
              onClick={() => setIsCartOpen(true)}
              whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
              initial={
                badgePulseKey > 0 && !shouldReduceMotion
                  ? { scale: 1 }
                  : false
              }
              animate={
                badgePulseKey > 0 && !shouldReduceMotion
                  ? { scale: [1, 1.1, 0.97, 1] }
                  : undefined
              }
              transition={{ duration: 0.35, ease: 'easeOut' }}
              aria-label={`Open cart with ${visibleTotalItems} items`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-2.5 text-[11px] font-bold text-white shadow-md shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-violet-500 sm:h-9 sm:gap-2 sm:px-4 sm:text-sm"
            >
              <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="tabular-nums">Cart ({visibleTotalItems})</span>
            </motion.button>

            <button
              type="button"
              popoverTarget={mobileMenuId}
              popoverTargetAction="toggle"
              aria-label="Open navigation menu"
              className="glass-sm theme-text-primary inline-flex h-8 w-8 items-center justify-center rounded-full transition hover:scale-105 sm:h-9 sm:w-9 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <SpotlightCommandPalette
        isOpen={isSpotlightOpen}
        onClose={() => setIsSpotlightOpen(false)}
      />

      {/* Mobile Navigation Popover */}
      <div
        ref={mobilePopoverRef}
        id={mobileMenuId}
        {...({ popover: 'auto' } as Record<string, string>)}
        className="mobile-nav-popover fixed inset-x-4 top-20 z-50 w-[calc(100vw-2rem)] max-w-md rounded-3xl p-0 lg:hidden"
      >
        <div className="glass-lg glass-grain rounded-3xl p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="theme-text-muted text-xs font-bold uppercase tracking-wider">
              Navigate Digital Home
            </span>
            <button
              type="button"
              onClick={closeMobileMenu}
              aria-label="Close navigation menu"
              className="glass-sm theme-text-secondary flex h-8 w-8 items-center justify-center rounded-full"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            role="search"
            className="relative mb-3"
          >
            <label
              htmlFor={`${searchInputId}-mobile`}
              className="visually-hidden"
            >
              Search subscriptions
            </label>
            <Search
              className="theme-text-muted pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id={`${searchInputId}-mobile`}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Netflix, ChatGPT..."
              className="glass-inset theme-text-primary h-10 w-full rounded-full pl-9 pr-4 text-xs font-medium placeholder:text-slate-400 sm:text-sm"
            />
          </form>

          <nav aria-label="Mobile Primary">
            <Suspense fallback={<NavLinksFallback variant="mobile" />}>
              <MobileNavLinks onNavigate={closeMobileMenu} />
            </Suspense>
          </nav>
        </div>
      </div>

      {/* Native <dialog> Cart Summary Drawer */}
      <dialog
        ref={dialogRef}
        onClose={() => setIsCartOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setIsCartOpen(false);
        }}
        aria-labelledby="cart-dialog-title"
        className="cart-dialog fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-full max-w-md border-0 bg-transparent p-3 sm:p-4"
      >
        <div className="glass-lg glass-grain flex h-full flex-col rounded-3xl p-5 shadow-2xl">
          <div className="theme-divider flex items-center justify-between border-b pb-4">
            <div>
              <h2
                id="cart-dialog-title"
                className="theme-text-primary text-lg font-extrabold"
              >
                Your Subscription Cart
              </h2>
              <p className="theme-text-muted text-xs font-medium">
                Instant WhatsApp &amp; Email delivery · bKash / Nagad
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCartOpen(false)}
              aria-label="Close cart"
              className="glass-pill theme-text-secondary flex h-9 w-9 items-center justify-center rounded-full"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="custom-scrollbar my-4 flex-1 space-y-3 overflow-y-auto pr-1">
            {visibleItems.length === 0 ? (
              <div className="glass-inset flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
                <div className="theme-chip mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
                  <ShoppingBag className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="theme-text-primary text-sm font-bold">
                  Your cart is empty
                </p>
                <p className="theme-text-muted mt-1 text-xs">
                  Tap + Add on any subscription plan to get started.
                </p>
                <Link
                  href="/products"
                  onClick={() => setIsCartOpen(false)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                >
                  Browse All Plans
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
                    onClick={() => setIsCartOpen(false)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl"
                  >
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${item.brand_gradient} text-white shadow-md`}
                    >
                      <BrandIcon iconKey={item.icon_key} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="theme-text-primary truncate text-sm font-bold hover:underline">
                        {item.product_name}
                      </p>
                      <p className="theme-text-muted truncate text-xs font-medium">
                        {item.variant_label}
                      </p>
                      <p className="theme-text-accent mt-0.5 text-xs font-extrabold">
                        {formatBDT(item.price_bdt * item.quantity)}
                      </p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      aria-label={`Decrease quantity of ${item.product_name}`}
                      className="glass-pill theme-text-primary flex h-7 w-7 items-center justify-center rounded-full shadow-sm"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <span className="theme-text-primary w-5 text-center text-xs font-bold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      aria-label={`Increase quantity of ${item.product_name}`}
                      className="glass-pill theme-text-primary flex h-7 w-7 items-center justify-center rounded-full shadow-sm"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.product_name} from cart`}
                      className="ml-1 flex h-7 w-7 items-center justify-center rounded-full text-rose-500 transition hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {visibleItems.length > 0 && (
            <div className="theme-divider border-t pt-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="theme-text-secondary text-sm font-semibold">
                  Total Payable (BDT)
                </span>
                <span className="theme-text-primary text-xl font-extrabold">
                  {formatBDT(visibleTotalBDT)}
                </span>
              </div>
              <div className="mb-3 flex items-center justify-between rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-500 ring-1 ring-emerald-500/30">
                <span>bKash &amp; Nagad Send Money</span>
                <span>0% Extra Fee</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={clearCart}
                  className="glass-pill theme-text-secondary rounded-full px-4 py-2.5 text-xs font-bold transition"
                >
                  Clear
                </button>
                <Link
                  href="/products"
                  onClick={() => setIsCartOpen(false)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-violet-500"
                >
                  Continue to Plans
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
