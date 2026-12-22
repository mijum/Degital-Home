'use client';

import React, { useEffect, useRef } from 'react';

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? '';

/** False until the Cloudflare keys are set; forms then work without the check. */
export const isBotCheckOn = SITE_KEY !== '';

interface TurnstileApi {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(widgetId: string): void;
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (api) resolve(api);
      else reject(new Error('Turnstile did not load.'));
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Turnstile did not load.'));
    };
    document.head.append(script);
  });
  return scriptPromise;
}

interface TurnstileWidgetProps {
  /** The token to send with the form; empty while there is no valid one. */
  onToken: (token: string) => void;
}

/** Cloudflare's "are you human" check. A token works once, so remount it (new `key`) after each try. */
export function TurnstileWidget({ onToken }: TurnstileWidgetProps) {
  const holderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let widgetId: string | undefined;
    let active = true;
    loadTurnstile()
      .then((api) => {
        if (!active || !holderRef.current) return;
        widgetId = api.render(holderRef.current, {
          sitekey: SITE_KEY,
          callback: onToken,
          'expired-callback': () => onToken(''),
          'error-callback': () => onToken(''),
        });
      })
      .catch(() => onToken(''));
    return () => {
      active = false;
      if (widgetId) void loadTurnstile().then((api) => api.remove(widgetId as string));
    };
  }, [onToken]);

  return <div ref={holderRef} className="min-h-[65px]" />;
}
