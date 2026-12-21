'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquareQuote,
  Package,
  Palette,
  Plus,
  Settings,
  Shield,
  ShoppingBag,
  Tag,
  Wrench,
  X,
} from 'lucide-react';
import { PurgeCacheButton } from '@/components/admin/PurgeCacheButton';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

interface NavGroup {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
}

const DASHBOARD_ITEM: NavItem = {
  label: 'Dashboard',
  href: '/admin',
  icon: LayoutDashboard,
  exact: true,
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'catalog',
    label: 'Catalog',
    icon: FolderKanban,
    items: [
      { label: 'Products', href: '/admin/products', icon: Package },
      { label: 'Media Library', href: '/admin/media', icon: ImageIcon },
    ],
  },
  {
    id: 'storefront',
    label: 'Storefront',
    icon: FileText,
    items: [
      { label: 'Pages & Sections', href: '/admin/pages', icon: FileText },
      {
        label: 'Reviews & FAQs',
        href: '/admin/content',
        icon: MessageSquareQuote,
      },
      { label: 'Appearance', href: '/admin/appearance', icon: Palette },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    icon: ShoppingBag,
    items: [
      { label: 'Orders', href: '/admin/orders', icon: ShoppingBag },
      { label: 'Coupons', href: '/admin/coupons', icon: Tag },
    ],
  },
  {
    id: 'system',
    label: 'System',
    icon: Settings,
    items: [
      { label: 'Users & Security', href: '/admin/users', icon: Shield },
      { label: 'Tools & Backup', href: '/admin/tools', icon: Wrench },
      { label: 'Site Settings', href: '/admin/settings', icon: Settings },
    ],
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
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    catalog: true,
    storefront: true,
    sales: true,
    system: true,
  });

  const isActive = (href: string, exact = false) =>
    exact ? pathname === href : pathname.startsWith(href);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
    } finally {
      router.push('/admin/login');
      router.refresh();
    }
  };

  const renderNavLink = (item: NavItem, onClick?: () => void) => {
    const Icon = item.icon;
    const active = isActive(item.href, item.exact);
    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={true}
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        title={collapsed ? item.label : undefined}
        className={`flex items-center gap-3 rounded-2xl px-3 py-2 text-xs font-bold transition-transform duration-150 active:scale-[0.97] ${
          active
            ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25'
            : 'theme-text-secondary hover:bg-indigo-500/10 hover:text-indigo-500'
        } ${collapsed ? 'justify-center px-0' : ''}`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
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
        <div className="space-y-3">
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
              <span className="glossy-medallion flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25">
                <BrandMark className="h-5 w-5" />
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

          <nav className="space-y-2" aria-label="Admin sections">
            {renderNavLink(DASHBOARD_ITEM)}

            {NAV_GROUPS.map((group) => {
              const isOpen = openGroups[group.id] !== false;
              return (
                <div key={group.id} className="space-y-1">
                  {!collapsed && (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={isOpen}
                      className="theme-text-muted flex w-full items-center justify-between px-3 pt-2 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider hover:text-indigo-500"
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          isOpen ? 'rotate-0' : '-rotate-90'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                  {(collapsed || isOpen) && (
                    <div className="space-y-1">
                      {group.items.map((item) => renderNavLink(item))}
                    </div>
                  )}
                </div>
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
            prefetch={false}
            data-testid="sidebar-preview-storefront"
            title={collapsed ? 'Preview Storefront' : undefined}
            className={`glass-inset theme-text-accent flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-xs font-bold transition-transform duration-150 hover:bg-indigo-500/10 active:scale-[0.97] ${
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
            className={`glass-inset flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-xs font-bold text-rose-500 transition-transform duration-150 hover:bg-rose-500/10 active:scale-[0.97] ${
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
            className="glass-lg relative z-10 flex h-full w-72 flex-col justify-between overflow-y-auto rounded-r-3xl p-4 shadow-2xl"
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
              <nav className="space-y-2" aria-label="Mobile admin sections">
                {renderNavLink(DASHBOARD_ITEM, () => setMobileOpen(false))}
                {NAV_GROUPS.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <p className="theme-text-muted px-3 pt-2 text-[10px] font-extrabold uppercase tracking-wider">
                      {group.label}
                    </p>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.href, item.exact);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex items-center gap-3 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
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
                  </div>
                ))}
              </nav>
            </div>
            <div className="mt-4 space-y-2">
              <Link
                href="/"
                prefetch={false}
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

      {/* Main Content Area + WordPress Quick-Action Top Bar */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl px-4 py-3 sm:px-6">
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
                WordPress-Style Super Admin
              </p>
              <p className="theme-text-muted hidden text-xs font-medium sm:block">
                Full control over subscriptions, media, pages, appearance, orders &amp; backups
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/products?new=1"
              prefetch={true}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3 text-[11px] font-bold text-white shadow-sm transition-transform duration-150 active:scale-[0.97]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New Product</span>
            </Link>
            <PurgeCacheButton compact />
            <ThemeToggle />
            <Link
              href="/"
              prefetch={false}
              className="glass-pill theme-text-primary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11px] font-bold transition-transform duration-150 active:scale-[0.97] sm:h-9 sm:px-3.5 sm:text-xs"
            >
              <span className="hidden sm:inline">Visit Storefront</span>
              <span className="sm:hidden">Site</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <div className="flex-1 pb-8">{children}</div>
      </div>
    </div>
  );
}
