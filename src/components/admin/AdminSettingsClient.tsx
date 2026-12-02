'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, Loader2, Save } from 'lucide-react';
import type { SiteSettings } from '@/types/store';

interface AdminSettingsClientProps {
  initialSettings: SiteSettings;
}

export function AdminSettingsClient({
  initialSettings,
}: AdminSettingsClientProps) {
  const router = useRouter();
  const [form, setForm] = useState<SiteSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!justSaved) return;
    const t = window.setTimeout(() => setJustSaved(false), 1400);
    return () => window.clearTimeout(t);
  }, [justSaved]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setJustSaved(false);
    setStatus('');
    setError('');

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = (await res.json()) as {
        site_settings?: SiteSettings;
        error?: string;
      };
      if (res.ok && json.site_settings) {
        setForm(json.site_settings);
        setJustSaved(true);
        setStatus('Site settings saved and published to storefront.');
        router.refresh();
      } else {
        setError(json.error || 'Failed to save site settings.');
      }
    } catch {
      setError('Network error while saving site settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="glass-card flex flex-col justify-between gap-3 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="theme-text-primary text-xl font-extrabold">
            Site Settings
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Edit Hero headline/subtitle, bKash &amp; Nagad numbers, and
            WhatsApp/Telegram/Facebook support URLs.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className={`inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-bold text-white shadow-md transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 ${
            justSaved
              ? 'bg-emerald-600 shadow-emerald-500/25'
              : 'bg-gradient-to-r from-indigo-600 to-violet-600 shadow-indigo-500/25'
          }`}
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : justSaved ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {saving
              ? 'Saving...'
              : justSaved
                ? 'Saved ✓'
                : 'Save Site Settings'}
          </span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          <span>{error}</span>
        </div>
      )}

      {status && (
        <div
          role="status"
          className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Hero Copy */}
        <div className="glass-card space-y-4 rounded-3xl p-6">
          <h2 className="theme-text-primary text-base font-extrabold">
            Hero Section Copy
          </h2>

          <div>
            <label
              htmlFor="set-headline"
              className="theme-text-primary block text-xs font-bold"
            >
              Hero Headline *
            </label>
            <input
              id="set-headline"
              required
              value={form.hero_headline}
              onChange={(e) =>
                setForm({ ...form, hero_headline: e.target.value })
              }
              className="glass-inset theme-text-primary mt-1 h-11 w-full rounded-2xl px-3.5 text-sm font-medium"
            />
          </div>

          <div>
            <label
              htmlFor="set-highlight"
              className="theme-text-primary block text-xs font-bold"
            >
              Hero Highlighted Phrase
            </label>
            <input
              id="set-highlight"
              value={form.hero_highlight}
              onChange={(e) =>
                setForm({ ...form, hero_highlight: e.target.value })
              }
              className="glass-inset theme-text-primary mt-1 h-11 w-full rounded-2xl px-3.5 text-sm font-medium"
            />
          </div>

          <div>
            <label
              htmlFor="set-subtitle"
              className="theme-text-primary block text-xs font-bold"
            >
              Hero Subtitle
            </label>
            <textarea
              id="set-subtitle"
              rows={3}
              value={form.hero_subtitle}
              onChange={(e) =>
                setForm({ ...form, hero_subtitle: e.target.value })
              }
              className="glass-inset theme-text-primary mt-1 w-full rounded-2xl p-3.5 text-sm font-medium"
            />
          </div>
        </div>

        {/* Payments & Support Links */}
        <div className="glass-card space-y-4 rounded-3xl p-6">
          <h2 className="theme-text-primary text-base font-extrabold">
            bKash, Nagad &amp; Support Links
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="set-bkash"
                className="theme-text-primary block text-xs font-bold"
              >
                bKash Number
              </label>
              <input
                id="set-bkash"
                value={form.bkash_number}
                onChange={(e) =>
                  setForm({ ...form, bkash_number: e.target.value })
                }
                className="glass-inset theme-text-primary mt-1 h-11 w-full rounded-2xl px-3.5 text-sm font-medium"
              />
            </div>
            <div>
              <label
                htmlFor="set-nagad"
                className="theme-text-primary block text-xs font-bold"
              >
                Nagad Number
              </label>
              <input
                id="set-nagad"
                value={form.nagad_number}
                onChange={(e) =>
                  setForm({ ...form, nagad_number: e.target.value })
                }
                className="glass-inset theme-text-primary mt-1 h-11 w-full rounded-2xl px-3.5 text-sm font-medium"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="set-wa"
              className="theme-text-primary block text-xs font-bold"
            >
              WhatsApp Support URL
            </label>
            <input
              id="set-wa"
              type="url"
              value={form.whatsapp_url}
              onChange={(e) =>
                setForm({ ...form, whatsapp_url: e.target.value })
              }
              className="glass-inset theme-text-primary mt-1 h-11 w-full rounded-2xl px-3.5 text-sm font-medium"
            />
          </div>

          <div>
            <label
              htmlFor="set-tg"
              className="theme-text-primary block text-xs font-bold"
            >
              Telegram Support URL
            </label>
            <input
              id="set-tg"
              type="url"
              value={form.telegram_url}
              onChange={(e) =>
                setForm({ ...form, telegram_url: e.target.value })
              }
              className="glass-inset theme-text-primary mt-1 h-11 w-full rounded-2xl px-3.5 text-sm font-medium"
            />
          </div>

          <div>
            <label
              htmlFor="set-fb"
              className="theme-text-primary block text-xs font-bold"
            >
              Facebook Page URL
            </label>
            <input
              id="set-fb"
              type="url"
              value={form.facebook_url}
              onChange={(e) =>
                setForm({ ...form, facebook_url: e.target.value })
              }
              className="glass-inset theme-text-primary mt-1 h-11 w-full rounded-2xl px-3.5 text-sm font-medium"
            />
          </div>
        </div>
      </div>
    </form>
  );
}
