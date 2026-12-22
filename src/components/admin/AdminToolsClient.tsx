'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  Upload,
  Wrench,
} from 'lucide-react';
import { PurgeCacheButton } from '@/components/admin/PurgeCacheButton';

export function AdminToolsClient() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleExport = async () => {
    setExporting(true);
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/backup');
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error || 'Failed to export backup.');
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `digital-home-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus('Exported full JSON CMS backup.');
    } catch {
      setError('Network error exporting backup.');
    } finally {
      setExporting(false);
    }
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    setRestoring(true);
    setError('');
    setStatus('');
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to restore backup JSON.');
        return;
      }
      setStatus('Backup restored and storefront cache purged!');
      router.refresh();
    } catch {
      setError('Invalid JSON file or network error during restore.');
    } finally {
      setRestoring(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setError('');
    setStatus('');
    try {
      const res = await fetch('/api/admin/reset', { method: 'POST' });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to reset CMS defaults.');
        return;
      }
      setConfirmReset(false);
      setStatus('Storefront reset cleanly to demo seed defaults.');
      router.refresh();
    } catch {
      setError('Network error resetting demo defaults.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <h1 className="theme-text-primary flex items-center gap-2 text-xl font-extrabold">
            <Wrench className="theme-text-accent h-5 w-5" aria-hidden="true" />
            <span>Tools, Backup &amp; Cache</span>
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Export portable JSON backups, restore a previous snapshot, or reset
            CMS data back to default storefront seeds.
          </p>
        </div>
        <PurgeCacheButton />
      </div>

      {error && (
        <div
          role="alert"
          className="glass-card rounded-2xl px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          {error}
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Export */}
        <div className="glass-card flex flex-col justify-between gap-4 rounded-3xl p-6">
          <div className="space-y-2">
            <h2 className="theme-text-primary text-sm font-extrabold">
              Export JSON Backup
            </h2>
            <p className="theme-text-muted text-xs leading-relaxed">
              Downloads a complete snapshot of products, variants, orders,
              reviews, FAQs, coupons, and site settings.
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md transition-transform active:scale-[0.97] disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{exporting ? 'Exporting...' : 'Download JSON Backup'}</span>
          </button>
        </div>

        {/* Import */}
        <div className="glass-card flex flex-col justify-between gap-4 rounded-3xl p-6">
          <div className="space-y-2">
            <h2 className="theme-text-primary text-sm font-extrabold">
              Import / Restore Backup
            </h2>
            <p className="theme-text-muted text-xs leading-relaxed">
              Upload a validated JSON snapshot exported from Digital Home to
              restore catalog, settings, and orders safely.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleRestoreFile(f);
            }}
            className="sr-only"
          />
          <button
            type="button"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
            className="glass-pill theme-text-primary inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-transform active:scale-[0.97] disabled:opacity-60"
          >
            {restoring ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{restoring ? 'Restoring...' : 'Upload & Restore JSON'}</span>
          </button>
        </div>

        {/* Reset */}
        <div className="glass-card flex flex-col justify-between gap-4 rounded-3xl p-6 ring-1 ring-rose-500/20">
          <div className="space-y-2">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-rose-500">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>Reset to Demo Defaults</span>
            </h2>
            <p className="theme-text-muted text-xs leading-relaxed">
              Puts back the starter subscriptions, coupons, FAQs, and settings.
              If the shop runs on the local data file, all orders and reviews
              are deleted too. Download a backup first.
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-rose-500/15 px-5 py-2.5 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30 transition-transform active:scale-[0.97]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset to Demo Defaults</span>
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleResetDemo()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-rose-600 px-4 py-2.5 text-xs font-bold text-white"
              >
                {resetting ? 'Resetting...' : 'Confirm Reset'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="glass-pill theme-text-secondary rounded-full px-4 py-2.5 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
