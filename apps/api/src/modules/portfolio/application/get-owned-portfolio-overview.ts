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
  ValuationAmount,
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
    const cashBalances = accounts.flatMap(({ cashBalances }) => cashBalances);
    const requiredFx = [...positions, ...cashBalances].some(
      ({ currency }) => !currency.equals(reportingCurrency),
    );
    let rates: ReferenceExchangeRateTable | undefined;
    let rateSourceUnavailable = false;
    if (requiredFx) {
      try {
        rates = await this.exchangeRates.getLatest();
      } catch {
        rateSourceUnavailable = true;
      }
    }
    return {
      accounts,
      valuation: calculateValuation(
        accounts,
        reportingCurrency,
        calculatedAt,
        rates,
        rateSourceUnavailable,
      ),
    };
  }
}

function calculateValuation(
  accounts: Awaited<ReturnType<GetOwnedPortfolioPositions['execute']>>,
  reportingCurrency: CurrencyCode,
  calculatedAt: string,
  rates?: ReferenceExchangeRateTable,
  rateSourceUnavailable = false,
): PortfolioValuation {
  const positions = accounts.flatMap(({ positions }) => positions);
  const cashBalances = accounts.flatMap(({ cashBalances }) => cashBalances);
  const positionReasons = new Set<PortfolioValuationUnavailableReason>();
  const cashReasons = new Set<PortfolioValuationUnavailableReason>();
  if (accounts.some(({ freshness }) => hasNoKnownPositionState(freshness))) {
    positionReasons.add('positions-unavailable');
  }
  if (
    accounts.some(({ cashFreshness }) => hasNoKnownPositionState(cashFreshness))
  ) {
    cashReasons.add('cash-balances-unavailable');
  }
  if (
    positions.some(
      ({ marketValue }) => marketValue.availability === 'unavailable',
    )
  ) {
    positionReasons.add('market-value-unavailable');
  }
  const positionTimestamps = accounts.flatMap((account) =>
    account.positions.map((position) =>
      effectivePositionTime(position, account.freshness),
    ),
  );
  const cashTimestamps = accounts.flatMap((account) =>
    account.cashBalances.map((balance) =>
      balance.providerObservedAt === null
        ? Date.parse(balance.retrievedAt)
        : Date.parse(balance.providerObservedAt),
    ),
  );
  const positionWarnings = valuationWarnings(
    accounts.map(({ freshness }) => freshness),
    positionTimestamps,
    'stale-position-data',
  );
  const cashWarnings = valuationWarnings(
    accounts.map(({ cashFreshness }) => cashFreshness),
    cashTimestamps,
    'stale-cash-data',
  );
  const positionSubtotal = calculateAmount(
    positions.flatMap((position) =>
      position.marketValue.availability === 'available'
        ? [{ currency: position.currency, value: position.marketValue.value }]
        : [],
    ),
    positionReasons,
    positionTimestamps,
    positionWarnings,
    reportingCurrency,
    calculatedAt,
    rates,
    rateSourceUnavailable,
  );
  const cashSubtotal = calculateAmount(
    cashBalances.map(({ currency, cash }) => ({ currency, value: cash })),
    cashReasons,
    cashTimestamps,
    cashWarnings,
    reportingCurrency,
    calculatedAt,
    rates,
    rateSourceUnavailable,
  );
  const totalReasons = [positionSubtotal, cashSubtotal].flatMap((amount) =>
    amount.availability === 'unavailable' ? amount.reasons : [],
  );
  const allTimestamps = [...positionTimestamps, ...cashTimestamps];
  const totalWarnings = combinedValuationWarnings(
    positionWarnings,
    cashWarnings,
    allTimestamps,
  );
  const total =
    positionSubtotal.availability === 'available' &&
    cashSubtotal.availability === 'available'
      ? availableAmount(
          positionSubtotal.value.add(cashSubtotal.value),
          reportingCurrency,
          calculatedAt,
          allTimestamps,
          totalWarnings,
          mergeRates(
            positionSubtotal.exchangeRates,
            cashSubtotal.exchangeRates,
          ),
        )
      : unavailableAmount(reportingCurrency, calculatedAt, [
          ...new Set(totalReasons),
        ]);
  return {
    reportingCurrency,
    positionSubtotal,
    cashSubtotal,
    total,
  };
}

