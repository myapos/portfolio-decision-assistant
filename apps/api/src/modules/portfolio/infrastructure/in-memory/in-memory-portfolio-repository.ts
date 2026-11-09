import type {
  FailedPositionsRefresh,
  PortfolioRepository,
  SuccessfulPositionsRefresh,
  SuccessfulCashBalancesRefresh,
  FailedCashBalancesRefresh,
} from '#modules/portfolio/application/ports/portfolio-repository';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';
import type { PortfolioCashBalance } from '#modules/portfolio/domain/portfolio-cash-balance';

export class InMemoryPortfolioRepository implements PortfolioRepository {
  readonly #positions = new Map<string, Map<string, PortfolioPosition>>();
  readonly #freshness = new Map<string, PositionsFreshness>();
  readonly #cashBalances = new Map<string, Map<string, PortfolioCashBalance>>();
  readonly #cashFreshness = new Map<string, PositionsFreshness>();
  reconcilePositions(refresh: SuccessfulPositionsRefresh): Promise<void> {
    const key = accountKey(refresh.provider, refresh.providerAccountId);
    const accountPositions = new Map(this.#positions.get(key) ?? []);

    for (const position of refresh.positions) {
      accountPositions.set(position.providerInstrumentId, position);
    }

    this.#positions.set(key, accountPositions);
    this.#freshness.set(key, {
      status: 'current',
      lastSuccessfulAt: refresh.synchronizedAt,
      providerObservedAt: refresh.providerObservedAt,
      asOfDate: refresh.asOfDate,
    });
    return Promise.resolve();
  }

  recordPositionsRefreshFailure(
    refresh: FailedPositionsRefresh,
  ): Promise<void> {
    const key = accountKey(refresh.provider, refresh.providerAccountId);
    const previous = this.#freshness.get(key);
    this.#freshness.set(key, {
      status: 'failed',
      lastSuccessfulAt:
        previous?.status === 'current' || previous?.status === 'failed'
          ? previous.lastSuccessfulAt
          : null,
      providerObservedAt:
        previous?.status === 'current' || previous?.status === 'failed'
          ? previous.providerObservedAt
          : null,
      asOfDate:
        previous?.status === 'current' || previous?.status === 'failed'
          ? previous.asOfDate
          : null,
      lastFailedAt: refresh.failedAt,
      errorCode: refresh.errorCode,
    });
    return Promise.resolve();
  }

  getPositionsState(provider: string, providerAccountId: string) {
    const key = accountKey(provider, providerAccountId);
    const positions = [...(this.#positions.get(key)?.values() ?? [])];
    const freshness = this.#freshness.get(key) ?? {
      status: 'never-synchronized' as const,
    };

    return Promise.resolve({ positions, freshness });
  }

  reconcileCashBalances(refresh: SuccessfulCashBalancesRefresh): Promise<void> {
    const key = accountKey(refresh.provider, refresh.providerAccountId);
    const balances = this.#cashBalances.get(key) ?? new Map();
    for (const balance of refresh.balances) {
      balances.set(balance.currency.toString(), balance);
    }
    this.#cashBalances.set(key, balances);
    this.#cashFreshness.set(key, {
      status: 'current',
      lastSuccessfulAt: refresh.synchronizedAt,
      providerObservedAt: refresh.providerObservedAt,
      asOfDate: null,
    });
    return Promise.resolve();
  }

  recordCashBalancesRefreshFailure(
    refresh: FailedCashBalancesRefresh,
  ): Promise<void> {
    const key = accountKey(refresh.provider, refresh.providerAccountId);
    const previous = this.#cashFreshness.get(key);
    this.#cashFreshness.set(key, {
      status: 'failed',
      lastSuccessfulAt:
        previous?.status === 'current' || previous?.status === 'failed'
          ? previous.lastSuccessfulAt
          : null,
      providerObservedAt:
        previous?.status === 'current' || previous?.status === 'failed'
          ? previous.providerObservedAt
          : null,
      asOfDate: null,
      lastFailedAt: refresh.failedAt,
      errorCode: refresh.errorCode,
    });
    return Promise.resolve();
  }

  getCashBalancesState(provider: string, providerAccountId: string) {
    const key = accountKey(provider, providerAccountId);
    return Promise.resolve({
      balances: [...(this.#cashBalances.get(key)?.values() ?? [])],
      freshness: this.#cashFreshness.get(key) ?? {
        status: 'never-synchronized' as const,
      },
    });
  }
}

function accountKey(provider: string, providerAccountId: string): string {
  return `${provider}:${providerAccountId}`;
}
