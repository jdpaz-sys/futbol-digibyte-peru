
export function PlanesSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      aria-busy="true"
    >
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="h-[196px] animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <div className="h-6 w-20 rounded-full bg-slate-200/80" />
            <div className="h-8 w-24 rounded-lg bg-slate-100" />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="space-y-2.5">
              <div className="h-5 w-36 rounded bg-slate-200/80" />
              <div className="h-7 w-28 rounded bg-slate-200/90" />
              <div className="h-4 w-32 rounded bg-slate-100" />
            </div>
            <div className="h-14 w-14 rounded-2xl bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
