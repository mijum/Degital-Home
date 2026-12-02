'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CornerDownLeft,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { useCart } from '@/context/CartContext';
import { PRODUCTS, formatBDT } from '@/data/products';
import { filterSpotlightProducts } from '@/lib/liquid-glass';
import type { Product } from '@/types/store';

interface SpotlightCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  products?: Product[];
}

export function SpotlightCommandPalette({
  isOpen,
  onClose,
  products = PRODUCTS,
}: SpotlightCommandPaletteProps) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const shouldReduceMotion = Boolean(useReducedMotion());
  const { addItem, searchQuery, setSearchQuery } = useCart();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const filteredProducts = useMemo(
    () => filterSpotlightProducts(products, query),
    [products, query]
  );

  const safeIndex =
    filteredProducts.length > 0
      ? Math.min(activeIndex, filteredProducts.length - 1)
      : 0;

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (filteredProducts.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filteredProducts.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex(
          (prev) =>
            (prev - 1 + filteredProducts.length) % filteredProducts.length
        );
      } else if (event.key === 'Enter') {
        const selected = filteredProducts[safeIndex];
        if (selected) {
          event.preventDefault();
          onClose();
          router.push(`/products/${selected.slug}`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredProducts, safeIndex, onClose, router]);

  const handleSelectProduct = (product: Product) => {
    onClose();
    router.push(`/products/${product.slug}`);
  };

  const handleQuickAdd = (
    event: React.MouseEvent<HTMLButtonElement>,
    product: Product
  ) => {
    event.stopPropagation();
    addItem(product);
  };

  const handleApplyCatalogFilter = () => {
    setSearchQuery(query);
    onClose();
    router.push('/products');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Spotlight subscription search"
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24"
        >
          {/* Translucent scrim backdrop */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
          />

          {/* Centered Frosted-Glass Command Palette (glass-lg) */}
          <motion.div
            initial={
              shouldReduceMotion
                ? false
                : { opacity: 0, scale: 0.96, y: -12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              shouldReduceMotion
                ? undefined
                : { opacity: 0, scale: 0.96, y: -10 }
            }
            transition={{
              type: 'spring',
              stiffness: 420,
              damping: 32,
              mass: 0.8,
            }}
            className="relative z-10 w-full max-w-2xl"
          >
            <GlassCard
              tier="lg"
              interactive={true}
              className="overflow-hidden rounded-3xl p-0"
            >
              {/* Top Search Bar Input */}
              <div className="theme-divider relative z-10 flex items-center gap-3 border-b px-5 py-4">
                <Search
                  className="theme-text-accent h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <label htmlFor={inputId} className="visually-hidden">
                  Filter subscriptions by name, category, or price
                </label>
                <input
                  ref={inputRef}
                  id={inputId}
                  data-testid="spotlight-search-input"
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder="Search Netflix 4K, ChatGPT Plus, Claude Pro, Gemini 2TB, Spotify..."
                  className="theme-text-primary flex-1 bg-transparent text-sm font-semibold placeholder:text-slate-400 focus:outline-none sm:text-base"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setActiveIndex(0);
                      inputRef.current?.focus();
                    }}
                    className="glass-sm theme-text-secondary rounded-full px-2.5 py-1 text-xs font-semibold transition hover:opacity-90"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close search palette"
                  className="glass-sm theme-text-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition hover:scale-105"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Quick Category Filter Chips */}
              <div className="theme-divider relative z-10 flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="theme-text-muted mr-1 font-semibold">
                    Quick jump:
                  </span>
                  {['Netflix', 'ChatGPT', 'Gemini', 'Claude', 'Spotify'].map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setQuery(preset);
                          setActiveIndex(0);
                          inputRef.current?.focus();
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                          query.toLowerCase() === preset.toLowerCase()
                            ? 'bg-indigo-600 text-white'
                            : 'glass-inset theme-text-secondary hover:text-indigo-500'
                        }`}
                      >
                        {preset}
                      </button>
                    )
                  )}
                </div>
                <span className="theme-text-muted hidden items-center gap-1 font-medium sm:inline-flex">
                  <Sparkles className="h-3 w-3 text-indigo-400" aria-hidden="true" />
                  <span>{filteredProducts.length} plans in BDT ৳</span>
                </span>
              </div>

              {/* Results List */}
              <div
                role="listbox"
                aria-label="Matching subscriptions"
                className="custom-scrollbar relative z-10 max-h-[370px] overflow-y-auto p-3"
              >
                {filteredProducts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                    <p className="theme-text-primary text-sm font-bold">
                      No subscriptions matched &ldquo;{query}&rdquo;
                    </p>
                    <p className="theme-text-muted mt-1 text-xs">
                      Try searching for Streaming, AI &amp; Productivity, Music,
                      or a brand name.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setActiveIndex(0);
                      }}
                      className="mt-4 rounded-full bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
                    >
                      Show All Subscriptions
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-1.5">
                    {filteredProducts.map((product, index) => {
                      const isSelected = index === safeIndex;
                      return (
                        <li
                          key={product.id}
                          role="option"
                          aria-selected={isSelected}
                        >
                          <div
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={() => handleSelectProduct(product)}
                            className={`group flex cursor-pointer items-center justify-between gap-3 rounded-2xl p-3 transition ${
                              isSelected
                                ? 'glass-sm ring-1 ring-indigo-500/40'
                                : 'hover:bg-slate-500/10'
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3.5">
                              <div
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${product.brand_gradient} text-white shadow-md transition-transform duration-200 group-hover:scale-105`}
                              >
                                <BrandIcon
                                  iconKey={product.icon_key}
                                  className="h-5 w-5"
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="theme-text-primary truncate text-sm font-extrabold">
                                    {product.name}
                                  </span>
                                  <span className="theme-text-muted text-xs font-semibold">
                                    · {product.category}
                                  </span>
                                </div>
                                <p className="theme-text-secondary truncate text-xs font-medium">
                                  {product.tagline}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2.5">
                              <div className="text-right">
                                <span className="theme-text-accent block text-sm font-extrabold tabular-nums">
                                  {formatBDT(product.starting_price_bdt)}
                                  <span className="theme-text-muted text-[11px] font-semibold">
                                    {product.billing_cycle_label}
                                  </span>
                                </span>
                                <span className="theme-text-muted block text-[10px] font-medium">
                                  {product.variants.length} plans
                                </span>
                              </div>

                              <motion.button
                                type="button"
                                whileTap={
                                  shouldReduceMotion
                                    ? undefined
                                    : { scale: 0.94 }
                                }
                                onClick={(event) =>
                                  handleQuickAdd(event, product)
                                }
                                aria-label={`Quick add ${product.name} to cart`}
                                className="glass-sm theme-text-primary inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-bold transition hover:bg-indigo-600 hover:text-white"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">Add</span>
                              </motion.button>

                              <ArrowRight
                                className={`h-4 w-4 transition-transform ${
                                  isSelected
                                    ? 'theme-text-accent translate-x-0.5'
                                    : 'theme-text-muted opacity-50'
                                }`}
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Footer keyboard hints */}
              <div className="theme-divider relative z-10 flex items-center justify-between border-t px-5 py-3 text-xs">
                <div className="theme-text-muted flex items-center gap-3 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="glass-inset rounded px-1.5 py-0.5 text-[10px] font-bold">
                      ↑↓
                    </kbd>
                    <span>Navigate</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="glass-inset inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold">
                      <CornerDownLeft className="h-2.5 w-2.5" aria-hidden="true" />
                    </kbd>
                    <span>Open Plan</span>
                  </span>
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    <kbd className="glass-inset rounded px-1.5 py-0.5 text-[10px] font-bold">
                      Esc
                    </kbd>
                    <span>Close</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleApplyCatalogFilter}
                  className="theme-text-accent inline-flex items-center gap-1 font-bold hover:underline"
                >
                  <span>
                    {query || searchQuery
                      ? `Filter catalog by "${query || searchQuery}"`
                      : 'Browse full catalog'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </GlassCard>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
