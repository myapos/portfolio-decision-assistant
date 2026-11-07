import type { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import type { PortfolioValuationPreference } from '#modules/portfolio/application/ports/portfolio-valuation-preference';
import type {
  ReferenceExchangeRates,
  ReferenceExchangeRateTable,
} from '#modules/portfolio/application/ports/reference-exchange-rates';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type {
  AppliedExchangeRate,
  PortfolioValuation,
  PortfolioValuationUnavailableReason,
  PortfolioValuationWarning,
} from '#modules/portfolio/domain/portfolio-valuation';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const fxCalculationDecimalPlaces = 18;
const maximumFxAgeDays = 4;
const mixedObservationThresholdMs = 24 * 60 * 60 * 1000;

export class GetOwnedPortfolioOverview {
  constructor(
    private readonly getPositions: GetOwnedPortfolioPositions,
    private readonly preference: PortfolioValuationPreference,
    private readonly exchangeRates: ReferenceExchangeRates,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string) {
    const [accounts, reportingCurrency] = await Promise.all([
      this.getPositions.execute(userId),
      this.preference.getReportingCurrency(userId),
    ]);
    const calculatedAt = this.now().toISOString();
    const positions = accounts.flatMap(({ positions }) => positions);
    const requiredFx = positions.some(
      ({ currency }) => !currency.equals(reportingCurrency),
    );
    let rates: ReferenceExchangeRateTable | undefined;
    if (requiredFx) {
      try {
        rates = await this.exchangeRates.getLatest();
      } catch {
        return {
          accounts,
          valuation: unavailableValuation(reportingCurrency, calculatedAt, [
            'exchange-rate-source-unavailable',
          ]),
        };
      }
    }
    return {
      accounts,
      valuation: calculateValuation(
        accounts,
        reportingCurrency,
        calculatedAt,
        rates,
      ),
    };
  }
}

function calculateValuation(
  accounts: Awaited<ReturnType<GetOwnedPortfolioPositions['execute']>>,
  reportingCurrency: CurrencyCode,
  calculatedAt: string,
  rates?: ReferenceExchangeRateTable,
): PortfolioValuation {
  const positions = accounts.flatMap(({ positions }) => positions);
  const reasons = new Set<PortfolioValuationUnavailableReason>();
  if (accounts.some(({ freshness }) => hasNoKnownPositionState(freshness))) {
    reasons.add('positions-unavailable');
  }
  if (
    positions.some(
      ({ marketValue }) => marketValue.availability === 'unavailable',
    )
  ) {
    reasons.add('market-value-unavailable');
  }
  if (rates !== undefined && isFxTableStale(rates, calculatedAt)) {
    reasons.add('exchange-rate-stale');
  }

  const appliedRates = new Map<string, AppliedExchangeRate>();
  let subtotal = ExactDecimal.from('0');
  for (const position of positions) {
    if (position.marketValue.availability === 'unavailable') continue;
    const rate = conversionRate(position.currency, reportingCurrency, rates);
    if (rate === undefined) {
      reasons.add('exchange-rate-unavailable');
      continue;
    }
    subtotal = subtotal.add(position.marketValue.value.multiply(rate));
    if (!position.currency.equals(reportingCurrency) && rates !== undefined) {
      appliedRates.set(position.currency.toString(), {
        fromCurrency: position.currency,
        toCurrency: reportingCurrency,
        rate,
        observedOn: rates.observedOn,
        source: rates.source,
      });
    }
  }
  if (reasons.size > 0) {
    return unavailableValuation(reportingCurrency, calculatedAt, [...reasons]);
  }

  const timestamps = accounts.flatMap((account) =>
    account.positions.map((position) =>
      effectivePositionTime(position, account.freshness),
    ),
  );
  const warnings = valuationWarnings(
    accounts.map(({ freshness }) => freshness),
    timestamps,
  );
  return {
    reportingCurrency,
    positionSubtotal: {
      availability: 'available',
      value: subtotal,
      currency: reportingCurrency,
      provenance: 'derived',
      calculatedAt,
      earliestInputAt:
        timestamps.length === 0
          ? null
          : new Date(Math.min(...timestamps)).toISOString(),
      latestInputAt:
        timestamps.length === 0
          ? null
          : new Date(Math.max(...timestamps)).toISOString(),
      warnings,
      exchangeRates: [...appliedRates.values()],
    },
  };
}

function hasNoKnownPositionState(freshness: PositionsFreshness): boolean {
  return (
    freshness.status === 'never-synchronized' ||
    (freshness.status === 'failed' && freshness.lastSuccessfulAt === null)
  );
}

function conversionRate(
  from: CurrencyCode,
  to: CurrencyCode,
  table?: ReferenceExchangeRateTable,
): ExactDecimal | undefined {
  if (from.equals(to)) return ExactDecimal.from('1');
  if (table === undefined) return undefined;
  const fromRate = table.baseCurrency.equals(from)
    ? ExactDecimal.from('1')
    : table.rates.get(from.toString());
  const toRate = table.baseCurrency.equals(to)
    ? ExactDecimal.from('1')
    : table.rates.get(to.toString());
  return fromRate === undefined || toRate === undefined
    ? undefined
    : toRate.divide(fromRate, fxCalculationDecimalPlaces);
}

function isFxTableStale(
  table: ReferenceExchangeRateTable,
  calculatedAt: string,
): boolean {
  const ageMs =
    Date.parse(calculatedAt) - Date.parse(`${table.observedOn}T23:59:59.999Z`);
  return ageMs > maximumFxAgeDays * 24 * 60 * 60 * 1000;
}

function effectivePositionTime(
  position: PortfolioPosition,
  freshness: PositionsFreshness,
): number {
  if (position.providerObservedAt !== null) {
    return Date.parse(position.providerObservedAt);
  }
  if (
    freshness.status !== 'never-synchronized' &&
    freshness.providerObservedAt !== null
  ) {
    return Date.parse(freshness.providerObservedAt);
  }
  if (
    freshness.status !== 'never-synchronized' &&
    freshness.asOfDate !== null
  ) {
    return Date.parse(`${freshness.asOfDate}T23:59:59.999Z`);
  }
  return Date.parse(position.retrievedAt);
}

function valuationWarnings(
  freshness: readonly PositionsFreshness[],
  timestamps: readonly number[],
): readonly PortfolioValuationWarning[] {
  const warnings: PortfolioValuationWarning[] = [];
  if (freshness.some(({ status }) => status === 'failed')) {
    warnings.push('stale-position-data');
  }
  if (
    timestamps.length > 1 &&
    Math.max(...timestamps) - Math.min(...timestamps) >
      mixedObservationThresholdMs
  ) {
    warnings.push('mixed-observation-times');
  }
  return warnings;
}

function unavailableValuation(
  reportingCurrency: CurrencyCode,
  calculatedAt: string,
  reasons: readonly PortfolioValuationUnavailableReason[],
): PortfolioValuation {
  return {
    reportingCurrency,
    positionSubtotal: {
      availability: 'unavailable',
      currency: reportingCurrency,
      calculatedAt,
      reasons,
    },
  };
}
