import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioRebalancingSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4" role="status">
      <span className="sr-only">Calculating rebalancing guidance…</span>
      <Skeleton className="h-12" />
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton className="h-12" key={index} />
      ))}
    </div>
  );
}
