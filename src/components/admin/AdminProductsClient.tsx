'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { formatBDT } from '@/data/products';
import type {
  BrandIconKey,
  DeliveryType,
  PlanVariant,
  Product,
  ProductCategory,
} from '@/types/store';

const ICON_PRESETS: Record<
  BrandIconKey,
  { color: string; gradient: string; glow: string }
> = {
  netflix: {
    color: '#E50914',
    gradient: 'from-rose-500 via-red-600 to-rose-700',
    glow: 'rgba(229, 9, 20, 0.32)',
  },
  chatgpt: {
    color: '#10A37F',
    gradient: 'from-emerald-400 via-teal-500 to-emerald-600',
    glow: 'rgba(16, 163, 127, 0.32)',
  },
  gemini: {
    color: '#4F46E5',
    gradient: 'from-blue-500 via-indigo-500 to-violet-600',
    glow: 'rgba(79, 70, 229, 0.34)',
  },
  claude: {
    color: '#D97706',
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    glow: 'rgba(217, 119, 6, 0.3)',
  },
  spotify: {
    color: '#1DB954',
    gradient: 'from-green-400 via-emerald-500 to-green-600',
    glow: 'rgba(29, 185, 84, 0.3)',
  },
  crunchyroll: {
    color: '#F47521',
    gradient: 'from-orange-400 via-orange-500 to-amber-600',
    glow: 'rgba(244, 117, 33, 0.32)',
  },
  prime: {
    color: '#00A8E1',
    gradient: 'from-sky-400 via-cyan-500 to-blue-600',
    glow: 'rgba(0, 168, 225, 0.32)',
  },
};

const DELIVERY_OPTIONS: DeliveryType[] = [
  'Shared Profile',
  'Private Account',
  'Personal Invite',
  'Family Slot',
];

function createBlankProduct(): Product {
  const id = `prod_${Date.now()}`;
  return {
    id,
    slug: `new-plan-${Date.now().toString().slice(-4)}`,
    name: '',
    short_name: '',
    category: 'Streaming',
    tagline: '',
    description: '',
    starting_price_bdt: 350,
    billing_cycle_label: '/mo',
    brand_color: ICON_PRESETS.netflix.color,
    brand_gradient: ICON_PRESETS.netflix.gradient,
    glow_color: ICON_PRESETS.netflix.glow,
    icon_key: 'netflix',
    badge: 'New Plan',
    features: ['Instant WhatsApp delivery', 'Full-period replacement warranty'],
    is_featured: true,
    is_active: true,
    stock_status: 'in_stock',
    variants: [
      {
        id: `var_${Date.now()}_1m`,
        product_id: id,
        label: '1 Month',
        duration_months: 1,
        price_bdt: 350,
        original_price_bdt: 450,
        delivery_type: 'Shared Profile',
        badge: 'Most Popular',
        is_default: true,
      },
    ],
  };
}

interface AdminProductsClientProps {
  initialProducts: Product[];
}

