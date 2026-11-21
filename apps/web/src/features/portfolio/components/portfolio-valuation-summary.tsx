import type {
  OwnedPortfolioPositionsAccount,
  PortfolioValuation,
} from '@/features/portfolio/types/portfolio-types';
import { PortfolioValuationBreakdown } from '@/features/portfolio/components/portfolio-valuation-breakdown';
import {
  formatPortfolioDate,
  formatPortfolioMoney,
  humanize,
} from '@/features/portfolio/utils/portfolio-formatters';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioValuationSummary({
  accounts,
  valuation,
  isUpdatingCurrency,
  reportingCurrencyError,
  onReportingCurrencyChange,
}: {
  readonly accounts: readonly OwnedPortfolioPositionsAccount[];
  readonly valuation: PortfolioValuation;
  readonly isUpdatingCurrency: boolean;
  readonly reportingCurrencyError: boolean;
  readonly onReportingCurrencyChange: (currency: string) => void;
}) {
  const total = valuation.total;
  const currencies = Array.from(
    new Set([
      'EUR',
      valuation.reportingCurrency,
      ...accounts.flatMap(({ positions }) =>
        positions.map(({ currency }) => currency),
      ),
      ...accounts.flatMap(({ cashBalances }) =>
        cashBalances.map(({ currency }) => currency),
      ),
    ]),
  ).sort();

  return (
    <section
      aria-labelledby="estimated-portfolio-value-title"
      className="panel p-5"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            Across all connected brokers
          </p>
          <h2
            className="mt-1 text-xl font-semibold"
            id="estimated-portfolio-value-title"
          >
            Estimated portfolio value
          </h2>
          {total.availability === 'available' ? (
            <p className="mt-2 text-3xl font-semibold tabular-nums">
              {formatPortfolioMoney(total.value, total.currency)}{' '}
              <span className="text-base font-normal text-muted-foreground">
                {total.currency}
              </span>
            </p>
          ) : (
            <p className="mt-2 text-lg font-medium text-warning">
              Estimated value unavailable
            </p>
          )}
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Combined position market value and broker-reported cash across all
            connected brokers, expressed in {valuation.reportingCurrency}.
            Buying power, margin, pending activity, and liabilities are not
            included.
          </p>
        </div>

        <label className="flex flex-col gap-1 text-sm font-medium">
          Reporting currency
          <select
            aria-label="Reporting currency"
            className="rounded-md border border-border bg-background px-3 py-2 text-foreground"
            disabled={isUpdatingCurrency}
            onChange={(event) => onReportingCurrencyChange(event.target.value)}
            value={valuation.reportingCurrency}
          >
            {currencies.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </label>
      </div>

      <RenderWhen condition={reportingCurrencyError}>
        {() => (
          <p className="mt-4 text-sm text-danger" role="alert">
            The reporting currency could not be updated. Please try again.
          </p>
        )}
      </RenderWhen>

      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <PortfolioValuationBreakdown
          label="Positions"
          amount={valuation.positionSubtotal}
        />
        <PortfolioValuationBreakdown
          label="Cash"
          amount={valuation.cashSubtotal}
        />
      </div>

      {total.availability === 'available' ? (
        <div className="mt-4 space-y-2 text-sm">
          {total.warnings.length > 0 ? (
            <div className="text-warning" role="status">
              Valuation warning:{' '}
              {total.warnings.map(valuationWarning).join('; ')}.
            </div>
          ) : (
            <p className="text-success">
              All required valuation inputs are available.
            </p>
          )}
          <RenderWhen
            condition={
              total.earliestInputAt !== null &&
              total.latestInputAt !== null && {
                earliestInputAt: total.earliestInputAt,
                latestInputAt: total.latestInputAt,
              }
            }
          >
            {({ earliestInputAt, latestInputAt }) => (
              <p className="text-muted-foreground">
                Effective valuation inputs range from{' '}
                {formatPortfolioDate(earliestInputAt)} to{' '}
                {formatPortfolioDate(latestInputAt)}.
              </p>
            )}
          </RenderWhen>
          {total.exchangeRates.map((rate) => (
            <p
              className="text-muted-foreground"
              key={`${rate.fromCurrency}:${rate.toCurrency}`}
            >
              European Central Bank (ECB) foreign exchange (FX) reference rate:
              1 {rate.fromCurrency} = {rate.rate} {rate.toCurrency}, observed{' '}
              {rate.observedOn}.
            </p>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-warning" role="status">
          {total.reasons.map(unavailableReason).join(' ')} Available account
          data remains visible below.
        </p>
      )}
    </section>
  );
}

function valuationWarning(warning: string): string {
  if (warning === 'stale-position-data')
    return 'some position data is retained after a refresh failure';
  if (warning === 'stale-cash-data')
    return 'some cash data is retained after a refresh failure';
  if (warning === 'mixed-observation-times')
    return 'positions were observed more than 24 hours apart';
  return humanize(warning);
}

function unavailableReason(reason: string): string {
  if (reason === 'positions-unavailable')
    return 'At least one account has no successfully synchronized positions.';
  if (reason === 'market-value-unavailable')
    return 'A position has no market value.';
  if (reason === 'cash-balances-unavailable')
    return 'At least one account has no successfully synchronized cash balance.';
  if (reason === 'exchange-rate-unavailable')
    return 'A required currency rate is unavailable.';
  if (reason === 'exchange-rate-stale')
    return 'The latest currency rate is too old.';
  if (reason === 'exchange-rate-source-unavailable')
    return 'The currency-rate service is unavailable.';
  return `${humanize(reason)}.`;
}
