import { useCapturePortfolioSnapshot } from '@/features/portfolio/queries/use-capture-portfolio-snapshot';
import { usePortfolioPerformance } from '@/features/portfolio/queries/use-portfolio-performance';
import { PortfolioMetric } from '@/features/portfolio/components/portfolio-metric';
import { PortfolioPerformanceSkeleton } from '@/features/portfolio/components/portfolio-performance-skeleton';
import {
  formatPortfolioDate,
  formatPortfolioMoney,
  humanize,
} from '@/features/portfolio/utils/portfolio-formatters';
import { RenderWhen } from '@/shared/components/render-when';
import { LoadingSpinner } from '@/shared/components/loading-spinner';

export function PortfolioPerformance() {
  const performance = usePortfolioPerformance();
  const capture = useCapturePortfolioSnapshot();
  return (
    <section
      aria-labelledby="performance-title"
      className="panel space-y-5 p-5 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            Historical valuation
          </p>
          <h2 className="mt-1 text-2xl font-semibold" id="performance-title">
            Portfolio performance
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Cash-flow-adjusted return between coherent portfolio snapshots.
          </p>
        </div>
        <button
          className="button-secondary flex min-w-40 items-center justify-center gap-2 self-start"
          disabled={capture.isPending}
          onClick={() => capture.mutate()}
          type="button"
        >
          <RenderWhen condition={capture.isPending}>
            {() => <LoadingSpinner />}
          </RenderWhen>
          {capture.isPending ? 'Capturing…' : 'Capture snapshot'}
        </button>
      </div>
      <RenderWhen condition={capture.isError}>
        {() => (
          <p className="status status-warning" role="alert">
            The snapshot could not be captured.
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={capture.data?.status === 'captured' && capture.data}
      >
        {() => (
          <p className="status status-neutral" role="status">
            Coherent snapshot captured.
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={capture.data?.status === 'skipped' && capture.data}
      >
        {(skippedCapture) => (
          <p className="status status-warning" role="status">
            Snapshot skipped because the current valuation is not coherent:{' '}
            {skippedCapture.reasons.map(humanize).join(', ')}.
          </p>
        )}
      </RenderWhen>
      <RenderWhen condition={performance.isPending}>
        {() => <PortfolioPerformanceSkeleton />}
      </RenderWhen>
      <RenderWhen condition={performance.isError}>
        {() => (
          <p className="status status-warning" role="alert">
            Portfolio performance is temporarily unavailable.
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={
          performance.data?.status === 'unavailable' && performance.data
        }
      >
        {(unavailablePerformance) => (
          <p className="status status-neutral" role="status">
            Performance is not available yet:{' '}
            {unavailablePerformance.reasons.map(reasonMessage).join(' ')}
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={performance.data?.status === 'available' && performance.data}
      >
        {(availablePerformance) => (
          <div className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <PortfolioMetric
                label="Modified Dietz return"
                value={formatRate(availablePerformance.returnRate)}
              />
              <PortfolioMetric
                label="Beginning value"
                value={`${formatPortfolioMoney(availablePerformance.beginningValue, availablePerformance.currency)} ${availablePerformance.currency}`}
              />
              <PortfolioMetric
                label="Ending value"
                value={`${formatPortfolioMoney(availablePerformance.endingValue, availablePerformance.currency)} ${availablePerformance.currency}`}
              />
              <PortfolioMetric
                label="Net external cash flow"
                value={`${formatPortfolioMoney(availablePerformance.netExternalCashFlow, availablePerformance.currency)} ${availablePerformance.currency}`}
              />
            </dl>
            <p className="text-sm text-muted-foreground">
              {formatPortfolioDate(availablePerformance.from)} to{' '}
              {formatPortfolioDate(availablePerformance.to)} ·{' '}
              {availablePerformance.externalFlowCount} external cash flow
              {availablePerformance.externalFlowCount === 1 ? '' : 's'}.
            </p>
            <details className="animated-disclosure rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium text-foreground">
                What is Modified Dietz?
              </summary>
              <div className="mt-3 space-y-2 text-muted-foreground">
                <p>
                  Modified Dietz estimates investment performance while
                  accounting for deposits and withdrawals. Each external cash
                  flow is weighted by how long it was part of the portfolio, so
                  adding money is not mistaken for investment growth.
                </p>
                <p>
                  It is an approximation because the portfolio is not valued on
                  every cash-flow date. A deposit made halfway through the
                  period, for example, receives roughly half the weight of one
                  made at the beginning.
                </p>
                <a
                  className="font-medium text-accent underline underline-offset-4"
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://www.gipsstandards.org/wp-content/uploads/2021/04/gips-standards-handbook-firms.pdf"
                >
                  Read the Modified Dietz methodology in the GIPS Standards
                </a>
              </div>
            </details>
            <div className="text-sm text-muted-foreground">
              <p className="font-medium text-foreground">
                Method and limitations
              </p>
              <ul className="mt-1 list-disc pl-5">
                {availablePerformance.limitations.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </RenderWhen>
    </section>
  );
}

function formatRate(value: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'percent',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(Number(value));
}
function reasonMessage(reason: string) {
  if (reason === 'insufficient-snapshots')
    return 'Capture at least two distinct coherent snapshots.';
  if (reason === 'reporting-currency-changed')
    return 'The available snapshots use different reporting currencies.';
  if (reason === 'historical-fx-unavailable')
    return 'A required historical exchange rate is unavailable.';
  if (reason === 'transaction-history-unavailable')
    return 'Complete transaction history is not available for every account.';
  return `${humanize(reason)}.`;
}