export function AdminProductsClient({
  initialProducts,
}: AdminProductsClientProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const variantSeqRef = useRef(0);

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [editing, setEditing] = useState<Product | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (editing && !dialog.open) {
      dialog.showModal();
    } else if (!editing && dialog.open) {
      dialog.close();
    }
  }, [editing]);

  const openEditor = (product: Product) => {
    setErrorMessage('');
    setEditing({
      ...product,
      variants: product.variants.map((v) => ({ ...v })),
    });
    setFeaturesText(product.features.join('\n'));
  };

  const handleToggleActive = async (product: Product) => {
    const nextActive = product.is_active === false;
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, is_active: nextActive } : p))
    );
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: nextActive }),
    });
    if (res.ok) {
      setStatusMessage(
        `${product.name} ${nextActive ? 'activated' : 'hidden'} on storefront.`
      );
      router.refresh();
    }
  };

  const handleDelete = async (product: Product) => {
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setStatusMessage(`Deleted "${product.name}".`);
      router.refresh();
    }
  };

  const addVariantPreset = (months: number) => {
    if (!editing) return;
    const labelMap: Record<number, string> = {
      1: '1 Month',
      3: '3 Months',
      6: '6 Months',
      12: '1 Year',
    };
    const basePrice = editing.variants[0]?.price_bdt ?? 350;
    variantSeqRef.current += 1;
    const newVar: PlanVariant = {
      id: `var_${editing.variants.length + 1}_${variantSeqRef.current}_${months}m`,
      product_id: editing.id,
      label: labelMap[months] ?? `${months} Months`,
      duration_months: months,
      price_bdt: basePrice * months,
      original_price_bdt: Math.round(basePrice * months * 1.2),
      delivery_type: editing.variants[0]?.delivery_type ?? 'Shared Profile',
      is_default: editing.variants.length === 0,
    };
    setEditing({ ...editing, variants: [...editing.variants, newVar] });
  };

  const updateVariant = (idx: number, patch: Partial<PlanVariant>) => {
    if (!editing) return;
    const nextVariants = editing.variants.map((v, i) => {
      if (patch.is_default) {
        return i === idx
          ? { ...v, ...patch, is_default: true }
          : { ...v, is_default: false };
      }
      return i === idx ? { ...v, ...patch } : v;
    });
    setEditing({ ...editing, variants: nextVariants });
  };

  const removeVariant = (idx: number) => {
    if (!editing || editing.variants.length <= 1) return;
    const next = editing.variants.filter((_, i) => i !== idx);
    if (!next.some((v) => v.is_default)) {
      next[0] = { ...next[0], is_default: true };
    }
    setEditing({ ...editing, variants: next });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setErrorMessage('');

    const preset = ICON_PRESETS[editing.icon_key];
    const payload: Product = {
      ...editing,
      short_name: editing.short_name.trim() || editing.name.trim(),
      brand_color: preset.color,
      brand_gradient: preset.gradient,
      glow_color: preset.glow,
      features: featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    try {
      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { product?: Product; error?: string };
      if (!res.ok || !json.product) {
        setErrorMessage(json.error || 'Could not save subscription.');
        setSaving(false);
        return;
      }

      const saved = json.product;
      setProducts((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists
          ? prev.map((p) => (p.id === saved.id ? saved : p))
          : [saved, ...prev];
      });
      setStatusMessage(`Saved "${saved.name}" (${formatBDT(saved.starting_price_bdt)}/mo).`);
      setEditing(null);
      router.refresh();
    } catch {
      setErrorMessage('Network error while saving.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-card flex flex-col items-start justify-between gap-3 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="theme-text-primary text-xl font-extrabold">
            Subscriptions &amp; Pricing ({products.length})
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Edit BDT ৳ prices across 1M, 3M, 6M, and 1Y variants, toggle
            Shared/Personal, or add new subscriptions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openEditor(createBlankProduct())}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition-transform duration-150 hover:from-indigo-500 hover:to-violet-500 active:scale-[0.97]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Subscription</span>
        </button>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="glass-card rounded-3xl p-5 sm:p-6">
        <div
          tabIndex={0}
          role="region"
          aria-label="Products catalog management table"
          className="custom-scrollbar overflow-x-auto"
        >
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="theme-divider theme-text-muted border-b uppercase tracking-wider">
                <th className="py-3 pr-4 font-bold">Subscription</th>
                <th className="py-3 pr-4 font-bold">Category</th>
                <th className="py-3 pr-4 font-bold">Starting Price</th>
                <th className="py-3 pr-4 font-bold">Variants</th>
                <th className="py-3 pr-4 font-bold">Active</th>
                <th className="py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400/15">
              {products.map((product) => {
                const isActive = product.is_active !== false;
                return (
                  <tr key={product.id}>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${product.brand_gradient} text-white shadow-sm`}
                        >
                          <BrandIcon
                            iconKey={product.icon_key}
                            className="h-5 w-5"
                          />
                        </div>
                        <div>
                          <p className="theme-text-primary font-extrabold">
                            {product.name}
                          </p>
                          <p className="theme-text-muted text-[11px]">
                            /products/{product.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="theme-chip rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                        {product.category}
                      </span>
                    </td>
                    <td className="theme-text-primary py-3.5 pr-4 text-sm font-extrabold">
                      {formatBDT(product.starting_price_bdt)}
                      <span className="theme-text-muted text-xs font-medium">
                        {product.billing_cycle_label}
                      </span>
                    </td>
                    <td className="theme-text-secondary py-3.5 pr-4 font-semibold">
                      {product.variants.length} tier
                      {product.variants.length === 1 ? '' : 's'}
                    </td>
                    <td className="py-3.5 pr-4">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(product)}
                        aria-pressed={isActive}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold transition-transform duration-150 active:scale-[0.97] ${
                          isActive
                            ? 'bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30'
                            : 'bg-slate-400/20 text-slate-400'
                        }`}
                      >
                        {isActive ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditor(product)}
                          className="glass-pill theme-text-primary inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(product)}
                          aria-label={`Delete ${product.name}`}
                          className="glass-inset inline-flex h-8 w-8 items-center justify-center rounded-full text-rose-500 transition-transform duration-150 hover:bg-rose-500/15 active:scale-[0.97]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Native <dialog> Product & Variant Editor */}
      <dialog
        ref={dialogRef}
        onClose={() => setEditing(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setEditing(null);
        }}
        aria-labelledby={dialogTitleId}
        className="cart-dialog m-auto w-[min(95vw,860px)] max-h-[90vh] rounded-3xl border-0 bg-transparent p-2"
      >
        {editing && (
          <form
            onSubmit={handleSave}
            className="glass-card custom-scrollbar max-h-[86vh] overflow-y-auto rounded-3xl p-6 shadow-2xl sm:p-7"
          >
            <div className="theme-divider mb-5 flex items-center justify-between border-b pb-4">
              <div>
                <h2
                  id={dialogTitleId}
                  className="theme-text-primary text-lg font-extrabold"
                >
                  {editing.name ? `Edit ${editing.name}` : 'New Subscription'}
                </h2>
                <p className="theme-text-muted text-xs font-medium">
                  Changes sync immediately to the live storefront.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close product editor"
                className="glass-pill theme-text-secondary flex h-9 w-9 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-4 rounded-2xl bg-rose-500/15 px-4 py-3 text-xs font-bold text-rose-500"
              >
                {errorMessage}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="prod-name"
                  className="theme-text-primary text-xs font-bold"
                >
                  Product Name *
                </label>
                <input
                  id="prod-name"
                  required
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                  className="glass-inset theme-text-primary h-10 rounded-xl px-3 text-sm font-medium"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="prod-slug"
                  className="theme-text-primary text-xs font-bold"
                >
                  URL Slug *
                </label>
                <input
                  id="prod-slug"
                  required
                  value={editing.slug}
                  onChange={(e) =>
                    setEditing({ ...editing, slug: e.target.value })
                  }
                  className="glass-inset theme-text-primary h-10 rounded-xl px-3 text-sm font-medium"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="prod-category"
                  className="theme-text-primary text-xs font-bold"
                >
                  Category
                </label>
                <select
                  id="prod-category"
                  value={editing.category}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      category: e.target.value as ProductCategory,
                    })
                  }
                  className="glass-inset theme-text-primary h-10 rounded-xl px-3 text-sm font-medium"
                >
                  <option value="Streaming" className="bg-[Canvas] text-[CanvasText]">
                    Streaming
                  </option>
                  <option
                    value="AI & Productivity"
                    className="bg-[Canvas] text-[CanvasText]"
                  >
                    AI &amp; Productivity
                  </option>
                  <option
                    value="Music & Audio"
                    className="bg-[Canvas] text-[CanvasText]"
                  >
                    Music &amp; Audio
                  </option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="prod-icon"
                  className="theme-text-primary text-xs font-bold"
                >
                  Brand Icon
                </label>
                <select
                  id="prod-icon"
                  value={editing.icon_key}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      icon_key: e.target.value as BrandIconKey,
                    })
                  }
                  className="glass-inset theme-text-primary h-10 rounded-xl px-3 text-sm font-medium"
                >
                  {Object.keys(ICON_PRESETS).map((key) => (
                    <option
                      key={key}
                      value={key}
                      className="bg-[Canvas] text-[CanvasText]"
                    >
                      {key}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="prod-badge"
                  className="theme-text-primary text-xs font-bold"
                >
                  Badge Pill
                </label>
                <input
                  id="prod-badge"
                  value={editing.badge ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, badge: e.target.value })
                  }
                  className="glass-inset theme-text-primary h-10 rounded-xl px-3 text-sm font-medium"
                />
              </div>

              <div className="flex items-center gap-2 pt-5">
                <input
                  id="prod-active"
                  type="checkbox"
                  checked={editing.is_active !== false}
                  onChange={(e) =>
                    setEditing({ ...editing, is_active: e.target.checked })
                  }
                  className="h-4 w-4 rounded"
                />
                <label
                  htmlFor="prod-active"
                  className="theme-text-primary text-xs font-bold"
                >
                  Active (visible on storefront)
                </label>
              </div>

              <div className="flex flex-col gap-1 sm:col-span-2">
                <label
                  htmlFor="prod-tagline"
                  className="theme-text-primary text-xs font-bold"
                >
                  Tagline
                </label>
                <input
                  id="prod-tagline"
                  value={editing.tagline}
                  onChange={(e) =>
                    setEditing({ ...editing, tagline: e.target.value })
                  }
                  className="glass-inset theme-text-primary h-10 rounded-xl px-3 text-sm font-medium"
                />
              </div>

              <div className="flex flex-col gap-1 sm:col-span-2">
                <label
                  htmlFor="prod-desc"
                  className="theme-text-primary text-xs font-bold"
                >
                  Full Description
                </label>
                <textarea
                  id="prod-desc"
                  rows={2}
                  value={editing.description}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                  className="glass-inset theme-text-primary rounded-xl p-3 text-sm font-medium"
                />
              </div>

              <div className="flex flex-col gap-1 sm:col-span-2">
                <label
                  htmlFor="prod-features"
                  className="theme-text-primary text-xs font-bold"
                >
                  Feature Bullets (one per line)
                </label>
                <textarea
                  id="prod-features"
                  rows={3}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="glass-inset theme-text-primary rounded-xl p-3 text-xs font-medium"
                />
              </div>
            </div>

            {/* Duration Variants Editor */}
            <div className="mt-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="theme-text-primary text-sm font-extrabold">
                    Duration Variants &amp; BDT ৳ Pricing
                  </h3>
                  <p className="theme-text-muted text-[11px]">
                    Starting price updates automatically to the lowest variant.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 3, 6, 12].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => addVariantPreset(m)}
                      className="glass-pill theme-text-accent rounded-full px-3 py-1 text-[11px] font-bold"
                    >
                      + {m === 12 ? '1Y' : `${m}M`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {editing.variants.map((v, idx) => (
                  <div
                    key={v.id}
                    className="glass-inset grid grid-cols-1 gap-2.5 rounded-2xl p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-3">
                      <label className="theme-text-muted block text-[10px] font-bold uppercase">
                        Label
                      </label>
                      <input
                        value={v.label}
                        onChange={(e) =>
                          updateVariant(idx, { label: e.target.value })
                        }
                        className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-2.5 text-xs font-bold"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="theme-text-muted block text-[10px] font-bold uppercase">
                        Price (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={v.price_bdt}
                        onChange={(e) =>
                          updateVariant(idx, {
                            price_bdt: Number(e.target.value) || 0,
                          })
                        }
                        className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-2.5 text-xs font-extrabold"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="theme-text-muted block text-[10px] font-bold uppercase">
                        Regular (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={v.original_price_bdt ?? ''}
                        onChange={(e) =>
                          updateVariant(idx, {
                            original_price_bdt: e.target.value
                              ? Number(e.target.value)
                              : undefined,
                          })
                        }
                        className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-2.5 text-xs font-medium"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="theme-text-muted block text-[10px] font-bold uppercase">
                        Access Type
                      </label>
                      <select
                        value={v.delivery_type}
                        onChange={(e) =>
                          updateVariant(idx, {
                            delivery_type: e.target.value as DeliveryType,
                          })
                        }
                        className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-2 text-xs font-bold"
                      >
                        {DELIVERY_OPTIONS.map((opt) => (
                          <option
                            key={opt}
                            value={opt}
                            className="bg-[Canvas] text-[CanvasText]"
                          >
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => updateVariant(idx, { is_default: true })}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          v.is_default
                            ? 'bg-indigo-600 text-white'
                            : 'glass-pill theme-text-muted'
                        }`}
                      >
                        {v.is_default ? 'Default' : 'Set Default'}
                      </button>

                      {editing.variants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeVariant(idx)}
                          aria-label={`Remove variant ${v.label}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-rose-500 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="glass-pill theme-text-secondary rounded-full px-5 py-2.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
              >
                {saving && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>{saving ? 'Saving...' : 'Save Subscription'}</span>
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
