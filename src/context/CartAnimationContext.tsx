'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { flushSync } from 'react-dom';
import { getProductBannerSrc } from '@/components/ui/BrandIcon';
import { useCart } from '@/context/CartContext';
import { getDefaultVariant } from '@/data/products';
import type { PlanVariant, Product } from '@/types/store';
import { flyProductToCart } from '@/utils/cartAnimation';

/**
 * Digital subscriptions do not carry a numeric inventory column in this store, so we map
 * `stock_status` to a per-product quantity cap so rapid clicks still reserve stock in flight.
 */
export function getProductStockLimit(product: Product): number {
  return product.stock_status === 'low_stock' ? 5 : 99;
}

/**
 * Validates product & variant identity before any cart operation or animation.
 * Never silently substitutes a different plan when an explicit variant is invalid/mismatched.
 */
function resolveValidatedVariant(
  product: Product | null | undefined,
  explicitVariant?: PlanVariant
): PlanVariant | null {
  if (
    !product ||
    typeof product.id !== 'string' ||
    !product.id.trim() ||
    typeof product.slug !== 'string' ||
    !product.slug.trim() ||
    !Array.isArray(product.variants) ||
    product.variants.length === 0
  ) {
    return null;
  }

  if (explicitVariant !== undefined) {
    const matched = product.variants.find(
      (v) => v.id === explicitVariant.id && v.product_id === product.id
    );
    return matched ?? null;
  }

  const fallback = getDefaultVariant(product);
  if (!fallback || fallback.product_id !== product.id) {
    return null;
  }
  return fallback;
}

export interface AnimateAddOptions {
  product: Product;
  variant?: PlanVariant;
  sourceElement: HTMLElement | null;
  quantity?: number;
  /** The picture that flies to the bag; defaults to the product's showcase banner. */
  imageUrl?: string;
  /** Suppress the celebration toast when adding multiple pieces in a bundle. */
  silent?: boolean;
}

interface CartAnimationContextValue {
  animateAddToCart: (options: AnimateAddOptions) => Promise<boolean>;
}

const CartAnimationContext = createContext<CartAnimationContextValue | undefined>(
  undefined
);

export function CartAnimationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { addItem, items } = useCart();
  const addItemRef = useRef(addItem);
  const itemsRef = useRef(items);
  const reservationsRef = useRef(new Map<string, number>());

  useEffect(() => {
    addItemRef.current = addItem;
    itemsRef.current = items;
  }, [addItem, items]);

  const animateAddToCart = useCallback(
    async ({
      product,
      variant,
      sourceElement,
      quantity = 1,
      imageUrl,
      silent = false,
    }: AnimateAddOptions): Promise<boolean> => {
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return false;
      }

      const chosenVariant = resolveValidatedVariant(product, variant);
      if (!chosenVariant) {
        return false;
      }

      const stockLimit = getProductStockLimit(product);
      if (stockLimit <= 0) return false;

      const cartQuantity = itemsRef.current
        .filter((item) => item.product_id === product.id)
        .reduce((total, item) => total + item.quantity, 0);
      const reservedQuantity = reservationsRef.current.get(product.id) || 0;

      if (cartQuantity + reservedQuantity + quantity > stockLimit) {
        return false;
      }

      reservationsRef.current.set(product.id, reservedQuantity + quantity);
      const flyImageUrl =
        imageUrl ?? getProductBannerSrc(product.icon_key, product.thumbnail_url);

      // Single-commit idempotency guard: animation callback and fallback can never double-add.
      let committed = false;

      const commitToCart = () => {
        if (committed) return;
        committed = true;
        flushSync(() => {
          for (let q = 0; q < quantity; q++) {
            addItemRef.current(product, chosenVariant, {
              silent: silent || q < quantity - 1,
            });
          }
        });
      };

      try {
        if (!sourceElement || !sourceElement.isConnected) {
          commitToCart();
        } else {
          await flyProductToCart({
            source: sourceElement,
            imageUrl: flyImageUrl,
            productName: product.name,
            onImpact: commitToCart,
          });
          // Guarantee commit even if flyProductToCart returns early without invoking onImpact.
          if (!committed) commitToCart();
        }
        return committed;
      } catch (error) {
        // The commerce action must survive a cancelled/unsupported visual animation.
        if (!committed) commitToCart();
        console.warn('Fly-to-cart animation was interrupted:', error);
        return committed;
      } finally {
        const remaining = Math.max(
          0,
          (reservationsRef.current.get(product.id) || quantity) - quantity
        );
        if (remaining === 0) reservationsRef.current.delete(product.id);
        else reservationsRef.current.set(product.id, remaining);
      }
    },
    []
  );

  const value = useMemo(
    () => ({ animateAddToCart }),
    [animateAddToCart]
  );

  return (
    <CartAnimationContext.Provider value={value}>
      {children}
    </CartAnimationContext.Provider>
  );
}

export function useCartAnimation(): CartAnimationContextValue {
  const context = useContext(CartAnimationContext);
  if (!context) {
    throw new Error(
      'useCartAnimation must be used within a CartAnimationProvider'
    );
  }
  return context;
}
