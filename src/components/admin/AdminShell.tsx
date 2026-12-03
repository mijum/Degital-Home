'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquareQuote,
  Package,
  Settings,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const ADMIN_NAV = [
  { label: 'Dashboard', href: '/admin', icon: LayoutDashboard, exact: true },
  { label: 'Products', href: '/admin/products', icon: Package, exact: false },
  { label: 'Orders', href: '/admin/orders', icon: ShoppingBag, exact: false },
  {
    label: 'Reviews & FAQs',
    href: '/admin/content',
    icon: MessageSquareQuote,
    exact: false,
  },
  {
    label: 'Site Settings',
    href: '/admin/settings',
    icon: Settings,
    exact: false,
  },
];

interface AdminShellProps {
  children: React.ReactNode;
  userEmail: string;
  dataSource: 'supabase' | 'local';
}

export function AdminShell({
  children,
  userEmail,
  dataSource,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
    } finally {
      router.push('/admin/login');
      router.refresh();
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1600px] gap-4 p-3 sm:p-5">
      {/* Desktop Left Collapsible WordPress-style Sidebar */}
      <aside
        aria-label="Admin navigation"
        className={`glass-card hidden shrink-0 flex-col justify-between rounded-3xl p-3 transition-all duration-200 lg:flex ${
          collapsed ? 'w-[84px]' : 'w-64'
        }`}
      >
        <div className="space-y-4">
          {/* Brand + Collapse Toggle */}
          <div
            className={`flex px-1 pt-1 ${
              collapsed
                ? 'flex-col items-center gap-2.5'
                : 'flex-row items-center justify-between gap-2'
            }`}
          >
            <Link
              href="/admin"
              prefetch={true}
              className="flex min-w-0 items-center gap-2.5 rounded-2xl transition-transform duration-150 active:scale-[0.97]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="theme-text-primary truncate text-sm font-extrabold">
                    Digital Home
                  </p>
                  <p className="theme-text-muted text-[10px] font-bold uppercase tracking-wider">
                    WP-Style CMS
                  </p>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="glass-pill theme-text-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.97]"
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Admin sections">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href, item.exact);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold transition-transform duration-150 active:scale-[0.97] ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25'
                      : 'theme-text-secondary hover:bg-indigo-500/10 hover:text-indigo-500'
                  } ${collapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Actions */}
        <div className="theme-divider space-y-2 border-t pt-3">
          {!collapsed && (
            <div className="glass-inset rounded-2xl px-3 py-2.5">
              <p className="theme-text-primary truncate text-xs font-bold">
                {userEmail}
              </p>
              <p className="theme-text-emerald mt-0.5 text-[10px] font-bold uppercase tracking-wider">
                {dataSource === 'supabase'
                  ? '● Supabase Connected'
                  : '● Local JSON Mode'}
              </p>
            </div>
          )}

          <Link
            href="/"
            prefetch={true}
            data-testid="sidebar-preview-storefront"
            title={collapsed ? 'Preview Storefront' : undefined}
            className={`glass-inset theme-text-accent flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-xs font-bold transition-transform duration-150 hover:bg-indigo-500/10 active:scale-[0.97] ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Preview Storefront</span>}
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title={collapsed ? 'Log Out' : undefined}
            className={`glass-inset flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-xs font-bold text-rose-500 transition-transform duration-150 hover:bg-rose-500/10 active:scale-[0.97] ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            {loggingOut ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {!collapsed && (
              <span>{loggingOut ? 'Signing out...' : 'Log Out'}</span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile admin navigation"
            className="glass-card relative z-10 flex h-full w-72 flex-col justify-between rounded-r-3xl p-4 shadow-2xl"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="theme-text-primary text-sm font-extrabold">
                  Digital Home CMS
                </span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close sidebar"
                  className="glass-pill theme-text-secondary flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <nav className="space-y-1.5" aria-label="Mobile admin sections">
                {ADMIN_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href, item.exact);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold transition ${
                        active
                          ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md'
                          : 'glass-inset theme-text-primary'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <div className="space-y-2">
              <Link
                href="/"
                prefetch={true}
                onClick={() => setMobileOpen(false)}
                className="glass-inset theme-text-accent flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Preview Storefront</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="glass-inset flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-rose-500 transition-transform duration-150 active:scale-[0.97]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="glass-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="glass-pill theme-text-primary flex h-9 w-9 items-center justify-center rounded-full lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div>
              <p className="theme-text-primary text-sm font-extrabold sm:text-base">
                Admin Dashboard
              </p>
              <p className="theme-text-muted hidden text-xs font-medium sm:block">
                Manage subscriptions, BDT pricing, bKash/Nagad orders &amp;
                content
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/"
              prefetch={true}
              className="glass-pill theme-text-primary inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
            >
              <span>View Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <div className="flex-1 pb-8">{children}</div>
      </div>
    </div>
  );
}
