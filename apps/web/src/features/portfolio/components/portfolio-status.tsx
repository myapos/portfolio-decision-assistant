import type {
  OwnedPortfolioPositionsAccount,
  PortfolioValuation,
} from '@/features/portfolio/types/portfolio-types';
import { formatPortfolioDate } from '@/features/portfolio/utils/portfolio-formatters';
import {
  portfolioStatusColor,
  portfolioStatusLabel,
  portfolioStatusModel,
} from '@/features/portfolio/utils/portfolio-status-model';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioStatus({
  accounts,
  isPortfolioError,
  isSynchronizing,
  valuation,
}: {
  readonly accounts: readonly OwnedPortfolioPositionsAccount[];
  readonly isPortfolioError: boolean;
  readonly isSynchronizing: boolean;
  readonly valuation?: PortfolioValuation;
}) {
  const {
    failedResources,
    hasValuationWarning,
    kind,
    latestSuccessfulAt,
    missingResources,
  } = portfolioStatusModel({
    accounts,
    isPortfolioError,
    isSynchronizing,
    ...(valuation ? { valuation } : {}),
  });

  return (
    <details className="animated-disclosure rounded-xl border border-border bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <span className="font-medium">
          Portfolio status:{' '}
          <span className={portfolioStatusColor(kind)}>
            {portfolioStatusLabel(kind)}
          </span>
        </span>
        <span className="text-sm text-muted-foreground">
          {latestSuccessfulAt === undefined
            ? 'No successful update yet'
            : `Updated ${formatPortfolioDate(latestSuccessfulAt)}`}
        </span>
      </summary>
      <div className="border-t border-border px-4 py-3 text-sm">
        <RenderWhen condition={kind === 'synchronizing'}>
          {() => (
            <p>
              Broker data is currently synchronizing. Existing valid data
              remains visible.
            </p>
          )}
        </RenderWhen>
        <RenderWhen condition={kind === 'unavailable'}>
          {() => (
            <p className="text-warning">
              Some portfolio data is unavailable. Open Accounts for resource
              details.
            </p>
          )}
        </RenderWhen>
        <RenderWhen condition={failedResources.length > 0 && failedResources}>
          {(resources) => (
            <p className="text-warning">
              Failed resources: {resources.join(', ')}.
            </p>
          )}
        </RenderWhen>
        <RenderWhen condition={missingResources.length > 0 && missingResources}>
          {(resources) => (
            <p className="text-warning">
              Never synchronized: {resources.join(', ')}.
            </p>
          )}
        </RenderWhen>
        <RenderWhen condition={hasValuationWarning}>
          {() => (
            <p className="text-warning">
              The current valuation contains retained, stale, or mixed-time
              inputs.
            </p>
          )}
        </RenderWhen>
        <RenderWhen condition={kind === 'up-to-date'}>
          {() => (
            <p className="text-success">
              All currently required portfolio inputs are available.
            </p>
          )}
        </RenderWhen>
      </div>
    </details>
  );
}
