export default function WhyUsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading Why Choose Digital Home"
      className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8"
    >
      <div className="glass-md glass-card glass-grain mb-8 rounded-3xl p-7 sm:p-10">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl flex-1 space-y-4">
            <div className="flex gap-2">
              <div className="glass-shimmer h-7 w-48 rounded-full" />
              <div className="glass-shimmer h-7 w-40 rounded-full" />
            </div>
            <div className="glass-shimmer h-12 w-4/5 rounded-2xl" />
            <div className="glass-shimmer h-4 w-full rounded-full" />
            <div className="glass-shimmer h-4 w-3/4 rounded-full" />
            <div className="flex gap-3 pt-2">
              <div className="glass-shimmer h-11 w-44 rounded-full" />
              <div className="glass-shimmer h-11 w-40 rounded-full" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:min-w-[320px]">
            <div className="glass-shimmer h-24 rounded-2xl" />
            <div className="glass-shimmer h-24 rounded-2xl" />
            <div className="glass-shimmer h-24 rounded-2xl" />
            <div className="glass-shimmer h-24 rounded-2xl" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="glass-md glass-card glass-grain h-52 rounded-3xl p-6" />
        <div className="glass-md glass-card glass-grain h-52 rounded-3xl p-6" />
        <div className="glass-md glass-card glass-grain h-52 rounded-3xl p-6" />
      </div>
    </div>
  );
}
