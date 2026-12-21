'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefCallback,
} from 'react';
import { getDefaultVariant } from '@/data/products';
import type { Product } from '@/types/store';

/** Starting price the customer pays for the default plan variant. */
export function priceOf(product: Product): number {
  const variant = getDefaultVariant(product);
  return variant?.price_bdt ?? product.starting_price_bdt;
}

/** Repeat a list until it has `count` entries (rails look best full). */
export function fillTo<T>(list: T[], count: number): T[] {
  if (list.length === 0 || count <= 0) return [];
  return Array.from({ length: count }, (_, i) => list[i % list.length]);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

/** Width of an element, kept current with a ResizeObserver (SSR-safe). */
export function useElementWidth<T extends HTMLElement>(): [
  RefCallback<T>,
  number,
] {
  const [width, setWidth] = useState(0);
  const node = useRef<T | null>(null);
  const observer = useRef<ResizeObserver | null>(null);

  const watch = useCallback((el: T) => {
    observer.current?.disconnect();
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver !== 'undefined') {
      observer.current = new ResizeObserver(([entry]) => {
        if (entry) setWidth(entry.contentRect.width);
      });
      observer.current.observe(el);
    }
  }, []);

  const ref = useCallback(
    (el: T | null) => {
      node.current = el;
      if (el) {
        watch(el);
      } else {
        observer.current?.disconnect();
        observer.current = null;
      }
    },
    [watch]
  );

  useEffect(() => {
    // React StrictMode runs cleanup once on mount without detaching the ref.
    if (node.current && !observer.current) {
      watch(node.current);
    }
    return () => {
      observer.current?.disconnect();
      observer.current = null;
    };
  }, [watch]);

  return [ref, width];
}
