'use client';

import React, { useEffect } from 'react';
import { Moon, Sun } from 'lucide-react';

const STORAGE_KEY = 'color-scheme';

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function getEffectiveScheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  const content = meta?.content;
  if (content === 'light' || content === 'dark') {
    return content;
  }
  return getSystemScheme();
}

function applyScheme(value: 'light' | 'dark' | 'light dark') {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (meta) {
    meta.content = value;
  }
}

export function ThemeToggle() {
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY && e.key !== null) return;
      const stored = e.newValue;
      applyScheme(
        stored === 'light' || stored === 'dark' ? stored : 'light dark'
      );
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const handleToggle = () => {
    const current = getEffectiveScheme();
    const target: 'light' | 'dark' = current === 'dark' ? 'light' : 'dark';
    const system = getSystemScheme();

    if (target === system) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage restrictions
      }
      applyScheme('light dark');
    } else {
      try {
        window.localStorage.setItem(STORAGE_KEY, target);
      } catch {
        // Ignore storage restrictions
      }
      applyScheme(target);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="glass-pill theme-text-primary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition hover:scale-105 active:scale-95 sm:h-9 sm:w-9"
    >
      <span className="theme-icon-sun items-center justify-center text-amber-300">
        <Sun className="h-4 w-4" aria-hidden="true" />
        <span className="visually-hidden">Switch to light theme</span>
      </span>
      <span className="theme-icon-moon items-center justify-center text-indigo-600">
        <Moon className="h-4 w-4" aria-hidden="true" />
        <span className="visually-hidden">Switch to dark theme</span>
      </span>
    </button>
  );
}
