import React from 'react';

export default function ProductsCatalogLoading() {
  return (
    <div
      role="status"
      aria-label="Loading subscription catalog"
      className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8"
    >
      {/* Header Hero Card Skeleton */}
      <div className="glass-md glass-card glass-grain mb-6 rounded-3xl p-6 sm:p-10">
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div className="w-full max-w-2xl space-y-3">
            <div className="glass-shimmer h-7 w-72 rounded-full" />
            <div className="glass-shimmer h-10 w-64 rounded-2xl sm:h-12" />
            <div className="glass-shimmer h-4 w-full max-w-xl rounded-full" />
            <div className="glass-shimmer h-4 w-4/5 max-w-md rounded-full" />
          </div>

          <div className="grid w-full grid-cols-3 gap-2.5 sm:w-auto sm:gap-3">
            <div className="glass-shimmer h-18 min-w-[100px] rounded-2xl" />
            <div className="glass-shimmer h-18 min-w-[100px] rounded-2xl" />
            <div className="glass-shimmer h-18 min-w-[100px] rounded-2xl" />
          </div>
        </div>
      </div>

      {/* Floating Filter & Sort Controls Bar Skeleton */}
      <div className="glass-md glass-card glass-grain mb-7 flex flex-col items-stretch justify-between gap-3 rounded-2xl p-3 md:flex-row md:items-center">
        <div className="flex items-center gap-1.5">
          <div className="glass-shimmer h-8 w-20 rounded-full" />
          <div className="glass-shimmer h-8 w-28 rounded-full" />
          <div className="glass-shimmer h-8 w-36 rounded-full" />
          <div className="glass-shimmer h-8 w-32 rounded-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="glass-shimmer h-9 flex-1 rounded-full md:w-60" />
          <div className="glass-shimmer h-9 w-36 rounded-full" />
        </div>
      </div>

      {/* 3-Column Bento Product Grid Skeleton */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="glass-md glass-card glass-grain flex h-[360px] flex-col justify-between rounded-3xl p-6"
          >
            <div>
              <div className="mb-4 flex items-start justify-between gap-2">
                <div className="glass-shimmer h-16 w-16 rounded-2xl" />
                <div className="flex flex-col items-end gap-1.5">
                  <div className="glass-shimmer h-4 w-20 rounded-full" />
                  <div className="glass-shimmer h-5 w-24 rounded-full" />
                </div>
              </div>
              <div className="mb-4 space-y-2">
                <div className="glass-shimmer h-3.5 w-28 rounded-full" />
                <div className="glass-shimmer h-6 w-3/4 rounded-xl" />
                <div className="glass-shimmer h-3.5 w-full rounded-full" />
                <div className="glass-shimmer h-3.5 w-4/5 rounded-full" />
              </div>
              <div className="glass-shimmer h-16 rounded-2xl" />
            </div>

            <div className="theme-divider flex items-center justify-between border-t pt-4">
              <div className="space-y-1.5">
                <div className="glass-shimmer h-3 w-20 rounded-full" />
                <div className="glass-shimmer h-7 w-28 rounded-xl" />
              </div>
              <div className="flex gap-2">
                <div className="glass-shimmer h-9 w-20 rounded-full" />
                <div className="glass-shimmer h-9 w-20 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
