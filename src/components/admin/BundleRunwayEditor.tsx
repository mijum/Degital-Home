'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  BundleDeviceScene,
  resolveSetup,
} from '@/components/showcase/BundleDeviceScene';
import {
  DEFAULT_BUNDLE_RUNWAY,
  DEFAULT_PIN_POSITIONS,
  RUNWAY_LIMITS,
} from '@/data/bundle-runway';
import { clamp } from '@/components/showcase/showcaseUtils';
import { formatBDT } from '@/data/products';
import type { BundleRunwaySettings, BundleSetup, Product } from '@/types/store';

const LABEL = 'theme-text-primary block text-xs font-bold';
const INPUT =
  'glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium';
const ICON_BUTTON =
  'theme-text-muted grid h-7 w-7 place-items-center rounded-full transition-colors hover:text-[var(--accent-color)] disabled:opacity-30';
const SLOT_NAMES = ['Main screen', 'Tablet', 'Phone'];

const roundPct = (value: number) => Math.round(clamp(value, 0, 100) * 10) / 10;

interface BundleRunwayEditorProps {
  value: BundleRunwaySettings;
  onChange: React.Dispatch<React.SetStateAction<BundleRunwaySettings>>;
  products: Product[];
}

/**
 * Editor for the home page's Bundle Runway: the setups, the plans and pins inside each one, and the
 * section's texts and timing. Only edits form state; the page's Publish button saves it.
 */
