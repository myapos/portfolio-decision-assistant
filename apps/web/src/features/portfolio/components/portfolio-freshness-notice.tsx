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
        {freshness.asOfDate && (
          <>
            {' '}
            · report as of{' '}
            <time dateTime={freshness.asOfDate}>
              {formatReportDate(freshness.asOfDate)}
            </time>
          </>
        )}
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
        {freshness.asOfDate
          ? `; report as of ${formatReportDate(freshness.asOfDate)}`
          : ''}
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

function formatReportDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)));
}
