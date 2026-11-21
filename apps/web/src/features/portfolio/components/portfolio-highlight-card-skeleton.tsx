import { Skeleton } from '@/shared/components/skeleton';

export function PortfolioHighlightCardSkeleton({
  label,
}: {
  readonly label: string;
}) {
  return (
    <div
      aria-busy="true"
      className="panel min-h-44 space-y-3 p-5"
      role="status"
    >
      <span className="sr-only">Loading {label} summary…</span>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-7 w-36" />
      <Skeleton className="h-4" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}
