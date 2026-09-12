import { PortfolioEmptyState } from '@/features/portfolio/components/portfolio-empty-state';
import { PortfolioFreshnessNotice } from '@/features/portfolio/components/portfolio-freshness-notice';
import { PortfolioPositionsTable } from '@/features/portfolio/components/portfolio-positions-table';
import type { PortfolioPositions } from '@/features/portfolio/types/portfolio-types';

export function PortfolioPositionsContent({
  data,
}: {
  readonly data: PortfolioPositions;
}) {
  return (
    <div className="space-y-5">
      <PortfolioFreshnessNotice freshness={data.freshness} />
      {data.positions.length === 0 ? (
        <PortfolioEmptyState freshness={data.freshness} />
      ) : (
        <PortfolioPositionsTable positions={data.positions} />
      )}
    </div>
  );
}
