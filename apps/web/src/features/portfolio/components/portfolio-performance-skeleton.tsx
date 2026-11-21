import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioPerformanceSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4" role="status">
      <span className="sr-only">Loading portfolio performance…</span>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="space-y-2" key={index}>
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-7 w-36" />
          </div>
        ))}
      </div>
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-28" />
    </div>
  );
}
