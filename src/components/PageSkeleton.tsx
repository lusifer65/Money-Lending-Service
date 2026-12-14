/** Lightweight placeholder shown while a page's data loads (route-level loading.tsx). */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Loading… / लोड हो रहा है…</span>
      <div className="mb-8 h-8 w-52 rounded-lg bg-zinc-200" />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card space-y-3 !p-4">
            <div className="h-3 w-20 rounded bg-zinc-100" />
            <div className="h-6 w-24 rounded bg-zinc-200" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-zinc-900/[0.06]">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 border-b border-zinc-100 px-4 py-4 last:border-0">
            <div className="h-10 w-10 rounded-full bg-zinc-100" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 rounded bg-zinc-200" />
              <div className="h-3 w-64 max-w-full rounded bg-zinc-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
