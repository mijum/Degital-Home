'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Headphones, MessageCircle, Send, X } from 'lucide-react';
import { DEFAULT_SITE_SETTINGS } from '@/data/products';
import { safeExternalHref } from '@/lib/url';
import type { SiteSettings } from '@/types/store';

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface FloatingSupportProps {
  siteSettings?: SiteSettings;
}

export function FloatingSupport({ siteSettings }: FloatingSupportProps) {
  const settings = siteSettings ?? DEFAULT_SITE_SETTINGS;
  const [isOpen, setIsOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const panelId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen]);

  return (
    <div
      ref={wrapperRef}
      className="print:hidden fixed bottom-5 left-4 z-40 flex flex-col items-start sm:left-6"
    >
      {isOpen && (
        <motion.div
          id={panelId}
          role="dialog"
          aria-label="24/7 Support channels"
          initial={
            shouldReduceMotion
              ? false
              : { opacity: 0, y: 8, scale: 0.96 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
          style={{ transformOrigin: 'bottom left' }}
          className="glass-card mb-3 w-[min(88vw,310px)] rounded-3xl p-4 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="theme-text-primary text-xs font-extrabold">
                Need Instant Help?
              </p>
              <p className="theme-text-muted text-[11px] font-medium">
                Dhaka Support Desk · Avg reply &lt; 5 mins
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close support menu"
              className="glass-pill theme-text-secondary flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-95"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2">
            <a
              href={safeExternalHref(
                settings.whatsapp_url,
                DEFAULT_SITE_SETTINGS.whatsapp_url
              )}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="glass-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 transition-transform duration-150 ease-out hover:scale-[1.01] active:scale-[0.98]"
            >
              <span className="flex items-center gap-2.5">
                <MessageCircle
                  className="h-4 w-4 text-emerald-500"
                  aria-hidden="true"
                />
                <span className="theme-text-primary text-xs font-bold">
                  WhatsApp Live Chat
                </span>
              </span>
              <span className="text-[10px] font-bold text-emerald-500">
                Online
              </span>
            </a>

            <a
              href={safeExternalHref(
                settings.telegram_url,
                DEFAULT_SITE_SETTINGS.telegram_url
              )}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="glass-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 transition-transform duration-150 ease-out hover:scale-[1.01] active:scale-[0.98]"
            >
              <span className="flex items-center gap-2.5">
                <Send className="h-4 w-4 text-sky-500" aria-hidden="true" />
                <span className="theme-text-primary text-xs font-bold">
                  Telegram Desk
                </span>
              </span>
              <span className="theme-text-muted text-[10px] font-semibold">
                @digitalhome_support
              </span>
            </a>

            <a
              href={safeExternalHref(
                settings.facebook_url,
                DEFAULT_SITE_SETTINGS.facebook_url
              )}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="glass-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 transition-transform duration-150 ease-out hover:scale-[1.01] active:scale-[0.98]"
            >
              <span className="flex items-center gap-2.5">
                <MessageCircle
                  className="h-4 w-4 text-blue-500"
                  aria-hidden="true"
                />
                <span className="theme-text-primary text-xs font-bold">
                  Facebook Messenger
                </span>
              </span>
              <span className="theme-text-muted text-[10px] font-semibold">
                Page Inbox
              </span>
            </a>
          </div>
        </motion.div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="glass-card glass-pill inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs font-extrabold shadow-lg transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-95"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-sm">
          <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="theme-text-primary">24/7 Help</span>
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
      </button>
    </div>
  );
}
