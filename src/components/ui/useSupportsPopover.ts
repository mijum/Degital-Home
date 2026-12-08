'use client';

import { useSyncExternalStore } from 'react';

function subscribeNoop(): () => void {
  return () => {};
}

function getSupportsPopoverClient(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    'popover' in HTMLElement.prototype &&
    typeof HTMLElement.prototype.showPopover === 'function'
  );
}

export function useSupportsPopover(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    getSupportsPopoverClient,
    () => false
  );
}

function subscribeFinePointer(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }
  const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
}

function getIsFinePointerClient(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  if (document.documentElement.dataset.perf === 'lite') {
    return false;
  }
  return Boolean(
    window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );
}

export function useIsFinePointer(): boolean {
  return useSyncExternalStore(
    subscribeFinePointer,
    getIsFinePointerClient,
    () => false
  );
}
