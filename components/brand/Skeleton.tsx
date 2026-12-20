import clsx from "clsx";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "relative overflow-hidden rounded-md bg-navy/5",
        "before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.3s_ease-in-out_infinite]",
        "before:bg-gradient-to-r before:from-transparent before:via-ivory before:to-transparent",
        className
      )}
    />
  );
}

export function PageLoading({ title = "Loading…" }: { title?: string }) {
  return (
    <div className="space-y-10" aria-busy="true" aria-live="polite">
      <div className="border-b border-navy/10 pb-6">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-3 h-8 w-80" />
        <Skeleton className="mt-3 h-4 w-96" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-64" />
      <span className="sr-only">{title}</span>
    </div>
  );
}
