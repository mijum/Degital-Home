'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2, RefreshCw } from 'lucide-react';

export function PurgeCacheButton({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [purging, setPurging] = useState(false);
  const [purged, setPurged] = useState(false);
  const [error, setError] = useState('');

  const handlePurge = async () => {
    setPurging(true);
    setError('');
    try {
      const res = await fetch('/api/admin/cache', { method: 'POST' });
      if (!res.ok) {
        setError('Purge failed');
        return;
      }
      setPurged(true);
      router.refresh();
      window.setTimeout(() => setPurged(false), 1800);
    } catch {
      setError('Network error');
    } finally {
      setPurging(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handlePurge}
      disabled={purging}
      title={error || 'Purge Storefront Cache'}
      className={`inline-flex items-center gap-1.5 rounded-full font-bold transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 ${
        compact ? 'h-8 px-3 text-[11px]' : 'h-9 px-3.5 text-xs'
      } ${
        purged
          ? 'bg-emerald-600 text-white shadow-sm'
          : error
            ? 'bg-rose-500/15 text-rose-500 ring-1 ring-rose-500/30'
            : 'glass-pill theme-text-primary hover:bg-indigo-500/10'
      } ${className}`.trim()}
    >
      {purging ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : purged ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>
        {purging
          ? 'Purging...'
          : purged
            ? 'Cache Purged'
            : error
              ? error
              : 'Purge Cache'}
      </span>
    </button>
  );
}
