'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

const STORAGE_KEY = 'color-scheme';
const THEME_EVENT = 'dh-theme-change';

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function getEffectiveScheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const root = document.documentElement;
  const attr = root.getAttribute('data-theme');
  if (attr === 'light' || attr === 'dark') {
    return attr;
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (meta?.content === 'light' || meta?.content === 'dark') {
    return meta.content;
  }
  return getSystemScheme();
}

function applyScheme(target: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', target);
  root.classList.remove('light', 'dark');
  root.classList.add(target);
  root.style.colorScheme = target;

  let meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head.appendChild(meta);
  }
  meta.content = target;
}

function subscribeTheme(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};

  const handleStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY && e.key !== null) return;
    const stored = e.newValue;
    const resolved: 'light' | 'dark' =
      stored === 'light' || stored === 'dark' ? stored : getSystemScheme();
    applyScheme(resolved);
    onStoreChange();
  };

  const handleCustomTheme = () => {
    onStoreChange();
  };

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const handleMediaChange = () => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') return;
    } catch {
      // Ignore storage restrictions
    }
    const next = getSystemScheme();
    applyScheme(next);
    onStoreChange();
  };

  window.addEventListener('storage', handleStorage);
  window.addEventListener(THEME_EVENT, handleCustomTheme);
  mediaQuery.addEventListener('change', handleMediaChange);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(THEME_EVENT, handleCustomTheme);
    mediaQuery.removeEventListener('change', handleMediaChange);
  };
}

export function ThemeToggle() {
  const scheme = useSyncExternalStore(
    subscribeTheme,
    getEffectiveScheme,
    () => 'light' as const
  );

  useEffect(() => {
    applyScheme(getEffectiveScheme());
  }, []);

  const handleToggle = () => {
    const current = getEffectiveScheme();
    const target: 'light' | 'dark' = current === 'dark' ? 'light' : 'dark';

    try {
      window.localStorage.setItem(STORAGE_KEY, target);
    } catch {
      // Ignore storage restrictions
    }

    applyScheme(target);
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: target }));
  };

  const ariaLabel =
    scheme === 'dark'
      ? 'Switch to Pearlescent Light theme'
      : 'Switch to Glacier Dark theme';

  return (
    <button
      type="button"
      data-testid="theme-toggle-button"
      onClick={handleToggle}
      aria-label={ariaLabel}
      title={ariaLabel}
      className="glass-pill theme-text-primary relative z-50 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-105 active:scale-95 sm:h-9 sm:w-9"
    >
      <span className="theme-icon-sun pointer-events-none items-center justify-center text-amber-300">
        <Sun className="h-4 w-4" aria-hidden="true" />
        <span className="visually-hidden">Switch to light theme</span>
      </span>
      <span className="theme-icon-moon pointer-events-none items-center justify-center text-indigo-600">
        <Moon className="h-4 w-4" aria-hidden="true" />
        <span className="visually-hidden">Switch to dark theme</span>
      </span>
    </button>
  );
}
