import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioLoadingState() {
  return (
    <div aria-busy="true" className="space-y-6" role="status">
      <span className="sr-only">Loading portfolio positions…</span>
      {Array.from({ length: 2 }, (_, sectionIndex) => (
        <section className="space-y-4" key={sectionIndex}>
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <div className="panel space-y-3 p-5">
            {Array.from({ length: 4 }, (_, rowIndex) => (
              <Skeleton className="h-12" key={rowIndex} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
