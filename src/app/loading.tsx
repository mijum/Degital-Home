import React from 'react';

export default function HomeLoading() {
  return (
    <div
      role="status"
      aria-label="Loading Digital Home storefront"
      className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8"
    >
      {/* Hero 2-Column Bento Skeleton */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[1.48fr_1fr]">
        {/* Left Wider Hero Glass Card */}
        <div className="glass-md glass-card glass-grain flex min-h-[420px] flex-col justify-between rounded-3xl p-7 sm:p-10">
          <div>
            <div className="mb-6 flex flex-wrap gap-2.5">
              <div className="glass-shimmer h-7 w-40 rounded-full" />
              <div className="glass-shimmer h-7 w-44 rounded-full" />
            </div>
            <div className="space-y-3">
              <div className="glass-shimmer h-10 w-11/12 rounded-2xl sm:h-12" />
              <div className="glass-shimmer h-10 w-4/5 rounded-2xl sm:h-12" />
            </div>
            <div className="mt-5 space-y-2.5">
              <div className="glass-shimmer h-4 w-full max-w-xl rounded-full" />
              <div className="glass-shimmer h-4 w-3/4 max-w-lg rounded-full" />
            </div>
            <div className="mt-7 flex flex-wrap gap-3.5">
              <div className="glass-shimmer h-12 w-40 rounded-full" />
              <div className="glass-shimmer h-12 w-36 rounded-full" />
            </div>
          </div>

          <div className="theme-divider mt-9 grid grid-cols-1 gap-3 border-t pt-6 sm:grid-cols-2">
            <div className="glass-shimmer h-16 rounded-2xl" />
            <div className="glass-shimmer h-16 rounded-2xl" />
          </div>
        </div>

        {/* Right Narrower Carousel Glass Container */}
        <div className="glass-md glass-card glass-grain flex min-h-[420px] flex-col justify-between gap-5 rounded-3xl p-5 sm:p-6">
          <div className="glass-shimmer h-6 w-40 rounded-full" />
          <div className="glass-shimmer mx-auto flex h-56 w-[74%] flex-col items-center justify-center gap-3 rounded-2xl p-5">
            <div className="h-16 w-16 rounded-2xl bg-indigo-500/15" />
            <div className="h-4 w-24 rounded-full bg-slate-400/20" />
            <div className="h-5 w-36 rounded-full bg-slate-400/20" />
            <div className="h-8 w-28 rounded-full bg-indigo-500/20" />
          </div>
          <div className="glass-shimmer h-28 rounded-2xl" />
        </div>
      </div>

      {/* Popular Subscriptions Strip Skeleton */}
      <div className="mt-16">
        <div className="mb-7 flex items-end justify-between">
          <div className="space-y-3">
            <div className="glass-shimmer h-6 w-44 rounded-full" />
            <div className="glass-shimmer h-8 w-72 rounded-2xl" />
          </div>
          <div className="flex gap-2">
            <div className="glass-shimmer h-10 w-10 rounded-full" />
            <div className="glass-shimmer h-10 w-10 rounded-full" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="glass-md glass-card glass-grain flex h-72 flex-col justify-between rounded-3xl p-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="glass-shimmer h-13 w-13 rounded-2xl" />
                  <div className="glass-shimmer h-4 w-20 rounded-full" />
                </div>
                <div className="glass-shimmer h-6 w-3/4 rounded-xl" />
                <div className="glass-shimmer h-4 w-full rounded-full" />
              </div>
              <div className="theme-divider space-y-3 border-t pt-4">
                <div className="glass-shimmer h-7 w-28 rounded-xl" />
                <div className="flex gap-2">
                  <div className="glass-shimmer h-9 flex-1 rounded-full" />
                  <div className="glass-shimmer h-9 flex-1 rounded-full" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
