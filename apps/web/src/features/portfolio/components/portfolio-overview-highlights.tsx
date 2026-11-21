import { PortfolioHighlightCard } from '@/features/portfolio/components/portfolio-highlight-card';
import { PortfolioHighlightCardSkeleton } from '@/features/portfolio/components/portfolio-highlight-card-skeleton';
import type { PortfolioAllocation } from '@/features/portfolio/types/portfolio-types';
import { usePortfolioInsights } from '@/features/portfolio/queries/use-portfolio-insights';
import { usePortfolioPerformance } from '@/features/portfolio/queries/use-portfolio-performance';
import { allocationSummaryLabel } from '@/features/portfolio/utils/allocation-summary-label';
import { formatPortfolioRate } from '@/features/portfolio/utils/format-portfolio-rate';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioOverviewHighlights({
  allocation,
  allocationError,
  allocationPending,
  cashSummary,
}: {
  readonly allocation?: PortfolioAllocation;
  readonly allocationError: boolean;
  readonly allocationPending: boolean;
  readonly cashSummary: string;
}) {
  const performance = usePortfolioPerformance();
  const insights = usePortfolioInsights();
  const warningCount =
    insights.data?.insights.filter((insight) => insight.severity === 'warning')
      .length ?? 0;

  return (
    <section aria-labelledby="overview-highlights-title">
      <h2 className="sr-only" id="overview-highlights-title">
        Portfolio highlights
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RenderWhen condition={performance.isPending}>
          {() => <PortfolioHighlightCardSkeleton label="performance" />}
        </RenderWhen>
        <RenderWhen condition={!performance.isPending}>
          {() => (
            <PortfolioHighlightCard
              eyebrow="Performance"
              href="/portfolio/performance"
              title={
                performance.isError
                  ? 'Temporarily unavailable'
                  : performance.data?.status === 'available'
                    ? formatPortfolioRate(performance.data.returnRate)
                    : 'Not available yet'
              }
              description="Cash-flow-adjusted return between the latest eligible snapshots."
            />
          )}
        </RenderWhen>
        <RenderWhen condition={allocationPending}>
          {() => <PortfolioHighlightCardSkeleton label="allocation" />}
        </RenderWhen>
        <RenderWhen condition={!allocationPending}>
          {() => (
            <PortfolioHighlightCard
              eyebrow="Allocation"
              href="/portfolio/allocation"
              title={
                allocationError
                  ? 'Temporarily unavailable'
                  : allocationSummaryLabel(allocation)
              }
              description="Current allocation compared with your target plan."
            />
          )}
        </RenderWhen>
        <RenderWhen condition={insights.isPending}>
          {() => <PortfolioHighlightCardSkeleton label="insights" />}
        </RenderWhen>
        <RenderWhen condition={!insights.isPending}>
          {() => (
            <PortfolioHighlightCard
              eyebrow="Insights"
              href="/portfolio/insights"
              title={
                insights.isError
                  ? 'Temporarily unavailable'
                  : warningCount === 0
                    ? 'No warnings'
                    : `${warningCount} need attention`
              }
              description="Explainable rules with evidence and thresholds."
            />
          )}
        </RenderWhen>
        <PortfolioHighlightCard
          eyebrow="Accounts"
          href="/portfolio/accounts"
          title={cashSummary}
          description="Aggregate cash with positions and broker-level detail."
        />
      </div>
    </section>
  );
}
