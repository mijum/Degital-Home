'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Home,
  KeyRound,
  LogOut,
  PackageCheck,
  ShoppingBag,
  UserCheck,
} from 'lucide-react';
import {
  CheckoutAuthGate,
  type AuthenticatedCustomer,
} from '@/components/checkout/CheckoutAuthGate';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCart } from '@/context/CartContext';
import { formatBDT } from '@/data/products';

interface CustomerOrderSummary {
  id: string;
  order_number: string;
  plan_summary: string;
  total_bdt: number;
  payment_method: 'bkash' | 'nagad';
  transaction_id: string;
  status: 'pending' | 'delivered' | 'cancelled';
  created_at: string;
}

export function AccountPageClient() {
  const { totalItems } = useCart();
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthenticatedCustomer | null>(null);
  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showRecoveryForm, setShowRecoveryForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const res = await fetch('/api/auth/orders', { cache: 'no-store' });
      if (!res.ok) {
        setOrders([]);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        orders?: CustomerOrderSummary[];
      } | null;
      setOrders(Array.isArray(data?.orders) ? data.orders : []);
    } catch {
      setOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            authenticated?: boolean;
            user?: AuthenticatedCustomer | null;
          } | null
        ) => {
          if (!active) return;
          const params = new URLSearchParams(window.location.search);
          if (params.get('verified') === '1') {
            setStatusBanner({
              type: 'success',
              text: 'Your email has been confirmed! Welcome to Digital Home.',
            });
          } else if (params.get('recovery') === '1') {
            setShowRecoveryForm(true);
            setStatusBanner({
              type: 'success',
              text: 'Identity verified. Set your new password below.',
            });
          } else {
            const authErr = params.get('auth_error');
            if (authErr) {
              setStatusBanner({
                type: 'error',
                text: authErr.slice(0, 180),
              });
            }
          }
          if (data?.authenticated && data.user) {
            setUser(data.user);
            void loadOrders();
          } else {
            setUser(null);
          }
          setAuthChecked(true);
        }
      )
      .catch(() => {
        if (!active) return;
        setUser(null);
        setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [loadOrders]);

  const handleSignOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    setOrders([]);
    setShowRecoveryForm(false);
    setStatusBanner(null);
    window.dispatchEvent(new Event('digital-home-auth-updated'));
  };

  const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (updatingPassword) return;
    setUpdatingPassword(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !payload?.ok) {
        setStatusBanner({
          type: 'error',
          text: payload?.error || 'Could not update password.',
        });
        return;
      }
      setShowRecoveryForm(false);
      setNewPassword('');
      setStatusBanner({
        type: 'success',
        text: 'Your password has been updated successfully.',
      });
    } catch {
      setStatusBanner({
        type: 'error',
        text: 'Network error while updating password.',
      });
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <nav
        aria-label="Breadcrumb"
        className="glass-sm mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold"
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
        <span className="theme-text-accent font-bold">My Account</span>
      </nav>

      <GlassCard tier="lg" className="rounded-3xl p-5 sm:p-8">
        <div className="relative z-10">
          {statusBanner && (
            <div
              role={statusBanner.type === 'error' ? 'alert' : 'status'}
              className={`mb-5 flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs font-semibold ring-1 ${
                statusBanner.type === 'error'
                  ? 'bg-rose-500/15 text-rose-500 ring-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-600 ring-emerald-500/30 dark:text-emerald-300'
              }`}
            >
              {statusBanner.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{statusBanner.text}</span>
            </div>
          )}

          {!authChecked ? (
            <div className="py-12 text-center">
              <p className="theme-text-secondary text-sm font-semibold">
                Checking your account session...
              </p>
            </div>
          ) : !user ? (
            <CheckoutAuthGate
              onAuthenticated={(authedUser) => {
                setUser(authedUser);
                window.dispatchEvent(new Event('digital-home-auth-updated'));
                void loadOrders();
              }}
            />
          ) : (
            <div className="space-y-6">
              {/* Profile Header */}
              <div className="theme-divider flex flex-wrap items-center justify-between gap-4 border-b pb-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
                    <UserCheck className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h1 className="theme-text-primary text-xl font-extrabold tracking-tight">
                      Welcome, {user.fullName}
                    </h1>
                    <p className="theme-text-muted text-xs font-medium">
                      {user.email}
                      {user.whatsappNumber ? ` · ${user.whatsappNumber}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {totalItems > 0 && (
                    <Link
                      href="/checkout"
                      className="brand-cta inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white shadow-md"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Checkout ({totalItems})</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="glass-pill theme-text-secondary inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition hover:text-rose-500"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              {/* Password Recovery Reset Form (when arriving via Reset Password email) */}
              {showRecoveryForm && (
                <form
                  onSubmit={handleUpdatePassword}
                  className="glass-inset space-y-3 rounded-2xl p-4"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound
                      className="h-4 w-4 text-indigo-500"
                      aria-hidden="true"
                    />
                    <h2 className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
                      Set New Password
                    </h2>
                  </div>
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password (8+ chars)"
                      className="glass-sm theme-text-primary min-h-11 flex-1 rounded-xl px-3.5 text-sm font-medium placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      disabled={updatingPassword}
                      className="brand-cta min-h-11 rounded-full px-5 text-xs font-bold text-white disabled:opacity-70"
                    >
                      {updatingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              )}

              {/* Order History */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider">
                    <PackageCheck className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                    <span>Your Orders</span>
                  </h2>
                  <Link
                    href="/products"
                    className="theme-text-accent inline-flex items-center gap-1 text-xs font-bold hover:underline"
                  >
                    <span>Browse Plans</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {loadingOrders ? (
                  <p className="theme-text-muted py-6 text-center text-xs font-medium">
                    Loading your orders...
                  </p>
                ) : orders.length === 0 ? (
                  <div className="glass-inset rounded-2xl p-6 text-center">
                    <p className="theme-text-primary text-sm font-bold">
                      No orders placed yet
                    </p>
                    <p className="theme-text-muted mt-1 text-xs">
                      Once you place an order, it will appear here with its
                      status and reference ID.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {orders.map((order) => (
                      <li
                        key={order.id}
                        className="glass-inset flex flex-col justify-between gap-2 rounded-2xl p-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="theme-text-primary font-mono text-xs font-extrabold">
                              {order.order_number}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                order.status === 'delivered'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : order.status === 'cancelled'
                                    ? 'bg-rose-500/15 text-rose-500'
                                    : 'bg-amber-500/15 text-amber-500'
                              }`}
                            >
                              {order.status}
                            </span>
                          </div>
                          <p className="theme-text-secondary mt-1 truncate text-xs font-medium">
                            {order.plan_summary}
                          </p>
                          <p className="theme-text-muted mt-0.5 text-[11px]">
                            {order.payment_method.toUpperCase()} · TrxID:{' '}
                            {order.transaction_id} ·{' '}
                            {new Date(order.created_at).toLocaleDateString('en-BD')}
                          </p>
                        </div>
                        <span className="theme-text-accent shrink-0 text-sm font-extrabold tabular-nums">
                          {formatBDT(order.total_bdt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
