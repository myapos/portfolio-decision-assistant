import { PortfolioContributionRecommendation } from '@/features/portfolio/components/portfolio-contribution-recommendation';
import { PortfolioPageIntroduction } from '@/features/portfolio/components/portfolio-page-introduction';
import { PortfolioRebalancingGuidance } from '@/features/portfolio/components/portfolio-rebalancing-guidance';
import { PortfolioAllocationSkeleton } from '@/features/portfolio/components/portfolio-allocation-skeleton';
import { usePortfolioAllocation } from '@/features/portfolio/queries/use-portfolio-allocation';
import { contributionRecommendationRevision } from '@/features/portfolio/utils/contribution-recommendation-revision';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioGuidancePage({
  allocation,
}: {
  readonly allocation: ReturnType<typeof usePortfolioAllocation>;
}) {
  const availableAllocation =
    allocation.data?.status === 'available' ? allocation.data : undefined;

  return (
    <div className="space-y-6">
      <PortfolioPageIntroduction
        eyebrow="Read-only decisions"
        title="Guidance"
        description="Explore how new contributions or asset-class rebalancing could move the portfolio toward its targets."
      />
      <RenderWhen condition={allocation.isPending}>
        {() => <PortfolioAllocationSkeleton />}
      </RenderWhen>
      <RenderWhen condition={allocation.isError}>
        {() => (
          <div className="panel p-5 text-warning" role="alert">
            Guidance is temporarily unavailable because portfolio allocation
            could not be loaded.
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={allocation.isSuccess && availableAllocation === undefined}
      >
        {() => (
          <div className="panel p-5 text-muted-foreground" role="status">
            Guidance becomes available after the portfolio has a complete
            allocation and target plan.
          </div>
        )}
      </RenderWhen>
      <RenderWhen condition={allocation.isSuccess && availableAllocation}>
        {(guidanceAllocation) => (
          <>
            <PortfolioContributionRecommendation
              allocationRevision={contributionRecommendationRevision(
                guidanceAllocation,
              )}
              currency={guidanceAllocation.currency}
            />
            <PortfolioRebalancingGuidance />
          </>
        )}
      </RenderWhen>
    </div>
  );
}
