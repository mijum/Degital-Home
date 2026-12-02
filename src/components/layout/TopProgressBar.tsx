'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export function TopProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  const trickleTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const safetyFinishRef = useRef<number | null>(null);
  const isNavigatingRef = useRef(false);

  const clearTimers = () => {
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (safetyFinishRef.current !== null) {
      window.clearTimeout(safetyFinishRef.current);
      safetyFinishRef.current = null;
    }
  };

  const startProgress = () => {
    clearTimers();
    isNavigatingRef.current = true;
    setVisible(true);
    setProgress(22);

    trickleTimerRef.current = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 86) return prev;
        const step = prev < 50 ? 12 : prev < 72 ? 6 : 2;
        return Math.min(86, prev + step);
      });
    }, 120);

    // Safety finish in case navigation resolves to the same route or is aborted
    safetyFinishRef.current = window.setTimeout(() => {
      finishProgress();
    }, 3500);
  };

  const finishProgress = () => {
    clearTimers();
    isNavigatingRef.current = false;
    setProgress(100);
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
  };

  // Complete progress bar whenever the route pathname or query string changes
  useEffect(() => {
    if (isNavigatingRef.current) {
      finishProgress();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  // Start immediately on any internal <Link> / <a> click
  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;

      if (
        anchor.target === '_blank' ||
        anchor.hasAttribute('download') ||
        anchor.getAttribute('rel')?.includes('external')
      ) {
        return;
      }

      const rawHref = anchor.getAttribute('href');
      if (
        !rawHref ||
        rawHref.startsWith('#') ||
        rawHref.startsWith('mailto:') ||
        rawHref.startsWith('tel:') ||
        rawHref.startsWith('javascript:')
      ) {
        return;
      }

      try {
        const destUrl = new URL(anchor.href, window.location.href);
        if (destUrl.origin !== window.location.origin) return;

        const isSamePathAndQuery =
          destUrl.pathname === window.location.pathname &&
          destUrl.search === window.location.search;

        if (isSamePathAndQuery) return;

        startProgress();
      } catch {
        // Ignore malformed URLs
      }
    };

    const handlePopState = () => {
      startProgress();
    };

    document.addEventListener('click', handleDocumentClick, true);
    window.addEventListener('popstate', handlePopState);
    return () => {
      document.removeEventListener('click', handleDocumentClick, true);
      window.removeEventListener('popstate', handlePopState);
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="top-progress-bar"
      data-active={visible ? 'true' : 'false'}
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2.5px] overflow-hidden"
      style={{
        opacity: visible ? 1 : 0,
        transition: 'opacity 180ms ease-out',
      }}
    >
      <div
        className="h-full w-full origin-left bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 shadow-[0_0_12px_rgba(99,102,241,0.9),0_0_5px_rgba(34,211,238,0.95)]"
        style={{
          transform: `scaleX(${Math.max(0, Math.min(100, progress)) / 100})`,
          transition:
            progress === 0
              ? 'none'
              : progress === 100
                ? 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </div>
  );
}
