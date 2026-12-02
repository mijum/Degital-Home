import React from 'react';

export default function AdminDashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading admin panel"
      className="space-y-5"
    >
      <div className="glass-card flex items-center justify-between rounded-3xl p-6">
        <div className="space-y-2">
          <div className="glass-shimmer h-6 w-52 rounded-xl" />
          <div className="glass-shimmer h-3.5 w-72 rounded-full" />
        </div>
        <div className="glass-shimmer h-10 w-36 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="glass-card space-y-3 rounded-3xl p-5">
            <div className="glass-shimmer h-4 w-24 rounded-full" />
            <div className="glass-shimmer h-8 w-32 rounded-xl" />
            <div className="glass-shimmer h-3 w-28 rounded-full" />
          </div>
        ))}
      </div>

      <div className="glass-card space-y-3 rounded-3xl p-6">
        <div className="glass-shimmer h-6 w-48 rounded-xl" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="glass-shimmer h-12 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
