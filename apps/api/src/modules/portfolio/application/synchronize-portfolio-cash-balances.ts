import type {
  BrokerCashBalanceObservation,
  CashBalanceCapability,
} from '#modules/brokers/public';
import { BrokerIntegrationError } from '#modules/brokers/public';
import type { PortfolioRepository } from '#modules/portfolio/application/ports/portfolio-repository';

export type SynchronizeCashBalancesOutcome =
  | { readonly status: 'synchronized'; readonly cashBalanceCount: number }
  | { readonly status: 'failed'; readonly errorCode: string };

export class SynchronizePortfolioCashBalances {
  constructor(
    private readonly broker: CashBalanceCapability,
    private readonly repository: PortfolioRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(
    provider: string,
    providerAccountId: string,
  ): Promise<SynchronizeCashBalancesOutcome> {
    let observations: readonly BrokerCashBalanceObservation[];
    try {
      observations = await this.broker.getCashBalances(providerAccountId);
      validate(providerAccountId, observations);
    } catch (error) {
      const errorCode =
        error instanceof BrokerIntegrationError
          ? error.code
          : 'BROKER_UNAVAILABLE';
      await this.repository.recordCashBalancesRefreshFailure({
        provider,
        providerAccountId,
        failedAt: this.now().toISOString(),
        errorCode,
      });
      return { status: 'failed', errorCode };
    }

    await this.repository.reconcileCashBalances({
      provider,
      providerAccountId,
      balances: observations.map((observation) => ({
        provider,
        providerAccountId,
        currency: observation.currency,
        cash: observation.cash,
        settledCash: observation.settledCash,
        providerObservedAt: observation.providerObservedAt,
        retrievedAt: observation.retrievedAt,
      })),
      synchronizedAt: this.now().toISOString(),
      providerObservedAt: latestObservation(observations),
    });
    return { status: 'synchronized', cashBalanceCount: observations.length };
  }
}

function validate(
  providerAccountId: string,
  observations: readonly BrokerCashBalanceObservation[],
): void {
  if (observations.length === 0) {
    throw new BrokerIntegrationError(
      'INVALID_BROKER_DATA',
      'Broker returned no cash balances',
      { retryable: false },
    );
  }
  const currencies = new Set<string>();
  for (const observation of observations) {
    const currency = observation.currency.toString();
    if (
      observation.providerAccountId !== providerAccountId ||
      currencies.has(currency)
    ) {
      throw new BrokerIntegrationError(
        'INVALID_BROKER_DATA',
        'Broker returned an invalid cash balance set',
        { retryable: false },
      );
    }
    currencies.add(currency);
  }
}

function latestObservation(
  observations: readonly BrokerCashBalanceObservation[],
): string | null {
  return (
    observations
      .flatMap(({ providerObservedAt }) =>
        providerObservedAt === null ? [] : [providerObservedAt],
      )
      .sort()
      .at(-1) ?? null
  );
}
