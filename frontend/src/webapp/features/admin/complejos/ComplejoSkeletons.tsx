
export function ComplejosListSkeleton() {
  return (
    <div aria-busy="true">
      {/* Skeleton Móvil (< lg) */}
      <div className="space-y-3 lg:hidden">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex animate-pulse items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-4"
          >
            <div className="h-12 w-12 shrink-0 rounded-full bg-slate-200/80" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="h-4 w-36 rounded bg-slate-200/90" />
                <div className="h-6 w-16 rounded-full bg-slate-100" />
              </div>
              <div className="h-3.5 w-28 rounded bg-slate-100" />
              <div className="h-3.5 w-32 rounded bg-slate-200/70" />
            </div>
          </div>
        ))}
      </div>

      {/* Skeleton Escritorio (>= lg) */}
      <div className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white lg:block">
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
          <div className="grid grid-cols-6 gap-4">
            {[0, 1, 2, 3, 4, 5].map((col) => (
              <div key={col} className="h-3.5 w-20 rounded bg-slate-200/80" />
            ))}
          </div>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="grid animate-pulse grid-cols-6 items-center gap-4 px-5 py-4"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-slate-200/80" />
                <div className="space-y-1.5">
                  <div className="h-4 w-32 rounded bg-slate-200/90" />
                  <div className="h-3 w-24 rounded bg-slate-100" />
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="h-4 w-28 rounded bg-slate-200/80" />
                <div className="h-3 w-36 rounded bg-slate-100" />
              </div>
              <div className="h-4 w-24 rounded bg-slate-200/70" />
              <div className="h-4 w-24 rounded bg-slate-200/70" />
              <div className="h-6 w-20 rounded-full bg-slate-100" />
              <div className="ml-auto h-9 w-24 rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ComplejoDetailSkeleton() {
  return (
    <div className="space-y-5 p-5" aria-busy="true">
      <div className="animate-pulse space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <div className="flex items-center gap-2">
          <div className="h-6 w-20 rounded-full bg-slate-200/90" />
          <div className="h-6 w-20 rounded-full bg-slate-200/70" />
        </div>
        <div className="h-4 w-48 rounded bg-slate-200/80" />
        <div className="h-4 w-36 rounded bg-slate-200/70" />
      </div>

      <div className="animate-pulse space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <div className="h-3.5 w-28 rounded bg-slate-200/80" />
        <div className="h-4 w-44 rounded bg-slate-200/90" />
        <div className="h-3.5 w-40 rounded bg-slate-100" />
      </div>

      <div className="grid animate-pulse grid-cols-2 gap-2.5">
        <div className="h-11 rounded-xl bg-slate-200/80" />
        <div className="h-11 rounded-xl bg-slate-200/80" />
      </div>

      <div className="animate-pulse space-y-3">
        <div className="h-4 w-40 rounded bg-slate-200/80" />
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="h-20 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
          />
        ))}
      </div>
    </div>
  );
}
