import { useEffect, useRef, useState, type FormEvent } from 'react';

import { allocationUnavailableReasonMessage } from '@/features/portfolio/content/portfolio-allocation-content';
import { useRecommendPortfolioContribution } from '@/features/portfolio/queries/use-recommend-portfolio-contribution';
import {
  formatPortfolioDate,
  formatPortfolioMoney,
  humanize,
} from '@/features/portfolio/utils/portfolio-formatters';
import type { PortfolioContributionRecommendation as PortfolioContributionRecommendationResult } from '@/generated/api/models';
import { RecommendPortfolioContributionBody } from '@/generated/api/portfolio-schemas.zod';
import { RenderWhen } from '@/shared/components/render-when';
import { LoadingSpinner } from '@/shared/components/loading-spinner';

export function PortfolioContributionRecommendation({
  allocationRevision,
  currency,
}: {
  readonly allocationRevision: string;
  readonly currency: string;
}) {
  const recommendation = useRecommendPortfolioContribution();
  const resetRecommendation = recommendation.reset;
  const previousAllocationRevision = useRef(allocationRevision);
  const [amount, setAmount] = useState('');
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (previousAllocationRevision.current === allocationRevision) return;
    previousAllocationRevision.current = allocationRevision;
    resetRecommendation();
    setValidationMessage(null);
  }, [allocationRevision, resetRecommendation]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedAmount = amount.trim();
    if (
      !RecommendPortfolioContributionBody.safeParse({
        contributionAmount: normalizedAmount,
      }).success
    ) {
      setValidationMessage(
        `Enter at least 0.01 ${currency}, using no more than two decimal places.`,
      );
      return;
    }
    setValidationMessage(null);
    recommendation.mutate(normalizedAmount);
  }

  return (
    <section
      aria-labelledby="contribution-title"
      className="panel space-y-5 p-5 sm:p-6"
    >
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Hypothetical new money
        </p>
        <h2 className="mt-1 text-2xl font-semibold" id="contribution-title">
          Contribution recommendation
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Explore how new money could reduce allocation drift without selling
          existing holdings.
        </p>
      </div>

      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        noValidate
        onSubmit={submit}
      >
        <label className="max-w-sm flex-1 text-sm">
          <span className="mb-1 block">Contribution amount ({currency})</span>
          <input
            className="w-full rounded-md border border-border bg-background px-3 py-2 tabular-nums"
            inputMode="decimal"
            min="0.01"
            onChange={(event) => {
              recommendation.reset();
              setValidationMessage(null);
              setAmount(event.target.value);
            }}
            placeholder="1000.00"
            step="0.01"
            type="number"
            value={amount}
          />
        </label>
        <button
          className="button-primary flex min-w-56 items-center justify-center gap-2 self-start sm:self-auto"
          disabled={recommendation.isPending}
          type="submit"
        >
          <RenderWhen condition={recommendation.isPending}>
            {() => <LoadingSpinner />}
          </RenderWhen>
          {recommendation.isPending
            ? 'Calculating…'
            : 'Calculate recommendation'}
        </button>
      </form>

      <RenderWhen condition={validationMessage}>
        {(message) => (
          <p className="text-sm text-warning" role="alert">
            {message}
          </p>
        )}
      </RenderWhen>
      <RenderWhen condition={recommendation.isError}>
        {() => (
          <p className="status status-warning" role="alert">
            The recommendation could not be calculated. Check the amount and try
            again.
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={
          recommendation.data?.status === 'unconfigured' && recommendation.data
        }
      >
        {() => (
          <p className="status status-neutral" role="status">
            Configure target allocations before calculating a contribution.
          </p>
        )}
      </RenderWhen>
      <RenderWhen
        condition={
          recommendation.data?.status === 'unavailable' && recommendation.data
        }
      >
        {(unavailableRecommendation) => (
          <div className="status status-warning" role="status">
            The recommendation is unavailable:
            <ul className="mt-2 list-disc pl-5">
              {unavailableRecommendation.reasons.map((reason) => (
                <li key={reason}>
                  {allocationUnavailableReasonMessage(reason)}
                </li>
              ))}
            </ul>
            <p className="mt-2">
              Your target plan is unchanged; refresh the portfolio and try
              again.
            </p>
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={
          recommendation.data?.status === 'available' && recommendation.data
        }
      >
        {(availableRecommendation) => (
          <ContributionResult recommendation={availableRecommendation} />
        )}
      </RenderWhen>
    </section>
  );
}

function ContributionResult({
  recommendation,
}: {
  readonly recommendation: Extract<
    PortfolioContributionRecommendationResult,
    { readonly status: 'available' }
  >;
}) {
  return (
    <div className="space-y-4">
      <div className="status status-neutral inline-block" role="status">
        A hypothetical{' '}
        <strong>
          {formatPortfolioMoney(
            recommendation.contributionAmount,
            recommendation.currency,
          )}{' '}
          {recommendation.currency}
        </strong>{' '}
        contribution changes the estimated portfolio value from{' '}
        {formatPortfolioMoney(
          recommendation.portfolioValueBefore,
          recommendation.currency,
        )}{' '}
        to{' '}
        {formatPortfolioMoney(
          recommendation.portfolioValueAfter,
          recommendation.currency,
        )}{' '}
        {recommendation.currency}. Based on the valuation calculated{' '}
        {formatPortfolioDate(recommendation.valuationCalculatedAt)}.
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">
            Hypothetical contribution by target asset class
          </caption>
          <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3" scope="col">
                Asset class
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Suggested amount
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Current
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Estimated
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Target
              </th>
              <th className="px-4 py-3 text-right" scope="col">
                Estimated drift
              </th>
            </tr>
          </thead>
          <tbody>
            {recommendation.recommendations.map((item) => (
              <tr className="border-t border-border" key={item.assetClass}>
                <th className="px-4 py-3 capitalize" scope="row">
                  {humanize(item.assetClass)}
                </th>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatPortfolioMoney(
                    item.recommendedContribution,
                    recommendation.currency,
                  )}{' '}
                  <span className="text-xs text-muted-foreground">
                    {recommendation.currency}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {item.currentPercentage}%
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {item.estimatedPercentage}%
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {item.targetPercentage}%
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {item.estimatedDriftPercentage}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="text-sm text-muted-foreground">
        <p>
          The contribution is divided in proportion to each target asset
          class&apos;s shortfall after adding the new money.
        </p>
        <p className="mt-2 font-medium text-foreground">Limitations</p>
        <ul className="mt-1 list-disc pl-5">
          {recommendation.limitations.map((limitation) => (
            <li key={limitation}>{limitationMessage(limitation)}</li>
          ))}
        </ul>
      </div>
      <RenderWhen condition={recommendation.warnings.length > 0}>
        {() => (
          <p className="status status-warning">
            The estimate inherits current portfolio warnings:{' '}
            {recommendation.warnings.map(humanize).join(', ')}.
          </p>
        )}
      </RenderWhen>
    </div>
  );
}

function limitationMessage(
  limitation:
    | 'asset-class-only'
    | 'reporting-currency-only'
    | 'fees-and-taxes-excluded'
    | 'no-order-execution',
): string {
  if (limitation === 'asset-class-only')
    return 'Guidance is by asset class and does not select accounts or instruments.';
  if (limitation === 'reporting-currency-only')
    return 'Amounts use the portfolio reporting currency.';
  if (limitation === 'fees-and-taxes-excluded')
    return 'Fees and taxes are not included.';
  return 'This educational estimate never places orders.';
}
