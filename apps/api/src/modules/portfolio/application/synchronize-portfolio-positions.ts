import type { BrokerAdapter } from '#modules/brokers/public';
import { BrokerIntegrationError } from '#modules/brokers/public';
import type { ObservedValue } from '#modules/brokers/public';
import type { BrokerPositionObservation } from '#modules/brokers/public';
import type { PortfolioRepository } from '#modules/portfolio/application/ports/portfolio-repository';
import type {
  PortfolioPosition,
  PortfolioValue,
} from '#modules/portfolio/domain/portfolio-position';

export type SynchronizePositionsOutcome =
  | { readonly status: 'synchronized'; readonly positionCount: number }
  | { readonly status: 'failed'; readonly errorCode: string };

export interface SynchronizePortfolioPositionsDependencies {
  readonly broker: BrokerAdapter;
  readonly portfolioRepository: PortfolioRepository;
  readonly now?: () => Date;
}

export class SynchronizePortfolioPositions {
  readonly #broker: BrokerAdapter;
  readonly #portfolioRepository: PortfolioRepository;
  readonly #now: () => Date;

  constructor({
    broker,
    portfolioRepository,
    now = () => new Date(),
  }: SynchronizePortfolioPositionsDependencies) {
    this.#broker = broker;
    this.#portfolioRepository = portfolioRepository;
    this.#now = now;
  }

  async execute(
    provider: string,
    providerAccountId: string,
  ): Promise<SynchronizePositionsOutcome> {
    let observations: readonly BrokerPositionObservation[];
    let asOfDate: string | null;
    try {
      observations = await this.#broker.getPositions(providerAccountId);
      validateObservations(providerAccountId, observations);
      asOfDate = reportAsOfDate(observations);
    } catch (error) {
      const errorCode =
        error instanceof BrokerIntegrationError
          ? error.code
          : 'BROKER_UNAVAILABLE';

      await this.#portfolioRepository.recordPositionsRefreshFailure({
        provider,
        providerAccountId,
        failedAt: this.#now().toISOString(),
        errorCode,
      });

      return { status: 'failed', errorCode };
    }

    const positions = observations.map((observation) =>
      toPortfolioPosition(provider, observation),
    );
    const synchronizedAt = this.#now().toISOString();

    await this.#portfolioRepository.reconcilePositions({
      provider,
      providerAccountId,
      positions,
      synchronizedAt,
      providerObservedAt: latestProviderObservation(observations),
      asOfDate,
    });

    return { status: 'synchronized', positionCount: positions.length };
  }
}

function validateObservations(
  providerAccountId: string,
  observations: readonly BrokerPositionObservation[],
): void {
  const instrumentIds = new Set<string>();
  for (const observation of observations) {
    if (observation.providerAccountId !== providerAccountId) {
      throw new BrokerIntegrationError(
        'INVALID_BROKER_DATA',
        'Broker returned a position for a different account',
        { retryable: false },
      );
    }
    if (instrumentIds.has(observation.providerInstrumentId)) {
      throw new BrokerIntegrationError(
        'INVALID_BROKER_DATA',
        'Broker returned duplicate position identifiers',
        { retryable: false },
      );
    }
    instrumentIds.add(observation.providerInstrumentId);
  }
}

function toPortfolioPosition(
  provider: string,
  observation: BrokerPositionObservation,
): PortfolioPosition {
  return {
    provider,
    providerAccountId: observation.providerAccountId,
    providerInstrumentId: observation.providerInstrumentId,
    ...(observation.symbol === undefined ? {} : { symbol: observation.symbol }),
    ...(observation.localSymbol === undefined
      ? {}
      : { localSymbol: observation.localSymbol }),
    securityType: observation.securityType,
    ...(observation.listingExchange === undefined
      ? {}
      : { listingExchange: observation.listingExchange }),
    currency: observation.currency,
    quantity: observation.quantity,
    averageCost: toPortfolioValue(observation.averageCost),
    currentPrice: toPortfolioValue(observation.currentPrice),
    marketValue: toPortfolioValue(observation.marketValue),
    unrealizedPnl: toPortfolioValue(observation.unrealizedPnl),
    realizedPnl: toPortfolioValue(observation.realizedPnl),
    providerObservedAt: observation.providerObservedAt,
    retrievedAt: observation.retrievedAt,
  };
}

function toPortfolioValue<T>(observed: ObservedValue<T>): PortfolioValue<T> {
  return observed.status === 'available'
    ? {
        availability: 'available',
        value: observed.value,
        provenance: observed.provenance,
      }
    : { availability: 'unavailable', reason: observed.reason };
}

function latestProviderObservation(
  observations: readonly BrokerPositionObservation[],
): string | null {
  const timestamps = observations
    .map(({ providerObservedAt }) => providerObservedAt)
    .filter((value): value is string => value !== null)
    .sort();

  return timestamps.at(-1) ?? null;
}

function reportAsOfDate(
  observations: readonly BrokerPositionObservation[],
): string | null {
  const dates = observations.flatMap((observation) =>
    observation.asOfDate === undefined ? [] : [observation.asOfDate],
  );
  if (dates.length === 0) return null;
  if (dates.length !== observations.length || new Set(dates).size !== 1) {
    throw new BrokerIntegrationError(
      'INVALID_BROKER_DATA',
      'Broker positions have inconsistent as-of dates',
      { retryable: false },
    );
  }
  const date = dates[0];
  if (date === undefined || !/^\d{4}-\d{2}-\d{2}$/u.test(date)) {
    throw new BrokerIntegrationError(
      'INVALID_BROKER_DATA',
      'Broker positions have an invalid as-of date',
      { retryable: false },
    );
  }
  return date;
}