export function BundleRunwayEditor({ value, onChange, products }: BundleRunwayEditorProps) {
  const [selectedId, setSelectedId] = useState(value.setups[0]?.id ?? '');
  const setup = value.setups.find((s) => s.id === selectedId) ?? value.setups[0];

  const patch = (changes: Partial<BundleRunwaySettings>) =>
    onChange((prev) => ({ ...prev, ...changes }));
  const patchSetup = (id: string, changes: Partial<BundleSetup>) =>
    onChange((prev) => ({
      ...prev,
      setups: prev.setups.map((s) => (s.id === id ? { ...s, ...changes } : s)),
    }));

  const move = (index: number, delta: -1 | 1) => {
    const setups = [...value.setups];
    [setups[index], setups[index + delta]] = [setups[index + delta], setups[index]];
    patch({ setups });
  };

  const visibleFirst = [...products].sort(
    (a, b) => Number(b.is_active !== false) - Number(a.is_active !== false)
  );
  const canAdd =
    value.setups.length < RUNWAY_LIMITS.maxSetups &&
    products.length >= RUNWAY_LIMITS.itemsPerSetup;
  const addSetup = () => {
    const id = `setup-${Date.now().toString(36)}`;
    patch({
      setups: [
        ...value.setups,
        {
          id,
          title: 'New Setup',
          subtitle: 'Describe who this setup is for',
          tag: 'New',
          screen: 'tv',
          is_active: true,
          items: visibleFirst.slice(0, RUNWAY_LIMITS.itemsPerSetup).map((product, i) => ({
            product_id: product.id,
            label: SLOT_NAMES[i],
            ...DEFAULT_PIN_POSITIONS[i],
          })),
        },
      ],
    });
    setSelectedId(id);
  };

  const removeSetup = (index: number) => {
    const setups = value.setups.filter((_, i) => i !== index);
    patch({ setups });
    setSelectedId(setups[Math.min(index, setups.length - 1)].id);
  };

  /** Why shoppers cannot see a setup, or null when they can. */
  const hiddenReason = (s: BundleSetup): string | null => {
    if (!s.is_active) return 'Hidden';
    for (const item of s.items) {
      const product = products.find((p) => p.id === item.product_id);
      if (!product) return 'Not shown: one of its plans was deleted';
      if (product.is_active === false) return `Not shown: ${product.short_name} is hidden`;
    }
    return null;
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-4">
        <section className="glass-card space-y-3 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="theme-text-primary text-sm font-extrabold">
              Setups ({value.setups.length})
            </h2>
            <button
              type="button"
              onClick={addSetup}
              disabled={!canAdd}
              title={canAdd ? undefined : `At most ${RUNWAY_LIMITS.maxSetups} setups`}
              className="glass-pill theme-text-accent inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-transform active:scale-[0.97] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Setup
            </button>
          </div>
          <ol className="space-y-2">
            {value.setups.map((s, index) => {
              const reason = hiddenReason(s);
              const selected = s.id === setup?.id;
              return (
                <li
                  key={s.id}
                  className={`glass-inset flex items-center gap-1 rounded-2xl py-2 pl-3 pr-2 ${
                    selected ? 'ring-2 ring-[var(--brand-primary)]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    aria-current={selected ? 'true' : undefined}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span
                      className={`theme-text-primary block truncate text-xs font-extrabold ${
                        reason ? 'opacity-60' : ''
                      }`}
                    >
                      {index + 1}. {s.title || 'Untitled'}
                    </span>
                    <span
                      className={`block truncate text-[11px] font-medium ${
                        reason ? 'text-amber-500' : 'theme-text-muted'
                      }`}
                    >
                      {reason ?? s.tag}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={`Move ${s.title} up`}
                    className={ICON_BUTTON}
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === value.setups.length - 1}
                    aria-label={`Move ${s.title} down`}
                    className={ICON_BUTTON}
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => patchSetup(s.id, { is_active: !s.is_active })}
                    aria-pressed={s.is_active}
                    aria-label={`Show ${s.title} on the home page`}
                    className={ICON_BUTTON}
                  >
                    {s.is_active ? (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSetup(index)}
                    disabled={value.setups.length === 1}
                    aria-label={`Delete ${s.title}`}
                    className={`${ICON_BUTTON} hover:text-rose-500`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="theme-text-muted text-[11px]">
            Nothing changes on the site until you press Publish Changes.
          </p>
        </section>

        <SectionFields value={value} patch={patch} />
      </div>

      {setup && (
        <SetupFields
          key={setup.id}
          setup={setup}
          products={visibleFirst}
          hiddenReason={hiddenReason(setup)}
          onChange={(changes) => patchSetup(setup.id, changes)}
        />
      )}
    </div>
  );
}

function SectionFields({
  value,
  patch,
}: {
  value: BundleRunwaySettings;
  patch: (changes: Partial<BundleRunwaySettings>) => void;
}) {
  const sliders = [
    {
      key: 'autoplay_ms',
      label: 'Time per setup',
      limits: RUNWAY_LIMITS.autoplayMs,
      text: `${value.autoplay_ms / 1000} s`,
    },
    {
      key: 'zoom_scale',
      label: 'Zoom when opened',
      limits: RUNWAY_LIMITS.zoomScale,
      text: `${Math.round(value.zoom_scale * 100)}%`,
    },
    {
      key: 'pin_delay_ms',
      label: 'Pins appear after',
      limits: RUNWAY_LIMITS.pinDelayMs,
      text: `${value.pin_delay_ms / 1000} s`,
    },
  ] as const;

  return (
    <section className="glass-card space-y-4 rounded-3xl p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="theme-text-primary text-sm font-extrabold">Whole Section</h2>
        <button
          type="button"
          onClick={() =>
            patch({
              autoplay_ms: DEFAULT_BUNDLE_RUNWAY.autoplay_ms,
              zoom_scale: DEFAULT_BUNDLE_RUNWAY.zoom_scale,
              pin_delay_ms: DEFAULT_BUNDLE_RUNWAY.pin_delay_ms,
            })
          }
          className="theme-text-accent inline-flex items-center gap-1 text-[11px] font-bold"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Default motion
        </button>
      </div>

      {(
        [
          ['enabled', 'Show this section'],
          ['hide_on_mobile', 'Hide on phones'],
        ] as const
      ).map(([key, label]) => (
        <label
          key={key}
          className="glass-inset flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3"
        >
          <span className="theme-text-primary text-xs font-bold">{label}</span>
          <input
            type="checkbox"
            checked={value[key]}
            onChange={(e) => patch({ [key]: e.target.checked })}
          />
        </label>
      ))}

      <div>
        <label htmlFor="rw-eyebrow" className={LABEL}>
          Small Label
        </label>
        <input
          id="rw-eyebrow"
          maxLength={40}
          value={value.eyebrow}
          onChange={(e) => patch({ eyebrow: e.target.value })}
          className={INPUT}
        />
      </div>
      <div>
        <label htmlFor="rw-heading" className={LABEL}>
          Heading
        </label>
        <input
          id="rw-heading"
          maxLength={80}
          value={value.heading}
          onChange={(e) => patch({ heading: e.target.value })}
          className={INPUT}
        />
      </div>
      <div>
        <label htmlFor="rw-description" className={LABEL}>
          Description
        </label>
        <textarea
          id="rw-description"
          rows={3}
          maxLength={300}
          value={value.description}
          onChange={(e) => patch({ description: e.target.value })}
          className="glass-inset theme-text-primary mt-1 w-full rounded-xl p-3 text-xs font-medium"
        />
      </div>

      {sliders.map(({ key, label, limits, text }) => (
        <div key={key}>
          <label htmlFor={`rw-${key}`} className={`${LABEL} flex justify-between`}>
            <span>{label}</span>
            <span className="theme-text-accent tabular-nums">{text}</span>
          </label>
          <input
            id={`rw-${key}`}
            type="range"
            min={limits.min}
            max={limits.max}
            step={limits.step}
            value={value[key]}
            onChange={(e) => patch({ [key]: Number(e.target.value) })}
            className="mt-2 w-full accent-[var(--brand-primary)]"
          />
        </div>
      ))}
    </section>
  );
}

function SetupFields({
  setup,
  products,
  hiddenReason,
  onChange,
}: {
  setup: BundleSetup;
  products: Product[];
  hiddenReason: string | null;
  onChange: (changes: Partial<BundleSetup>) => void;
}) {
  const [pin, setPin] = useState(0);
  const bundle = resolveSetup(setup, products);

  const patchItem = (index: number, changes: Partial<BundleSetup['items'][number]>) =>
    onChange({
      items: setup.items.map((item, i) => (i === index ? { ...item, ...changes } : item)),
    });
  const nudgePin = (index: number, dx: number, dy: number) =>
    patchItem(index, {
      x_pct: roundPct(setup.items[index].x_pct + dx),
      y_pct: roundPct(setup.items[index].y_pct + dy),
    });

  return (
    <section className="glass-card grid grid-cols-1 gap-6 rounded-3xl p-5 lg:col-span-8 xl:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-4">
        <h2 className="theme-text-primary text-sm font-extrabold">
          Edit: {setup.title || 'Untitled'}
        </h2>
        {hiddenReason && (
          <p className="flex items-center gap-2 rounded-2xl bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-500">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hiddenReason === 'Hidden' ? 'This setup is switched off.' : `${hiddenReason}.`}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="rw-title" className={LABEL}>
              Title
            </label>
            <input
              id="rw-title"
              maxLength={60}
              value={setup.title}
              onChange={(e) => onChange({ title: e.target.value })}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="rw-tag" className={LABEL}>
              Tag
            </label>
            <input
              id="rw-tag"
              maxLength={40}
              value={setup.tag}
              onChange={(e) => onChange({ tag: e.target.value })}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="rw-screen" className={LABEL}>
              Main Screen
            </label>
            <select
              id="rw-screen"
              value={setup.screen}
              onChange={(e) => onChange({ screen: e.target.value as BundleSetup['screen'] })}
              className={INPUT}
            >
              <option value="tv">TV</option>
              <option value="laptop">Laptop</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="rw-subtitle" className={LABEL}>
              Subtitle
            </label>
            <input
              id="rw-subtitle"
              maxLength={120}
              value={setup.subtitle}
              onChange={(e) => onChange({ subtitle: e.target.value })}
              className={INPUT}
            />
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="theme-text-primary mb-2 text-xs font-extrabold">
            Plans in this setup
          </legend>
          {setup.items.map((item, index) => {
            const known = products.some((p) => p.id === item.product_id);
            const slot = SLOT_NAMES[index];
            return (
              <div
                key={slot}
                className={`glass-inset rounded-2xl p-3 ${
                  pin === index ? 'ring-1 ring-[var(--brand-primary)]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="theme-text-primary flex items-center gap-2 text-xs font-extrabold">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-slate-950 text-[10px] font-black text-white">
                      {index + 1}
                    </span>
                    {slot}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPin(index)}
                    aria-pressed={pin === index}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      pin === index ? 'brand-cta text-white' : 'glass-pill theme-text-secondary'
                    }`}
                  >
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {pin === index ? 'Moving pin' : 'Move pin'}
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                  <select
                    aria-label={`${slot} plan`}
                    value={known ? item.product_id : ''}
                    onChange={(e) => patchItem(index, { product_id: e.target.value })}
                    className={INPUT}
                  >
                    {!known && (
                      <option value="" disabled>
                        Deleted plan: choose another
                      </option>
                    )}
                    {products.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={setup.items.some(
                          (other, i) => i !== index && other.product_id === p.id
                        )}
                      >
                        {p.name} · {formatBDT(p.starting_price_bdt)}
                        {p.is_active === false ? ' (hidden)' : ''}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={`${slot} label`}
                    placeholder="Label, e.g. Living Room TV"
                    maxLength={40}
                    value={item.label}
                    onChange={(e) => patchItem(index, { label: e.target.value })}
                    className={INPUT}
                  />
                </div>
              </div>
            );
          })}
        </fieldset>
        <p className="theme-text-muted text-[11px]">
          Names, prices and pictures come from your products. The total is their sum, without a
          discount.
        </p>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="theme-text-primary text-xs font-extrabold">Preview</h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                items: setup.items.map((item, i) => ({ ...item, ...DEFAULT_PIN_POSITIONS[i] })),
              })
            }
            className="theme-text-accent inline-flex items-center gap-1 text-[11px] font-bold"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset pins
          </button>
        </div>
        {bundle ? (
          <div
            data-testid="runway-preview"
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              patchItem(pin, {
                x_pct: roundPct(((e.clientX - box.left) / box.width) * 100),
                y_pct: roundPct(((e.clientY - box.top) / box.height) * 100),
              });
            }}
            className="relative mx-auto h-[454px] w-full max-w-[330px] cursor-crosshair"
          >
            <BundleDeviceScene bundle={bundle} isCenter zoomed={false} />
            {setup.items.map((item, index) => (
              <button
                key={SLOT_NAMES[index]}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPin(index);
                }}
                onKeyDown={(e) => {
                  const step = {
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                  }[e.key];
                  if (!step) return;
                  e.preventDefault();
                  setPin(index);
                  nudgePin(index, step[0], step[1]);
                }}
                aria-label={`Pin ${index + 1}, ${SLOT_NAMES[index]}: ${item.x_pct}% across, ${item.y_pct}% down. Arrow keys move it.`}
                style={{ left: `${item.x_pct}%`, top: `${item.y_pct}%` }}
                className={`absolute z-30 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/85 text-[11px] font-black text-white shadow-lg ${
                  pin === index
                    ? 'bg-[var(--brand-primary)] ring-4 ring-white/40'
                    : 'bg-slate-950/90'
                }`}
              >
                {index + 1}
              </button>
            ))}
          </div>
        ) : (
          <p className="glass-inset theme-text-muted rounded-2xl p-6 text-center text-xs font-semibold">
            One of these plans was deleted. Choose another plan to see the preview.
          </p>
        )}
        <p className="theme-text-muted mt-2 text-[11px]">
          Click the preview to place pin {pin + 1}. Shoppers see the pins after they open a setup.
        </p>
      </div>
    </section>
  );
}
