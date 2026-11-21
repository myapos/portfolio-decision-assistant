import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioAllocationSkeleton() {
  return (
    <div aria-busy="true" className="panel space-y-5 p-5 sm:p-6" role="status">
      <span className="sr-only">Calculating current allocation…</span>
      <Skeleton className="h-5 w-44" />
      <Skeleton className="h-8 w-72 max-w-full" />
      <Skeleton className="h-4 max-w-2xl" />
      <div className="space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-14" key={index} />
        ))}
      </div>
    </div>
  );
}
