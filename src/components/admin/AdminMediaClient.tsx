'use client';

import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MediaAssetItem } from '@backend/services/media-library';

interface AdminMediaClientProps {
  initialAssets: MediaAssetItem[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminMediaClient({ initialAssets }: AdminMediaClientProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [assets, setAssets] = useState<MediaAssetItem[]>(initialAssets);
  const [filter, setFilter] = useState<'all' | 'upload' | 'builtin'>('all');
  const [uploading, setUploading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const refreshAssets = async () => {
    const res = await fetch('/api/admin/media');
    if (res.ok) {
      const json = (await res.json()) as { assets?: MediaAssetItem[] };
      if (json.assets) setAssets(json.assets);
    }
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError('');
    setStatus('');
    try {
      const formData = new FormData();
      formData.append('kind', 'thumbnail');
      formData.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !json.url) {
        setError(json.error || 'Failed to upload image.');
        return;
      }
      await refreshAssets();
      setStatus(`Uploaded asset: ${json.url}`);
    } catch {
      setError('Network error while uploading image.');
    } finally {
      setUploading(false);
    }
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl((cur) => (cur === url ? null : cur)), 1800);
    } catch {
      setError('Could not copy URL to clipboard.');
    }
  };

  const handleDelete = async (asset: MediaAssetItem) => {
    if (asset.source !== 'upload') return;
    setError('');
    setStatus('');
    try {
      const res = await fetch(
        `/api/admin/media/${encodeURIComponent(asset.filename)}`,
        { method: 'DELETE' }
      );
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to delete media asset.');
        return;
      }
      setAssets((prev) => prev.filter((item) => item.url !== asset.url));
      setStatus(`Deleted ${asset.filename}.`);
    } catch {
      setError('Network error while deleting media asset.');
    }
  };

  const filtered = assets.filter((item) =>
    filter === 'all' ? true : item.source === filter
  );

  return (
    <div className="space-y-5">
      <div className="glass-card flex flex-col items-start justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="theme-text-primary text-xl font-extrabold">
            Media Library ({assets.length})
          </h1>
          <p className="theme-text-muted mt-0.5 text-xs font-medium">
            Upload brand icons, thumbnails, logos, or copy paths for built-in{' '}
            <code>/brands/*.svg</code> icons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleUpload(f);
            }}
            className="sr-only"
            aria-label="Upload new media image"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{uploading ? 'Uploading...' : 'Upload New Media'}</span>
          </button>
        </div>
      </div>

      <div className="glass-pill inline-flex gap-1 rounded-full p-1">
        {(['all', 'upload', 'builtin'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold capitalize transition-colors ${
              filter === tab
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white'
                : 'theme-text-secondary'
            }`}
          >
            {tab === 'all'
              ? `All (${assets.length})`
              : tab === 'upload'
                ? `Uploaded (${assets.filter((a) => a.source === 'upload').length})`
                : `Built-in SVGs (${assets.filter((a) => a.source === 'builtin').length})`}
          </button>
        ))}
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

      {filtered.length === 0 ? (
        <div className="glass-card flex flex-col items-center justify-center gap-2 rounded-3xl p-12 text-center">
          <ImageIcon className="theme-text-muted h-8 w-8" aria-hidden="true" />
          <p className="theme-text-primary text-sm font-bold">
            No media files in this filter
          </p>
          <p className="theme-text-muted text-xs">
            Upload a PNG, JPG, WebP, GIF, or SVG file (up to 5 MB).
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((asset) => (
            <article
              key={asset.url}
              className="glass-card flex flex-col overflow-hidden rounded-3xl p-3"
            >
              <div className="glass-inset relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.url}
                  alt={asset.filename}
                  className="max-h-full max-w-full object-contain"
                />
                <span
                  className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    asset.source === 'upload'
                      ? 'bg-indigo-600/85 text-white'
                      : 'bg-slate-800/75 text-white'
                  }`}
                >
                  {asset.source === 'upload' ? 'Uploaded' : 'Built-in'}
                </span>
              </div>

              <div className="mt-3 space-y-1 px-1">
                <p className="theme-text-primary truncate text-xs font-extrabold">
                  {asset.filename}
                </p>
                <p className="theme-text-muted truncate text-[11px]">
                  {asset.source === 'upload' && asset.sizeBytes > 0
                    ? formatBytes(asset.sizeBytes)
                    : 'Built-in SVG asset'}
                </p>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy(asset.url)}
                  className="glass-pill theme-text-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-[11px] font-bold transition-transform active:scale-[0.97]"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>{copiedUrl === asset.url ? 'Copied!' : 'Copy URL'}</span>
                </button>
                {asset.source === 'upload' && (
                  <button
                    type="button"
                    aria-label={`Delete ${asset.filename}`}
                    onClick={() => void handleDelete(asset)}
                    className="glass-inset flex h-8 w-8 items-center justify-center rounded-full text-rose-500 transition-transform active:scale-[0.97]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
