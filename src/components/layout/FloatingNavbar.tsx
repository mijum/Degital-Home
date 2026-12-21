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
  Search,
  ShoppingBag,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { CartDialog } from '@/components/layout/CartDialog';
import { SpotlightCommandPalette } from '@/components/layout/SpotlightCommandPalette';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useSupportsPopover } from '@/components/ui/useSupportsPopover';
import { useCart } from '@/context/CartContext';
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
    totalItems,
    searchQuery,
    setSearchQuery,
    setIsCartOpen,
  } = useCart();

  const mobilePopoverRef = useRef<HTMLDivElement>(null);
  const supportsPopover = useSupportsPopover();
  const hasHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const visibleTotalItems = hasHydrated ? totalItems : 0;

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
        <div className="glass-lg glass-grain mx-auto flex max-w-7xl items-center justify-between gap-1.5 rounded-full px-2 py-1.5 sm:gap-3 sm:px-5 sm:py-2.5">
          {/* Left: Brand + Vertical Divider + Nav Links */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial sm:gap-5">
            <Link
              href="/"
              prefetch={true}
              onClick={(e) => handleNavClick(e, '/')}
              className="group flex min-w-0 items-center gap-1.5 rounded-full pr-1 transition-transform duration-150 ease-out active:scale-[0.97] sm:shrink-0 sm:gap-2.5"
            >
              <span className="glossy-medallion flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-500 via-violet-600 to-cyan-500 text-white shadow-md shadow-indigo-500/30 transition-transform duration-200 group-hover:scale-105 sm:h-9 sm:w-9">
                {siteSettings?.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={siteSettings.logo_url}
                    alt={siteSettings.site_name || 'Digital Home'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <BrandMark className="h-4 w-4 sm:h-5 sm:w-5" />
                )}
              </span>
              <span className="theme-text-primary truncate whitespace-nowrap text-[13px] font-extrabold tracking-tight sm:text-lg">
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
          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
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
              className="glass-sm theme-text-primary inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-full text-[11px] font-bold transition-transform duration-150 ease-out hover:scale-105 active:scale-95 sm:h-9 sm:w-auto sm:px-3.5 sm:text-xs"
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
              data-cart-animation-target
              onClick={() => setIsCartOpen(true)}
              aria-label={`Open cart with ${visibleTotalItems} items`}
              className="brand-cta inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-bold text-white ring-1 ring-white/25 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] sm:h-9 sm:gap-2 sm:px-4 sm:text-sm"
            >
              <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 tabular-nums">
                <span className="hidden min-[410px]:inline">Cart</span>
                <span
                  data-cart-badge
                  className={`inline-flex min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white sm:text-xs ${
                    visibleTotalItems > 0 ? 'cart-badge-enter' : ''
                  }`}
                >
                  {visibleTotalItems}
                </span>
              </span>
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

      <CartDialog />
    </>
  );
}