function combinedValuationWarnings(
  positionWarnings: readonly PortfolioValuationWarning[],
  cashWarnings: readonly PortfolioValuationWarning[],
  timestamps: readonly number[],
): readonly PortfolioValuationWarning[] {
  const warnings = new Set([...positionWarnings, ...cashWarnings]);
  if (hasMixedObservationTimes(timestamps)) {
    warnings.add('mixed-observation-times');
  }
  return [...warnings];
}

function calculateAmount(
  values: readonly {
    readonly currency: CurrencyCode;
    readonly value: ExactDecimal;
  }[],
  reasons: Set<PortfolioValuationUnavailableReason>,
  timestamps: readonly number[],
  warnings: readonly PortfolioValuationWarning[],
  reportingCurrency: CurrencyCode,
  calculatedAt: string,
  rates: ReferenceExchangeRateTable | undefined,
  rateSourceUnavailable: boolean,
): ValuationAmount {
  const appliedRates = new Map<string, AppliedExchangeRate>();
  let value = ExactDecimal.from('0');
  const requiresFx = values.some(
    ({ currency }) => !currency.equals(reportingCurrency),
  );
  if (requiresFx && rateSourceUnavailable)
    reasons.add('exchange-rate-source-unavailable');
  if (
    requiresFx &&
    rates !== undefined &&
    isFxTableStale(rates, calculatedAt)
  ) {
    reasons.add('exchange-rate-stale');
  }
  for (const item of values) {
    const rate = conversionRate(item.currency, reportingCurrency, rates);
    if (rate === undefined) {
      if (!rateSourceUnavailable) reasons.add('exchange-rate-unavailable');
      continue;
    }
    value = value.add(item.value.multiply(rate));
    if (!item.currency.equals(reportingCurrency) && rates !== undefined) {
      appliedRates.set(item.currency.toString(), {
        fromCurrency: item.currency,
        toCurrency: reportingCurrency,
        rate,
        observedOn: rates.observedOn,
        source: rates.source,
      });
    }
  }
  return reasons.size > 0
    ? unavailableAmount(reportingCurrency, calculatedAt, [...reasons])
    : availableAmount(
        value,
        reportingCurrency,
        calculatedAt,
        timestamps,
        warnings,
        [...appliedRates.values()],
      );
}

function availableAmount(
  value: ExactDecimal,
  currency: CurrencyCode,
  calculatedAt: string,
  timestamps: readonly number[],
  warnings: readonly PortfolioValuationWarning[],
  exchangeRates: readonly AppliedExchangeRate[],
): ValuationAmount {
  return {
    availability: 'available',
    value,
    currency,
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
    exchangeRates,
  };
}

function unavailableAmount(
  currency: CurrencyCode,
  calculatedAt: string,
  reasons: readonly PortfolioValuationUnavailableReason[],
): ValuationAmount {
  return { availability: 'unavailable', currency, calculatedAt, reasons };
}

function mergeRates(
  first: readonly AppliedExchangeRate[],
  second: readonly AppliedExchangeRate[],
): readonly AppliedExchangeRate[] {
  return [
    ...new Map(
      [...first, ...second].map((rate) => [rate.fromCurrency.toString(), rate]),
    ).values(),
  ];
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
  staleWarning: 'stale-position-data' | 'stale-cash-data',
): readonly PortfolioValuationWarning[] {
  const warnings: PortfolioValuationWarning[] = [];
  if (freshness.some(({ status }) => status === 'failed')) {
    warnings.push(staleWarning);
  }
  if (hasMixedObservationTimes(timestamps)) {
    warnings.push('mixed-observation-times');
  }
  return warnings;
}

function hasMixedObservationTimes(timestamps: readonly number[]): boolean {
  return (
    timestamps.length > 1 &&
    Math.max(...timestamps) - Math.min(...timestamps) >
      mixedObservationThresholdMs
  );
}
