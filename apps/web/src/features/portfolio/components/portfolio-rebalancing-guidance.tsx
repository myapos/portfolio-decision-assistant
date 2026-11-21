import { usePortfolioRebalancingGuidance } from '@/features/portfolio/queries/use-portfolio-rebalancing-guidance';
import { PortfolioRebalancingSkeleton } from '@/features/portfolio/components/portfolio-rebalancing-skeleton';
import { allocationUnavailableReasonMessage } from '@/features/portfolio/content/portfolio-allocation-content';
import {
  formatPortfolioDate,
  formatPortfolioMoney,
  humanize,
} from '@/features/portfolio/utils/portfolio-formatters';
import type { PortfolioRebalancingGuidance as PortfolioRebalancingGuidanceResult } from '@/generated/api/models';
import { RenderWhen } from '@/shared/components/render-when';

type AvailableRebalancingGuidance = Extract<
  PortfolioRebalancingGuidanceResult,
  { readonly status: 'available' }
>;
type RebalancingRecommendation =
  AvailableRebalancingGuidance['recommendations'][number];

export function PortfolioRebalancingGuidance() {
  const guidance = usePortfolioRebalancingGuidance();

  return (
    <section
      aria-labelledby="rebalancing-title"
      className="panel space-y-5 p-5 sm:p-6"
    >
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Existing portfolio
        </p>
        <h2 className="mt-1 text-2xl font-semibold" id="rebalancing-title">
          Read-only rebalancing guidance
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Compare current asset-class values with the values required by your
          targets. This guidance never places or prepares orders.
        </p>
      </div>

      <RenderWhen condition={guidance.isPending}>
        {() => <PortfolioRebalancingSkeleton />}
      </RenderWhen>
      <RenderWhen condition={guidance.isError}>
        {() => (
          <p className="status status-warning" role="alert">
            Rebalancing guidance is temporarily unavailable.
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={guidance.data?.status === 'unconfigured' && guidance.data}
      >
        {() => (
          <p className="status status-neutral" role="status">
            Configure target allocations to calculate rebalancing guidance.
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={guidance.data?.status === 'unavailable' && guidance.data}
      >
        {(unavailableGuidance) => (
          <div className="status status-warning block" role="status">
            Rebalancing guidance is unavailable:
            <ul className="mt-2 list-disc pl-5">
              {unavailableGuidance.reasons.map((reason) => (
                <li key={reason}>
                  {allocationUnavailableReasonMessage(reason)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={guidance.data?.status === 'available' && guidance.data}
      >
        {(availableGuidance) => (
          <RebalancingResult guidance={availableGuidance} />
        )}
      </RenderWhen>
    </section>
  );
}

function RebalancingResult({
  guidance,
}: {
  readonly guidance: AvailableRebalancingGuidance;
}) {
  return (
    <div className="space-y-4">
      <p className="status status-neutral inline-block" role="status">
        Guidance uses the current estimated portfolio value of{' '}
        <strong>
          {formatPortfolioMoney(guidance.portfolioValue, guidance.currency)}{' '}
          {guidance.currency}
        </strong>{' '}
        calculated {formatPortfolioDate(guidance.valuationCalculatedAt)}.
      </p>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">
            Asset-class increases and decreases required to reach targets
          </caption>
          <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3" scope="col">
                Asset class
              </th>
              <th className="px-4 py-3" scope="col">
                Guidance
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Amount
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Current
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Target
              </th>
            </tr>
          </thead>
          <tbody>
            {guidance.recommendations.map((item) => (
              <tr className="border-t border-border" key={item.assetClass}>
                <th className="px-4 py-3 capitalize" scope="row">
                  {humanize(item.assetClass)}
                </th>
                <td className="px-4 py-3 capitalize">
                  {actionLabel(item.assetClass, item.action)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatPortfolioMoney(item.amount, guidance.currency)}{' '}
                  <span className="text-xs text-muted-foreground">
                    {guidance.currency}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatPortfolioMoney(item.currentValue, guidance.currency)}{' '}
                  <span className="text-xs text-muted-foreground">
                    ({item.currentPercentage}%)
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatPortfolioMoney(item.targetValue, guidance.currency)}{' '}
                  <span className="text-xs text-muted-foreground">
                    ({item.targetPercentage}%)
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Limitations</p>
        <ul className="mt-1 list-disc pl-5">
          {guidance.limitations.map((limitation) => (
            <li key={limitation}>{limitationMessage(limitation)}</li>
          ))}
        </ul>
      </div>
      <RenderWhen condition={guidance.warnings.length > 0}>
        {() => (
          <p className="status status-warning">
            This guidance inherits current portfolio warnings:{' '}
            {guidance.warnings.map(humanize).join(', ')}.
          </p>
        )}
      </RenderWhen>
    </div>
  );
}

function actionLabel(
  assetClass: RebalancingRecommendation['assetClass'],
  action: RebalancingRecommendation['action'],
): string {
  if (action === 'hold') return 'Hold';
  if (assetClass === 'cash' && action === 'decrease') return 'Reallocate';
  return action === 'increase' ? 'Increase' : 'Decrease';
}

function limitationMessage(
  limitation: AvailableRebalancingGuidance['limitations'][number],
): string {
  if (limitation === 'asset-class-only')
    return 'Guidance is by asset class, not by security.';
  if (limitation === 'instrument-and-account-selection-unavailable')
    return 'The application does not select instruments or broker accounts.';
  if (limitation === 'fees-taxes-lots-and-liquidity-unavailable')
    return 'Fees, taxes, tax lots, minimum sizes, and liquidity are unavailable.';
  return 'This educational guidance never places or prepares orders.';
}
