import React from 'react';

export default function ProductDetailLoading() {
  return (
    <div
      role="status"
      aria-label="Loading subscription plan configurator"
      className="mx-auto max-w-7xl px-4 pb-20 pt-5 sm:px-6 lg:pt-7"
    >
      {/* Breadcrumb Bar Skeleton */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="glass-shimmer h-8 w-64 rounded-full" />
        <div className="glass-shimmer hidden h-8 w-44 rounded-full sm:block" />
      </div>

      {/* 12-Column Bento Layout Skeleton */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column (5 Cols) */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <div className="glass-md glass-card glass-grain flex flex-col items-center rounded-3xl p-6 sm:p-8">
            <div className="mb-6 flex w-full items-center justify-between">
              <div className="glass-shimmer h-7 w-32 rounded-full" />
              <div className="glass-shimmer h-7 w-28 rounded-full" />
            </div>
            <div className="glass-shimmer my-3 h-40 w-40 rounded-3xl" />
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <div className="glass-shimmer h-7 w-32 rounded-full" />
              <div className="glass-shimmer h-7 w-36 rounded-full" />
              <div className="glass-shimmer h-7 w-28 rounded-full" />
            </div>
            <div className="glass-shimmer mt-6 h-18 w-full rounded-2xl" />
          </div>

          <div className="glass-md glass-card glass-grain space-y-4 rounded-3xl p-6 sm:p-8">
            <div className="glass-shimmer h-7 w-48 rounded-xl" />
            <div className="space-y-2.5">
              <div className="glass-shimmer h-4 w-full rounded-full" />
              <div className="glass-shimmer h-4 w-5/6 rounded-full" />
              <div className="glass-shimmer h-4 w-4/6 rounded-full" />
            </div>
            <div className="glass-shimmer h-20 w-full rounded-2xl" />
          </div>
        </div>

        {/* Right Column (7 Cols) */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* Card 1: Title & Access Type */}
          <div className="glass-md glass-card glass-grain space-y-5 rounded-3xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="glass-shimmer h-3.5 w-44 rounded-full" />
                <div className="glass-shimmer h-8 w-64 rounded-2xl" />
              </div>
              <div className="glass-shimmer h-8 w-32 rounded-full" />
            </div>
            <div className="space-y-2">
              <div className="glass-shimmer h-4 w-full rounded-full" />
              <div className="glass-shimmer h-4 w-4/5 rounded-full" />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="glass-shimmer h-20 rounded-2xl" />
              <div className="glass-shimmer h-20 rounded-2xl" />
            </div>
            <div className="glass-shimmer h-16 rounded-2xl" />
          </div>

          {/* Card 2: Duration Selector Grid */}
          <div className="glass-md glass-card glass-grain space-y-4 rounded-3xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1.5">
                <div className="glass-shimmer h-6 w-48 rounded-xl" />
                <div className="glass-shimmer h-3.5 w-64 rounded-full" />
              </div>
              <div className="glass-shimmer h-8 w-40 rounded-full" />
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="glass-shimmer h-28 rounded-2xl" />
              <div className="glass-shimmer h-28 rounded-2xl" />
              <div className="glass-shimmer h-28 rounded-2xl" />
              <div className="glass-shimmer h-28 rounded-2xl" />
            </div>
          </div>

          {/* Card 3: Total Payable & CTA Buttons */}
          <div className="glass-md glass-card glass-grain space-y-4 rounded-3xl p-6 sm:p-8">
            <div className="glass-shimmer h-20 rounded-2xl" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="glass-shimmer h-13 rounded-full" />
              <div className="glass-shimmer h-13 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
