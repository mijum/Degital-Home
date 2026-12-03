export default function ReviewsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading customer reviews"
      className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8"
    >
      <div className="glass-md glass-card glass-grain mb-6 rounded-3xl p-6 sm:p-10">
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl flex-1 space-y-3">
            <div className="glass-shimmer h-7 w-56 rounded-full" />
            <div className="glass-shimmer h-11 w-64 rounded-2xl" />
            <div className="glass-shimmer h-4 w-full max-w-xl rounded-full" />
          </div>
          <div className="grid w-full grid-cols-3 gap-2.5 sm:w-auto sm:gap-3">
            <div className="glass-shimmer h-18 min-w-[100px] rounded-2xl" />
            <div className="glass-shimmer h-18 min-w-[100px] rounded-2xl" />
            <div className="glass-shimmer h-18 min-w-[100px] rounded-2xl" />
          </div>
        </div>
      </div>

      <div className="glass-md glass-card glass-grain mb-7 flex items-center justify-between gap-3 rounded-2xl p-3">
        <div className="flex items-center gap-1.5">
          <div className="glass-shimmer h-8 w-24 rounded-full" />
          <div className="glass-shimmer h-8 w-20 rounded-full" />
          <div className="glass-shimmer h-8 w-20 rounded-full" />
          <div className="glass-shimmer h-8 w-20 rounded-full" />
        </div>
        <div className="glass-shimmer h-9 w-64 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="glass-md glass-card glass-grain h-52 rounded-3xl p-6"
          />
        ))}
      </div>
    </div>
  );
}
