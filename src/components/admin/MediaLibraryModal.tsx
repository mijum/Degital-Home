'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { MediaAssetItem } from '@backend/services/media-library';

interface MediaLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  title?: string;
}

export function MediaLibraryModal({
  isOpen,
  onClose,
  onSelect,
  title = 'Select from Media Library',
}: MediaLibraryModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const loadAssets = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/admin/media');
        const json = (await res.json()) as {
          assets?: MediaAssetItem[];
          error?: string;
        };
        if (!cancelled) {
          if (res.ok && json.assets) {
            setAssets(json.assets);
          } else {
            setError(json.error || 'Failed to load media assets.');
          }
        }
      } catch {
        if (!cancelled) setError('Network error loading media library.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadAssets();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('kind', 'thumbnail');
      formData.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error || 'Upload failed.');
        return;
      }
      onSelect(json.url);
      onClose();
    } catch {
      setError('Network error uploading image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-labelledby={titleId}
      className="cart-dialog m-auto w-[min(94vw,760px)] max-h-[86vh] overflow-hidden rounded-[28px] border-0 bg-transparent p-0"
    >
      {isOpen && (
        <div className="glass-lg glass-grain flex max-h-[86vh] flex-col overflow-hidden rounded-[28px]">
          <div className="theme-divider flex shrink-0 items-center justify-between gap-3 border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <span className="theme-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id={titleId}
                  className="theme-text-primary text-base font-extrabold"
                >
                  {title}
                </h2>
                <p className="theme-text-muted text-[11px] font-medium">
                  Pick an existing image or upload a new asset
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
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
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm active:scale-95 disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{uploading ? 'Uploading...' : 'Upload New'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close media library"
                className="glass-pill theme-text-secondary flex h-8 w-8 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-5">
            {error && (
              <div
                role="alert"
                className="mb-4 rounded-2xl bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-500"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="theme-text-accent h-6 w-6 animate-spin" />
              </div>
            ) : assets.length === 0 ? (
              <p className="theme-text-muted py-12 text-center text-xs font-semibold">
                No media files yet. Upload an image above to get started.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {assets.map((asset) => (
                  <button
                    key={asset.url}
                    type="button"
                    onClick={() => {
                      onSelect(asset.url);
                      onClose();
                    }}
                    className="glass-inset group flex flex-col overflow-hidden rounded-2xl p-2 text-left transition-transform duration-150 hover:-translate-y-0.5 hover:ring-2 hover:ring-indigo-500/50 active:scale-[0.98]"
                  >
                    <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-500/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={asset.url}
                        alt={asset.filename}
                        className={
                          asset.source === 'builtin'
                            ? 'h-12 w-12 object-contain'
                            : 'h-full w-full object-cover'
                        }
                      />
                      <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                    <span className="theme-text-primary mt-1.5 truncate text-[11px] font-bold">
                      {asset.filename}
                    </span>
                    <span className="theme-text-muted text-[10px] font-medium">
                      {asset.source === 'builtin' ? 'Built-in SVG' : 'Uploaded'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
