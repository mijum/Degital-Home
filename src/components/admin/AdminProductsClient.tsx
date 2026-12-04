'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Edit3,
  FolderOpen,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BrandIcon, getProductBannerSrc } from '@/components/ui/BrandIcon';
import { MediaLibraryModal } from '@/components/admin/MediaLibraryModal';
import { formatBDT } from '@/data/products';
import type {
  AccessTierCopy,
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

function createBlankProduct(seedSuffix?: string): Product {
  const stamp = seedSuffix ?? String(Date.now());
  const id = `prod_${stamp}`;
  return {
    id,
    slug: `new-plan-${stamp.slice(-4)}`,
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
        id: `var_${stamp}_1m`,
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
  initialOpenNew?: boolean;
  initialSeedSuffix?: string;
}

export function AdminProductsClient({
  initialProducts,
  initialOpenNew = false,
  initialSeedSuffix,
}: AdminProductsClientProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const variantSeqRef = useRef(0);

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [editing, setEditing] = useState<Product | null>(() =>
    initialOpenNew ? createBlankProduct(initialSeedSuffix) : null
  );
  const [featuresText, setFeaturesText] = useState(() =>
    initialOpenNew
      ? 'Instant WhatsApp delivery\nFull-period replacement warranty'
      : ''
  );
  const [sharedFeaturesText, setSharedFeaturesText] = useState('');
  const [privateFeaturesText, setPrivateFeaturesText] = useState('');
  const [accessCopyTab, setAccessCopyTab] = useState<'shared' | 'private'>('shared');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    'icon' | 'thumbnail' | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<
    'icon' | 'thumbnail' | null
  >(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const iconFileInputRef = useRef<HTMLInputElement>(null);
  const thumbFileInputRef = useRef<HTMLInputElement>(null);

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
    setUploadingField(null);
    setAccessCopyTab('shared');
    setEditing({
      ...product,
      shared_copy: product.shared_copy ? { ...product.shared_copy } : undefined,
      private_copy: product.private_copy ? { ...product.private_copy } : undefined,
      variants: product.variants.map((v) => ({ ...v })),
    });
    setFeaturesText(product.features.join('\n'));
    setSharedFeaturesText(product.shared_copy?.features?.join('\n') ?? '');
    setPrivateFeaturesText(product.private_copy?.features?.join('\n') ?? '');
  };

  useEffect(() => {
    if (!initialOpenNew || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') {
      params.delete('new');
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        '',
        window.location.pathname + (nextSearch ? `?${nextSearch}` : '')
      );
    }
  }, [initialOpenNew]);

  const handleMediaUpload = async (
    kind: 'icon' | 'thumbnail',
    file: File | undefined
  ) => {
    if (!file || !editing) return;
    setErrorMessage('');
    setUploadingField(kind);

    try {
      const formData = new FormData();
      formData.append('kind', kind);
      formData.append('file', file);

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.url) {
        setErrorMessage(json.error || `Failed to upload ${kind} image.`);
        return;
      }

      setEditing((prev) => {
        if (!prev) return prev;
        return kind === 'icon'
          ? { ...prev, icon_url: json.url }
          : { ...prev, thumbnail_url: json.url };
      });
    } catch {
      setErrorMessage(`Network error while uploading ${kind} image.`);
    } finally {
      setUploadingField(null);
    }
  };

  const handleToggleActive = async (product: Product) => {
    const previousActive = product.is_active;
    const nextActive = product.is_active === false;
    setActionError('');
    setStatusMessage('');
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, is_active: nextActive } : p))
    );
    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === product.id ? { ...p, is_active: previousActive } : p
          )
        );
        setActionError(
          json.error || `Failed to update "${product.name}" visibility.`
        );
        return;
      }
      setStatusMessage(
        `${product.name} ${nextActive ? 'activated' : 'hidden'} on storefront.`
      );
      router.refresh();
    } catch {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, is_active: previousActive } : p
        )
      );
      setActionError(`Network error while updating "${product.name}".`);
    }
  };

  const handleDelete = async (product: Product) => {
    setActionError('');
    setStatusMessage('');
    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: 'DELETE',
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(json.error || `Failed to delete "${product.name}".`);
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setSelectedIds((prev) => prev.filter((id) => id !== product.id));
      setStatusMessage(`Deleted "${product.name}".`);
      router.refresh();
    } catch {
      setActionError(`Network error while deleting "${product.name}".`);
    }
  };

  const handleDuplicate = async (product: Product) => {
    setActionError('');
    setStatusMessage('');
    const stamp = Date.now().toString().slice(-4);
    const clonedId = `prod_${Date.now()}`;
    const cloned: Product = {
      ...product,
      id: clonedId,
      slug: `${product.slug}-copy-${stamp}`,
      name: `${product.name} (Copy)`,
      short_name: `${product.short_name} Copy`,
      sort_order: products.length + 1,
      variants: product.variants.map((v, idx) => ({
        ...v,
        id: `var_${clonedId}_${idx + 1}`,
        product_id: clonedId,
      })),
    };
    try {
      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cloned),
      });
      const json = (await res.json().catch(() => ({}))) as {
        product?: Product;
        error?: string;
      };
      if (!res.ok || !json.product) {
        setActionError(json.error || `Failed to duplicate "${product.name}".`);
        return;
      }
      setProducts((prev) => [...prev, json.product!]);
      setStatusMessage(`Duplicated "${product.name}".`);
      router.refresh();
    } catch {
      setActionError(`Network error while duplicating "${product.name}".`);
    }
  };

  const moveProduct = async (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= products.length) return;
    setActionError('');
    setStatusMessage('');
    const reordered = [...products];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const orderedIds = reordered.map((p) => p.id);
    const previous = products;
    setProducts(reordered.map((p, i) => ({ ...p, sort_order: i + 1 })));
    try {
      const res = await fetch('/api/admin/products/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder', orderedIds }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        products?: Product[];
        error?: string;
      };
      if (!res.ok || !json.products) {
        setProducts(previous);
        setActionError(json.error || 'Failed to reorder subscriptions.');
        return;
      }
      setProducts(json.products);
      setStatusMessage(`Updated catalog display order.`);
      router.refresh();
    } catch {
      setProducts(previous);
      setActionError('Network error while reordering subscriptions.');
    }
  };

  const handleBulkAction = async (
    action: 'activate' | 'deactivate' | 'delete'
  ) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setActionError('');
    setStatusMessage('');
    try {
      const res = await fetch('/api/admin/products/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ids: selectedIds }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        products?: Product[];
        error?: string;
      };
      if (!res.ok || !json.products) {
        setActionError(json.error || 'Bulk action failed.');
        return;
      }
      setProducts(json.products);
      setSelectedIds([]);
      setStatusMessage(
        action === 'activate'
          ? 'Selected subscriptions activated.'
          : action === 'deactivate'
            ? 'Selected subscriptions hidden.'
            : 'Selected subscriptions deleted.'
      );
      router.refresh();
    } catch {
      setActionError('Network error during bulk action.');
    } finally {
      setBulkBusy(false);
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

    const buildTierCopy = (
      raw: AccessTierCopy | undefined,
      rawFeaturesText: string
    ): AccessTierCopy | undefined => {
      const desc = raw?.description?.trim() || undefined;
      const dev = raw?.devices?.trim() || undefined;
      const note = raw?.delivery_note?.trim() || undefined;
      const feats = rawFeaturesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!desc && !dev && !note && feats.length === 0) return undefined;
      return {
        description: desc,
        devices: dev,
        delivery_note: note,
        features: feats.length > 0 ? feats : undefined,
      };
    };

    const preset = ICON_PRESETS[editing.icon_key];
    const payload: Product = {
      ...editing,
      short_name: editing.short_name.trim() || editing.name.trim(),
      brand_color: preset.color,
      brand_gradient: preset.gradient,
      glow_color: preset.glow,
      icon_url: editing.icon_url?.trim() || undefined,
      thumbnail_url: editing.thumbnail_url?.trim() || undefined,
      shared_copy: buildTierCopy(editing.shared_copy, sharedFeaturesText),
      private_copy: buildTierCopy(editing.private_copy, privateFeaturesText),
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

      {actionError && (
        <div
          role="alert"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          <span>{actionError}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 ring-1 ring-indigo-500/30">
          <span className="theme-text-primary text-xs font-extrabold">
            {selectedIds.length} subscription
            {selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkAction('activate')}
              className="rounded-full bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30 transition-transform active:scale-[0.97] disabled:opacity-50"
            >
              Activate Selected
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkAction('deactivate')}
              className="glass-pill theme-text-secondary rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform active:scale-[0.97] disabled:opacity-50"
            >
              Hide Selected
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkAction('delete')}
              className="rounded-full bg-rose-500/15 px-3.5 py-1.5 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30 transition-transform active:scale-[0.97] disabled:opacity-50"
            >
              Delete Selected
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="theme-text-muted px-2 text-xs font-bold hover:underline"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="glass-card rounded-3xl p-5 sm:p-6">
        <div
          tabIndex={0}
          role="region"
          aria-label="Products catalog management table"
          className="custom-scrollbar overflow-x-auto"
        >
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="theme-divider theme-text-muted border-b uppercase tracking-wider">
                <th className="w-8 py-3 pr-2">
                  <input
                    type="checkbox"
                    aria-label="Select all subscriptions"
                    checked={
                      products.length > 0 &&
                      selectedIds.length === products.length
                    }
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? products.map((p) => p.id) : []
                      )
                    }
                  />
                </th>
                <th className="py-3 pr-4 font-bold">Order</th>
                <th className="py-3 pr-4 font-bold">Subscription</th>
                <th className="py-3 pr-4 font-bold">Category</th>
                <th className="py-3 pr-4 font-bold">Starting Price</th>
                <th className="py-3 pr-4 font-bold">Variants</th>
                <th className="py-3 pr-4 font-bold">Active</th>
                <th className="py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400/15">
              {products.map((product, index) => {
                const isActive = product.is_active !== false;
                const isSelected = selectedIds.includes(product.id);
                return (
                  <tr key={product.id}>
                    <td className="py-3.5 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`Select ${product.name}`}
                        checked={isSelected}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked
                              ? [...prev, product.id]
                              : prev.filter((id) => id !== product.id)
                          )
                        }
                      />
                    </td>
                    <td className="py-3.5 pr-3">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => void moveProduct(index, -1)}
                          aria-label={`Move ${product.name} up`}
                          className="glass-inset flex h-7 w-7 items-center justify-center rounded-full disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={index === products.length - 1}
                          onClick={() => void moveProduct(index, 1)}
                          aria-label={`Move ${product.name} down`}
                          className="glass-inset flex h-7 w-7 items-center justify-center rounded-full disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`glossy-medallion flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${product.brand_gradient} text-white shadow-sm`}
                        >
                          <BrandIcon
                            iconKey={product.icon_key}
                            iconUrl={product.icon_url}
                            className="h-5 w-5"
                          />
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getProductBannerSrc(
                            product.icon_key,
                            product.thumbnail_url
                          )}
                          alt={`${product.name} showcase banner`}
                          className="h-10 w-16 shrink-0 rounded-lg object-cover ring-1 ring-white/20"
                        />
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
                      <div className="inline-flex items-center gap-1.5">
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
                          onClick={() => void handleDuplicate(product)}
                          aria-label={`Duplicate ${product.name}`}
                          title="Duplicate subscription"
                          className="glass-inset theme-text-secondary inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.97]"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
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
        className="cart-dialog m-auto w-[min(95vw,860px)] max-h-[90vh] overflow-hidden rounded-[28px] border-0 bg-transparent p-0"
      >
        {editing && (
          <form
            onSubmit={handleSave}
            className="glass-lg glass-grain flex max-h-[90vh] flex-col overflow-hidden rounded-[28px]"
          >
            <div className="theme-divider flex shrink-0 items-center justify-between border-b px-6 py-4 sm:px-7 sm:py-5">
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

            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-7">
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

            {/* Product Media Uploader (Thumbnail & Custom Icon) */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Custom Icon Upload */}
              <div className="glass-inset flex flex-col justify-between gap-3 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="theme-text-primary text-xs font-extrabold">
                      Product Icon
                    </p>
                    <p className="theme-text-muted text-[11px]">
                      PNG, JPG, WebP, GIF, or SVG (max 5 MB)
                    </p>
                  </div>
                  <div
                    className={`glossy-medallion flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${ICON_PRESETS[editing.icon_key].gradient} text-white`}
                  >
                    <BrandIcon
                      iconKey={editing.icon_key}
                      iconUrl={editing.icon_url}
                      className="h-7 w-7"
                    />
                  </div>
                </div>

                <input
                  ref={iconFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleMediaUpload('icon', f);
                  }}
                  className="sr-only"
                  aria-label="Upload custom product icon file"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingField !== null}
                    onClick={() => iconFileInputRef.current?.click()}
                    className="glass-pill theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
                  >
                    {uploadingField === 'icon' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {uploadingField === 'icon' ? 'Uploading...' : 'Upload Icon'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget('icon')}
                    className="glass-pill theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Media Library</span>
                  </button>
                  {editing.icon_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({ ...editing, icon_url: undefined })
                      }
                      className="rounded-full bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-500 hover:bg-rose-500/20"
                    >
                      Use Preset
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  aria-label="Custom icon URL"
                  placeholder="Or paste /api/uploads/... or https://..."
                  value={editing.icon_url ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      icon_url: e.target.value || undefined,
                    })
                  }
                  className="glass-pill theme-text-primary h-9 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>

              {/* Thumbnail Upload */}
              <div className="glass-inset flex flex-col justify-between gap-3 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="theme-text-primary text-xs font-extrabold">
                      Product Thumbnail
                    </p>
                    <p className="theme-text-muted text-[11px]">
                      16:9 banner image shown on cards &amp; product page
                    </p>
                  </div>
                  <div className="glass-pill flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                    {editing.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={editing.thumbnail_url}
                        alt="Thumbnail preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus
                        className="theme-text-muted h-5 w-5"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>

                <input
                  ref={thumbFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void handleMediaUpload('thumbnail', f);
                  }}
                  className="sr-only"
                  aria-label="Upload custom product thumbnail file"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingField !== null}
                    onClick={() => thumbFileInputRef.current?.click()}
                    className="glass-pill theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
                  >
                    {uploadingField === 'thumbnail' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {uploadingField === 'thumbnail'
                        ? 'Uploading...'
                        : 'Upload Thumbnail'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget('thumbnail')}
                    className="glass-pill theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Media Library</span>
                  </button>
                  {editing.thumbnail_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({ ...editing, thumbnail_url: undefined })
                      }
                      className="rounded-full bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-500 hover:bg-rose-500/20"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  aria-label="Thumbnail image URL"
                  placeholder="Or paste /api/uploads/... or https://..."
                  value={editing.thumbnail_url ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      thumbnail_url: e.target.value || undefined,
                    })
                  }
                  className="glass-pill theme-text-primary h-9 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>
            </div>

            {/* Shared vs Private / Personal Access Copy Editor */}
            <div className="glass-inset mt-5 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="theme-text-primary text-xs font-extrabold">
                    Dynamic Access-Tier Copy (Shared Profile vs Private Account)
                  </h3>
                  <p className="theme-text-muted text-[11px]">
                    Shown dynamically on the product page when buyers switch access types. Leave blank to use automatic smart defaults.
                  </p>
                </div>
                <div className="glass-pill inline-flex rounded-full p-1">
                  <button
                    type="button"
                    onClick={() => setAccessCopyTab('shared')}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      accessCopyTab === 'shared'
                        ? 'bg-indigo-600 text-white'
                        : 'theme-text-secondary'
                    }`}
                  >
                    Shared Profile Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessCopyTab('private')}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      accessCopyTab === 'private'
                        ? 'bg-emerald-600 text-white'
                        : 'theme-text-secondary'
                    }`}
                  >
                    Private / Personal Copy
                  </button>
                </div>
              </div>

              {accessCopyTab === 'shared' ? (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="shared-desc"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Shared Profile Description
                    </label>
                    <textarea
                      id="shared-desc"
                      rows={2}
                      placeholder="Dedicated PIN-locked profile on a shared 4K account..."
                      value={editing.shared_copy?.description ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          shared_copy: {
                            ...editing.shared_copy,
                            description: e.target.value,
                          },
                        })
                      }
                      className="glass-pill theme-text-primary mt-1 w-full rounded-xl p-2.5 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="shared-devices"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Devices Allowed Label
                    </label>
                    <input
                      id="shared-devices"
                      type="text"
                      placeholder="e.g. 1 active device at a time"
                      value={editing.shared_copy?.devices ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          shared_copy: {
                            ...editing.shared_copy,
                            devices: e.target.value,
                          },
                        })
                      }
                      className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="shared-note"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Delivery Note
                    </label>
                    <input
                      id="shared-note"
                      type="text"
                      placeholder="e.g. Email, password & 4-digit profile PIN via WhatsApp"
                      value={editing.shared_copy?.delivery_note ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          shared_copy: {
                            ...editing.shared_copy,
                            delivery_note: e.target.value,
                          },
                        })
                      }
                      className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="shared-features"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Shared Feature Highlights (one per line)
                    </label>
                    <textarea
                      id="shared-features"
                      rows={3}
                      placeholder="1 dedicated PIN-locked profile&#10;Do not change account email or password&#10;Full-period replacement warranty"
                      value={sharedFeaturesText}
                      onChange={(e) => setSharedFeaturesText(e.target.value)}
                      className="glass-pill theme-text-primary mt-1 w-full rounded-xl p-2.5 text-xs font-medium"
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="private-desc"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Private / Personal Account Description
                    </label>
                    <textarea
                      id="private-desc"
                      rows={2}
                      placeholder="100% private account or direct upgrade on your own email..."
                      value={editing.private_copy?.description ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          private_copy: {
                            ...editing.private_copy,
                            description: e.target.value,
                          },
                        })
                      }
                      className="glass-pill theme-text-primary mt-1 w-full rounded-xl p-2.5 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="private-devices"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Devices Allowed Label
                    </label>
                    <input
                      id="private-devices"
                      type="text"
                      placeholder="e.g. Multiple devices (full account)"
                      value={editing.private_copy?.devices ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          private_copy: {
                            ...editing.private_copy,
                            devices: e.target.value,
                          },
                        })
                      }
                      className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="private-note"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Delivery Note
                    </label>
                    <input
                      id="private-note"
                      type="text"
                      placeholder="e.g. Private login or direct upgrade on your own email"
                      value={editing.private_copy?.delivery_note ?? ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          private_copy: {
                            ...editing.private_copy,
                            delivery_note: e.target.value,
                          },
                        })
                      }
                      className="glass-pill theme-text-primary mt-1 h-9 w-full rounded-xl px-3 text-xs font-medium"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="private-features"
                      className="theme-text-primary block text-[11px] font-bold"
                    >
                      Private / Personal Feature Highlights (one per line)
                    </label>
                    <textarea
                      id="private-features"
                      rows={3}
                      placeholder="Private workspace or full account control&#10;Change password & manage all profiles&#10;Direct upgrade on your personal email"
                      value={privateFeaturesText}
                      onChange={(e) => setPrivateFeaturesText(e.target.value)}
                      className="glass-pill theme-text-primary mt-1 w-full rounded-xl p-2.5 text-xs font-medium"
                    />
                  </div>
                </div>
              )}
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
            </div>

            <div className="theme-divider flex shrink-0 justify-end gap-2.5 border-t px-6 py-4 sm:px-7">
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

      <MediaLibraryModal
        isOpen={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        title={
          mediaPickerTarget === 'icon'
            ? 'Choose Product Icon'
            : 'Choose Product Thumbnail'
        }
        onSelect={(url) => {
          if (!editing || !mediaPickerTarget) return;
          if (mediaPickerTarget === 'icon') {
            setEditing({ ...editing, icon_url: url });
          } else {
            setEditing({ ...editing, thumbnail_url: url });
          }
          setMediaPickerTarget(null);
        }}
      />
    </div>
  );
}
