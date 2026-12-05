'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { getDefaultVariant } from '@/data/products';
import type {
  CartItem,
  CelebrationPayload,
  PlanVariant,
  Product,
} from '@/types/store';

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  totalBDT: number;
  badgePulseKey: number;
  celebration: CelebrationPayload | null;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addItem: (
    product: Product,
    variant?: PlanVariant,
    options?: { silent?: boolean }
  ) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  dismissCelebration: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = 'digital_home_cart_v1';
const CART_EVENT = 'digital-home-cart-updated';
const EMPTY_CART: CartItem[] = [];

let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY_CART;
let storageEnabled = false;

function readPersistedCart(): CartItem[] {
  if (typeof window === 'undefined') return EMPTY_CART;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedItems;
    cachedRaw = raw;
    if (!raw) {
      cachedItems = EMPTY_CART;
      return cachedItems;
    }
    const parsed = JSON.parse(raw) as unknown;
    cachedItems = Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY_CART;
    return cachedItems;
  } catch {
    return cachedItems;
  }
}

function readCartFromStorage(): CartItem[] {
  if (!storageEnabled) return EMPTY_CART;
  return readPersistedCart();
}

function writeCartToStorage(nextItems: CartItem[]): void {
  const serialized = JSON.stringify(nextItems);
  cachedRaw = serialized;
  cachedItems = nextItems;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Keep in-memory snapshot if storage quota is blocked
    }
    window.dispatchEvent(new Event(CART_EVENT));
  }
}

function subscribeToCart(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) {
      onStoreChange();
    }
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(CART_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(CART_EVENT, onStoreChange);
  };
}

function getServerCartSnapshot(): CartItem[] {
  return EMPTY_CART;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(
    subscribeToCart,
    readCartFromStorage,
    getServerCartSnapshot
  );

  // Enable localStorage sync only after hydration across all Suspense boundaries
  useEffect(() => {
    if (!storageEnabled) {
      storageEnabled = true;
      window.dispatchEvent(new Event(CART_EVENT));
    }
  }, []);

  const [badgePulseKey, setBadgePulseKey] = useState(0);
  const [celebration, setCelebration] = useState<CelebrationPayload | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);

  const totalItems = useMemo(
    () => items.reduce((acc, item) => acc + item.quantity, 0),
    [items]
  );

  const totalBDT = useMemo(
    () => items.reduce((acc, item) => acc + item.price_bdt * item.quantity, 0),
    [items]
  );

  const addItem = useCallback(
    (
      product: Product,
      chosenVariant?: PlanVariant,
      options?: { silent?: boolean }
    ) => {
      storageEnabled = true;
      const variant = chosenVariant ?? getDefaultVariant(product);
      const itemId = `${product.id}:${variant.id}`;
      const current = readPersistedCart();
      const existing = current.find((i) => i.id === itemId);

      const nextItems = existing
        ? current.map((i) =>
            i.id === itemId ? { ...i, quantity: i.quantity + 1 } : i
          )
        : [
            ...current,
            {
              id: itemId,
              product_id: product.id,
              slug: product.slug,
              product_name: product.name,
              variant_id: variant.id,
              variant_label: variant.label,
              price_bdt: variant.price_bdt,
              quantity: 1,
              brand_gradient: product.brand_gradient,
              icon_key: product.icon_key,
              ...(product.icon_url ? { icon_url: product.icon_url } : {}),
            },
          ];

      writeCartToStorage(nextItems);
      const nextCount = nextItems.reduce((acc, item) => acc + item.quantity, 0);

      if (!options?.silent) {
        setCelebration({
          id: Date.now(),
          productName: product.name,
          variantLabel: variant.label,
          priceBDT: variant.price_bdt,
          totalItems: nextCount,
        });
      }
      setBadgePulseKey((k) => k + 1);
    },
    []
  );

  const removeItem = useCallback((itemId: string) => {
    const current = readPersistedCart();
    writeCartToStorage(current.filter((item) => item.id !== itemId));
  }, []);

  const updateQuantity = useCallback((itemId: string, quantity: number) => {
    const current = readPersistedCart();
    if (quantity <= 0) {
      writeCartToStorage(current.filter((item) => item.id !== itemId));
      return;
    }
    writeCartToStorage(
      current.map((item) =>
        item.id === itemId ? { ...item, quantity } : item
      )
    );
  }, []);

  const clearCart = useCallback(() => {
    writeCartToStorage([]);
  }, []);

  const dismissCelebration = useCallback(() => {
    setCelebration(null);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalItems,
      totalBDT,
      badgePulseKey,
      celebration,
      searchQuery,
      setSearchQuery,
      isCartOpen,
      setIsCartOpen,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      dismissCelebration,
    }),
    [
      items,
      totalItems,
      totalBDT,
      badgePulseKey,
      celebration,
      searchQuery,
      isCartOpen,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      dismissCelebration,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
