'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Tag,
  Trash2,
} from 'lucide-react';
import { formatBDT } from '@/data/products';
import type { Coupon } from '@/types/store';

interface AdminCouponsClientProps {
  initialCoupons: Coupon[];
}

export function AdminCouponsClient({
  initialCoupons,
}: AdminCouponsClientProps) {
  const router = useRouter();
  const [coupons, setCoupons] = useState<Coupon[]>(initialCoupons);
  const [id, setId] = useState('');
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed_bdt'>(
    'percent'
  );
  const [discountValue, setDiscountValue] = useState<number>(10);
  const [minOrderBdt, setMinOrderBdt] = useState<number>(300);
  const [expiresAt, setExpiresAt] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const resetForm = () => {
    setId('');
    setCode('');
    setDiscountType('percent');
    setDiscountValue(10);
    setMinOrderBdt(300);
    setExpiresAt('');
    setMaxUses('');
    setIsActive(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus('');
    setError('');
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: id || undefined,
          code: code.trim().toUpperCase(),
          discount_type: discountType,
          discount_value: Number(discountValue),
          min_order_bdt: Number(minOrderBdt) || 0,
          expires_at: expiresAt.trim() || undefined,
          max_uses: maxUses ? Number(maxUses) : undefined,
          is_active: isActive,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        coupon?: Coupon;
        error?: string;
      };
      if (!res.ok || !json.coupon) {
        setError(json.error || 'Failed to save coupon.');
        return;
      }
      const saved = json.coupon;
      setCoupons((prev) =>
        prev.some((c) => c.id === saved.id)
          ? prev.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...prev]
      );
      setStatus(`Saved promo code ${saved.code}.`);
      resetForm();
      router.refresh();
    } catch {
      setError('Network error while saving coupon.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (coupon: Coupon) => {
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...coupon,
          is_active: !coupon.is_active,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        coupon?: Coupon;
        error?: string;
      };
      if (!res.ok || !json.coupon) {
        setError(json.error || 'Failed to toggle coupon.');
        return;
      }
      setCoupons((prev) =>
        prev.map((c) => (c.id === coupon.id ? json.coupon! : c))
      );
      setStatus(
        `${coupon.code} ${json.coupon.is_active ? 'enabled' : 'disabled'}.`
      );
      router.refresh();
    } catch {
      setError('Network error while updating coupon.');
    }
  };

  const handleDelete = async (coupon: Coupon) => {
    setError('');
    setStatus('');
    try {
      const res = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: 'DELETE',
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to delete coupon.');
        return;
      }
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
      if (id === coupon.id) resetForm();
      setStatus(`Deleted promo code ${coupon.code}.`);
      router.refresh();
    } catch {
      setError('Network error while deleting coupon.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-6">
        <h1 className="theme-text-primary flex items-center gap-2 text-xl font-extrabold">
          <Tag className="theme-text-accent h-5 w-5" aria-hidden="true" />
          <span>Coupons &amp; Discounts ({coupons.length})</span>
        </h1>
        <p className="theme-text-muted mt-0.5 text-xs font-medium">
          Create percentage or flat BDT ৳ promo codes with minimum order rules
          and expiry dates.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="glass-card rounded-2xl px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          {error}
        </div>
      )}

      {status && (
        <div
          role="status"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="glass-card space-y-4 rounded-3xl p-6 lg:col-span-5"
        >
          <h2 className="theme-text-primary text-base font-extrabold">
            {id ? 'Edit Promo Code' : 'Create Promo Code'}
          </h2>

          <div>
            <label
              htmlFor="cpn-code"
              className="theme-text-primary block text-xs font-bold"
            >
              Coupon Code *
            </label>
            <input
              id="cpn-code"
              required
              placeholder="WELCOME10"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 font-mono text-xs font-extrabold tracking-wider uppercase"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cpn-type"
                className="theme-text-primary block text-xs font-bold"
              >
                Discount Type
              </label>
              <select
                id="cpn-type"
                value={discountType}
                onChange={(e) =>
                  setDiscountType(
                    e.target.value === 'fixed_bdt' ? 'fixed_bdt' : 'percent'
                  )
                }
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-bold"
              >
                <option value="percent" className="bg-[Canvas] text-[CanvasText]">
                  Percentage (%)
                </option>
                <option
                  value="fixed_bdt"
                  className="bg-[Canvas] text-[CanvasText]"
                >
                  Fixed BDT (৳)
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="cpn-value"
                className="theme-text-primary block text-xs font-bold"
              >
                {discountType === 'percent' ? 'Percent (%)' : 'Amount (৳)'}
              </label>
              <input
                id="cpn-value"
                type="number"
                required
                min={1}
                max={discountType === 'percent' ? 95 : 50000}
                value={discountValue}
                onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cpn-min"
                className="theme-text-primary block text-xs font-bold"
              >
                Min Order (৳)
              </label>
              <input
                id="cpn-min"
                type="number"
                min={0}
                value={minOrderBdt}
                onChange={(e) => setMinOrderBdt(Number(e.target.value) || 0)}
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-bold"
              />
            </div>

            <div>
              <label
                htmlFor="cpn-exp"
                className="theme-text-primary block text-xs font-bold"
              >
                Expires On
              </label>
              <input
                id="cpn-exp"
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cpn-max-uses"
              className="theme-text-primary block text-xs font-bold"
            >
              Total Uses Allowed
            </label>
            <input
              id="cpn-max-uses"
              type="number"
              min={1}
              max={1000000}
              step={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
              placeholder="No limit"
              className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-bold"
            />
            <p className="theme-text-muted mt-1 text-[11px] font-medium">
              Across all customers. Each customer can use a code once.
            </p>
          </div>

          <label className="theme-text-primary flex items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active &amp; redeemable
          </label>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-bold text-white shadow-md transition-transform active:scale-[0.97] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Saving...' : id ? 'Update Coupon' : 'Add Coupon'}</span>
            </button>
            {id && (
              <button
                type="button"
                onClick={resetForm}
                className="glass-pill theme-text-secondary rounded-full px-4 py-2.5 text-xs font-bold"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="space-y-3 lg:col-span-7">
          {coupons.map((cpn) => (
            <article
              key={cpn.id}
              className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="theme-text-primary font-mono text-sm font-extrabold tracking-wide">
                    {cpn.code}
                  </span>
                  <span className="theme-chip rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                    {cpn.discount_type === 'percent'
                      ? `${cpn.discount_value}% OFF`
                      : `${formatBDT(cpn.discount_value)} OFF`}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleToggle(cpn)}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      cpn.is_active
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-slate-400/20 text-slate-400'
                    }`}
                  >
                    {cpn.is_active ? 'Active' : 'Paused'}
                  </button>
                </div>
                <p className="theme-text-muted text-xs font-medium">
                  Min order: {formatBDT(cpn.min_order_bdt)}
                  {cpn.expires_at ? ` · Expires ${cpn.expires_at}` : ' · No expiry'}
                  {` · Used ${cpn.used_count ?? 0}${cpn.max_uses ? ` of ${cpn.max_uses}` : ''}`}
                </p>
              </div>

              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  aria-label={`Edit coupon ${cpn.code}`}
                  onClick={() => {
                    setId(cpn.id);
                    setCode(cpn.code);
                    setDiscountType(cpn.discount_type);
                    setDiscountValue(cpn.discount_value);
                    setMinOrderBdt(cpn.min_order_bdt);
                    setExpiresAt(cpn.expires_at ?? '');
                    setMaxUses(cpn.max_uses ? String(cpn.max_uses) : '');
                    setIsActive(cpn.is_active);
                  }}
                  className="glass-pill theme-text-primary flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete coupon ${cpn.code}`}
                  onClick={() => void handleDelete(cpn)}
                  className="glass-inset flex h-8 w-8 items-center justify-center rounded-full text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
