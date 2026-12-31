// Pulsing row skeleton for admin list/table pages — replaces bare
// "Loading..." text so pages feel responsive while data fetches.
export default function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-3.5 py-3" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="h-4 flex-1 rounded-md bg-ink/10 animate-pulse" />
          <div className="h-4 w-28 rounded-md bg-ink/10 animate-pulse hidden sm:block" />
          <div className="h-4 w-16 rounded-md bg-ink/10 animate-pulse" />
        </div>
      ))}
    </div>
  );
}
