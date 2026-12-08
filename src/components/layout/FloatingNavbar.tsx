'use client';

import React, {
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { m } from 'framer-motion';
import {
  ArrowRight,
  Menu,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { SpotlightCommandPalette } from '@/components/layout/SpotlightCommandPalette';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useSupportsPopover } from '@/components/ui/useSupportsPopover';
import { useCart } from '@/context/CartContext';
import { formatBDT } from '@/data/products';
import type { SiteSettings } from '@/types/store';

const NAV_LINKS = [
  { label: 'Home', href: '/' },
  { label: 'Products', href: '/products' },
  { label: 'Why Us', href: '/why-us' },
  { label: 'Reviews', href: '/reviews' },
];

function isNavLinkActive(pathname: string, activeHash: string, href: string) {
  if (href === '/products') return pathname.startsWith('/products');
  if (href === '/why-us') {
    return (
      pathname.startsWith('/why-us') ||
      (pathname === '/' && activeHash === '#why-us')
    );
  }
  if (href === '/reviews') {
    return (
      pathname.startsWith('/reviews') ||
      (pathname === '/' && activeHash === '#reviews')
    );
  }
  if (href.startsWith('/#')) {
    return pathname === '/' && activeHash === href.slice(1);
  }
  if (href === '/') {
    return pathname === '/' && (!activeHash || activeHash === '#');
  }
  return pathname === href;
}

function DesktopNavLinks({
  activeHash,
  onNavClick,
}: {
  activeHash: string;
  onNavClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const pathname = usePathname();
  return (
    <ul className="hidden items-center gap-1 lg:flex">
      {NAV_LINKS.map((link) => {
        const active = isNavLinkActive(pathname, activeHash, link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              prefetch={true}
              onClick={(e) => onNavClick(e, link.href)}
              aria-current={active ? 'page' : undefined}
              className={`relative inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-transform duration-150 ease-out active:scale-[0.97] ${
                active
                  ? 'theme-text-accent'
                  : 'theme-text-secondary hover:bg-indigo-500/10 hover:text-indigo-500'
              }`}
            >
              {active && (
                <m.span
                  layoutId="navbar-active-pill"
                  transition={{
                    type: 'spring',
                    stiffness: 500,
                    damping: 34,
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

function MobileNavLinks({
  activeHash,
  onNavClick,
}: {
  activeHash: string;
  onNavClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const pathname = usePathname();
  return (
    <ul className="grid gap-1.5">
      {NAV_LINKS.map((link) => {
        const active = isNavLinkActive(pathname, activeHash, link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              prefetch={true}
              onClick={(e) => onNavClick(e, link.href)}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-between rounded-2xl px-4 py-2.5 text-sm font-semibold transition-transform duration-150 ease-out active:scale-[0.97] ${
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
              prefetch={true}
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
            prefetch={true}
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

export function FloatingNavbar({ siteSettings }: { siteSettings?: SiteSettings }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchInputId = useId();
  const mobileMenuId = useId();
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeHash, setActiveHash] = useState('');
  const [accountUser, setAccountUser] = useState<{
    fullName: string;
    email: string;
  } | null>(null);

  const {
    items,
    totalItems,
    totalBDT,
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
  const supportsPopover = useSupportsPopover();
  const hasHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const visibleTotalItems = hasHydrated ? totalItems : 0;
  const visibleItems = hasHydrated ? items : [];
  const visibleTotalBDT = hasHydrated ? totalBDT : 0;

  useEffect(() => {
    const syncHash = () => {
      setActiveHash(window.location.hash || '');
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const syncAuth = () => {
      fetch('/api/auth/me', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              authenticated?: boolean;
              user?: { fullName: string; email: string } | null;
            } | null
          ) => {
            if (!active) return;
            setAccountUser(
              data?.authenticated && data.user ? data.user : null
            );
          }
        )
        .catch(() => {
          if (active) setAccountUser(null);
        });
    };
    syncAuth();
    window.addEventListener('digital-home-auth-updated', syncAuth);
    return () => {
      active = false;
      window.removeEventListener('digital-home-auth-updated', syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!supportsPopover) return;
    const pop = mobilePopoverRef.current;
    if (!pop) return;
    try {
      const currentlyOpen = pop.matches(':popover-open');
      if (isMobileMenuOpen && !currentlyOpen) {
        pop.showPopover();
      } else if (!isMobileMenuOpen && currentlyOpen) {
        pop.hidePopover();
      }
    } catch {
      // Fallback handled by state-controlled overlay if popover API rejects
    }
  }, [isMobileMenuOpen, supportsPopover]);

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
      } else if (event.key === 'Escape' && isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isMobileMenuOpen]);

  const handleNavClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      setIsMobileMenuOpen(false);
      if (href === '/') {
        setActiveHash('');
        if (window.location.pathname === '/') {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          window.history.replaceState(null, '', '/');
        }
        return;
      }
      if (href.startsWith('/#')) {
        const hash = href.slice(1);
        const sectionId = hash.slice(1);
        setActiveHash(hash);
        if (window.location.pathname === '/') {
          const el = document.getElementById(sectionId);
          if (el) {
            e.preventDefault();
            el.scrollIntoView({ behavior: 'smooth' });
            window.history.replaceState(null, '', href);
          }
        }
      } else {
        setActiveHash('');
      }
    },
    []
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);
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
    target?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="glass-lg glass-grain mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-full px-2.5 py-1.5 sm:gap-3 sm:px-5 sm:py-2.5">
          {/* Left: Brand + Vertical Divider + Nav Links */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-5">
            <Link
              href="/"
              prefetch={true}
              onClick={(e) => handleNavClick(e, '/')}
              className="group flex shrink-0 items-center gap-2 rounded-full pr-1 transition-transform duration-150 ease-out active:scale-[0.97] sm:gap-2.5"
            >
              <span className="glossy-medallion flex h-8 w-8 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-500 via-violet-600 to-cyan-500 text-white shadow-md shadow-indigo-500/30 transition-transform duration-200 group-hover:scale-105 sm:h-9 sm:w-9">
                {siteSettings?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={siteSettings.logo_url}
                    alt={siteSettings.site_name || 'Digital Home'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <span className="theme-text-primary whitespace-nowrap text-sm font-extrabold tracking-tight sm:text-lg">
                {siteSettings?.site_name ? (
                  siteSettings.site_name
                ) : (
                  <>
                    Digital <span className="theme-text-accent">Home</span>
                  </>
                )}
              </span>
            </Link>

            <div
              className="hidden h-6 w-px bg-slate-400/30 lg:block"
              aria-hidden="true"
            />

            <nav aria-label="Primary" className="flex items-center">
              <Suspense fallback={<NavLinksFallback variant="desktop" />}>
                <DesktopNavLinks
                  activeHash={activeHash}
                  onNavClick={handleNavClick}
                />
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
              className="glass-inset theme-text-secondary hover:border-indigo-500/40 hidden h-9 items-center gap-2.5 rounded-full pl-3 pr-2.5 text-xs font-medium transition-transform duration-150 ease-out active:scale-[0.97] md:inline-flex lg:w-56"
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
              className="glass-sm theme-text-primary inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-105 active:scale-95 sm:h-9 sm:w-9 md:hidden"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            <ThemeToggle />

            <Link
              href="/account"
              prefetch={true}
              aria-label={
                accountUser
                  ? `My Account (${accountUser.fullName})`
                  : 'Sign in or create account'
              }
              className="glass-sm theme-text-primary inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold transition-transform duration-150 ease-out hover:scale-105 active:scale-95 sm:h-9 sm:px-3.5 sm:text-xs"
            >
              {accountUser ? (
                <>
                  <UserCheck
                    className="h-3.5 w-3.5 text-emerald-500 sm:h-4 sm:w-4"
                    aria-hidden="true"
                  />
                  <span className="hidden max-w-[90px] truncate sm:inline">
                    {accountUser.fullName.split(' ')[0]}
                  </span>
                </>
              ) : (
                <>
                  <User className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign In</span>
                </>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label={`Open cart with ${visibleTotalItems} items`}
              className="brand-cta inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-bold text-white ring-1 ring-white/25 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] sm:h-9 sm:gap-2 sm:px-4 sm:text-sm"
            >
              <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="tabular-nums">Cart ({visibleTotalItems})</span>
            </button>

            <button
              type="button"
              data-testid="mobile-menu-toggle"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-expanded={isMobileMenuOpen}
              aria-controls={mobileMenuId}
              aria-label={
                isMobileMenuOpen
                  ? 'Close navigation menu'
                  : 'Open navigation menu'
              }
              className="glass-sm theme-text-primary relative z-50 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-105 active:scale-95 sm:h-9 sm:w-9 lg:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Responsive Dropdown Menu Panel with Native [popover] Top-Layer + WebView Fixed-Overlay Fallback */}
        {(supportsPopover || isMobileMenuOpen) && (
          <div
            ref={mobilePopoverRef}
            id={mobileMenuId}
            {...(supportsPopover
              ? {
                  popover: 'auto',
                  onToggle: (e: React.SyntheticEvent<HTMLDivElement>) => {
                    try {
                      setIsMobileMenuOpen(
                        e.currentTarget.matches(':popover-open')
                      );
                    } catch {
                      // Ignore toggle sync on non-standard implementations
                    }
                  },
                }
              : {
                  role: 'dialog',
                  'aria-label': 'Navigation menu',
                })}
            className={
              supportsPopover
                ? 'mobile-nav-popover fixed inset-x-3 top-[68px] mx-auto w-[calc(100%-1.5rem)] max-w-7xl lg:hidden'
                : 'mx-auto mt-2.5 w-full max-w-7xl lg:hidden'
            }
          >
            {!supportsPopover && (
              <div
                onClick={() => setIsMobileMenuOpen(false)}
                aria-hidden="true"
                className="mobile-nav-backdrop fixed inset-0 -z-10 bg-slate-950/35 backdrop-blur-xs"
              />
            )}
            <div
              {...(supportsPopover
                ? { role: 'dialog', 'aria-label': 'Navigation menu' }
                : {})}
              className="glass-lg glass-grain relative z-50 ml-auto w-full max-w-md rounded-3xl p-4 shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="theme-text-muted text-xs font-bold uppercase tracking-wider">
                  Navigate Digital Home
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="glass-sm theme-text-secondary flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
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
                  <MobileNavLinks
                    activeHash={activeHash}
                    onNavClick={handleNavClick}
                  />
                </Suspense>
              </nav>
            </div>
          </div>
        )}
      </header>

      <SpotlightCommandPalette
        isOpen={isSpotlightOpen}
        onClose={() => setIsSpotlightOpen(false)}
      />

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
              className="glass-pill theme-text-secondary flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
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
                  prefetch={true}
                  onClick={() => setIsCartOpen(false)}
                  className="group mt-4 inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:bg-indigo-700 active:scale-[0.97]"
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
                    onClick={() => setIsCartOpen(false)}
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
                      className="glass-pill theme-text-primary flex h-7 w-7 items-center justify-center rounded-full shadow-sm transition-transform duration-150 active:scale-90"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <span className="theme-text-primary w-5 text-center text-xs font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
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

          {visibleItems.length > 0 && (
            <div className="theme-divider border-t pt-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="theme-text-secondary text-sm font-semibold">
                  Total Payable (BDT)
                </span>
                <span className="theme-text-primary text-xl font-extrabold tabular-nums">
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
                  className="glass-pill theme-text-secondary rounded-full px-4 py-2.5 text-xs font-bold transition-transform duration-150 active:scale-95"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCartOpen(false);
                    router.push('/checkout');
                  }}
                  className="group flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:from-indigo-500 hover:to-violet-500 active:scale-[0.97]"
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
      </dialog>
    </>
  );
}
