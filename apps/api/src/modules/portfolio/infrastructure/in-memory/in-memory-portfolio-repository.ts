import type {
  FailedPositionsRefresh,
  PortfolioRepository,
  SuccessfulPositionsRefresh,
} from '#modules/portfolio/application/ports/portfolio-repository';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';

export class InMemoryPortfolioRepository implements PortfolioRepository {
  readonly #positions = new Map<string, Map<string, PortfolioPosition>>();
  readonly #freshness = new Map<string, PositionsFreshness>();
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
}

function accountKey(provider: string, providerAccountId: string): string {
  return `${provider}:${providerAccountId}`;
}
