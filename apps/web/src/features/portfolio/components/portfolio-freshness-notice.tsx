import type { PortfolioPositions } from '@/features/portfolio/types/portfolio-types';
import { formatPortfolioDate } from '@/features/portfolio/utils/portfolio-formatters';

export function PortfolioFreshnessNotice({
  freshness,
}: {
  readonly freshness: PortfolioPositions['freshness'];
}) {
  if (freshness.status === 'current') {
    const providerFreshnessKnown = freshness.providerObservedAt !== null;
    return (
      <div
        className={
          providerFreshnessKnown
            ? 'status status-current'
            : 'status status-neutral'
        }
        role="status"
      >
        <span aria-hidden="true">{providerFreshnessKnown ? '✓' : '○'}</span>
        {providerFreshnessKnown ? 'Current' : 'Imported'} · last synchronized{' '}
        <time dateTime={freshness.lastSuccessfulAt}>
          {formatPortfolioDate(freshness.lastSuccessfulAt)}
        </time>
      </div>
    );
  }

  if (freshness.status === 'failed') {
    return (
      <div className="status status-warning" role="status">
        <span aria-hidden="true">!</span>
        Synchronization failed
        {freshness.lastSuccessfulAt
          ? `; showing data from ${formatPortfolioDate(freshness.lastSuccessfulAt)}`
          : '; no successful data is available'}
        .
      </div>
    );
  }

  return (
    <div className="status status-neutral" role="status">
      <span aria-hidden="true">○</span>This account has never been synchronized.
    </div>
  );
}
