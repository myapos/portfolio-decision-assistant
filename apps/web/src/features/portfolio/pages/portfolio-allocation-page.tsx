import { PortfolioAllocationPanel } from '@/features/portfolio/components/portfolio-allocation';
import { PortfolioAllocationSkeleton } from '@/features/portfolio/components/portfolio-allocation-skeleton';
import { PortfolioPageIntroduction } from '@/features/portfolio/components/portfolio-page-introduction';
import { usePortfolioAllocation } from '@/features/portfolio/queries/use-portfolio-allocation';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioAllocationPage({
  allocation,
}: {
  readonly allocation: ReturnType<typeof usePortfolioAllocation>;
}) {
  return (
    <div className="space-y-6">
      <PortfolioPageIntroduction
        eyebrow="Portfolio plan"
        title="Allocation"
        description="Compare current asset-class values with your targets and manage classifications."
      />
      <RenderWhen condition={allocation.isPending}>
        {() => <PortfolioAllocationSkeleton />}
      </RenderWhen>
      <RenderWhen condition={allocation.isError}>
        {() => (
          <div className="panel p-5 text-warning" role="alert">
            Portfolio allocation is temporarily unavailable.
          </div>
        )}
      </RenderWhen>
      <RenderWhen condition={allocation.isSuccess && allocation.data}>
        {(availableAllocation) => (
          <PortfolioAllocationPanel allocation={availableAllocation} />
        )}
      </RenderWhen>
    </div>
  );
}
