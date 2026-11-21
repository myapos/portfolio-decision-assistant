import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioOverviewSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6" role="status">
      <span className="sr-only">
        Calculating the estimated portfolio value…
      </span>
      <div className="panel space-y-5 p-5">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-4 max-w-2xl" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-44 rounded-2xl" key={index} />
        ))}
      </div>
    </div>
  );
}
