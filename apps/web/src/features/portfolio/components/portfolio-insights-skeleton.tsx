import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioInsightsSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-3" role="status">
      <span className="sr-only">Evaluating portfolio insights…</span>
      {Array.from({ length: 3 }, (_, index) => (
        <div className="rounded-xl border border-border p-4" key={index}>
          <Skeleton className="h-5 w-64 max-w-full" />
          <Skeleton className="mt-3 h-4 max-w-xl" />
          <Skeleton className="mt-2 h-4 w-48 max-w-full" />
        </div>
      ))}
    </div>
  );
}
