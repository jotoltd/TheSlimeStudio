// Generic page skeleton shown in Suspense fallbacks — pulsing blocks that
// hint at the layout instead of a bare "Loading..." text flash.
export default function PageSkeleton() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4" aria-label="Loading">
      <div className="w-full max-w-2xl space-y-5">
        <div className="h-10 w-2/3 mx-auto rounded-xl bg-ink/10 animate-pulse" />
        <div className="h-4 w-1/2 mx-auto rounded-lg bg-ink/10 animate-pulse" />
        <div className="bg-white rounded-2xl shadow-sm p-6 md:p-8 space-y-4 mt-8">
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl bg-ink/10 animate-pulse" />
            ))}
          </div>
          <div className="h-11 rounded-xl bg-ink/10 animate-pulse" />
          <div className="h-11 rounded-xl bg-ink/10 animate-pulse" />
          <div className="h-12 rounded-xl bg-ink/15 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
