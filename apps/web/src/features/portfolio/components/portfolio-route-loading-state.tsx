import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioRouteLoadingState() {
  return (
    <div aria-busy="true" className="space-y-6" role="status">
      <span className="sr-only">Loading portfolio section…</span>
      <div className="space-y-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 max-w-2xl" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
