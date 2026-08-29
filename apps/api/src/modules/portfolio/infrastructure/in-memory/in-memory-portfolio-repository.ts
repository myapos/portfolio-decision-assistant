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
    const accountPositions = new Map(
      this.#positions.get(refresh.providerAccountId) ?? [],
    );

    for (const position of refresh.positions) {
      accountPositions.set(position.providerInstrumentId, position);
    }

    this.#positions.set(refresh.providerAccountId, accountPositions);
    this.#freshness.set(refresh.providerAccountId, {
      status: 'current',
      lastSuccessfulAt: refresh.synchronizedAt,
      providerObservedAt: refresh.providerObservedAt,
    });
    return Promise.resolve();
  }

  recordPositionsRefreshFailure(
    refresh: FailedPositionsRefresh,
  ): Promise<void> {
    const previous = this.#freshness.get(refresh.providerAccountId);
    this.#freshness.set(refresh.providerAccountId, {
      status: 'failed',
      lastSuccessfulAt:
        previous?.status === 'current' || previous?.status === 'failed'
          ? previous.lastSuccessfulAt
          : null,
      providerObservedAt:
        previous?.status === 'current' || previous?.status === 'failed'
          ? previous.providerObservedAt
          : null,
      lastFailedAt: refresh.failedAt,
      errorCode: refresh.errorCode,
    });
    return Promise.resolve();
  }

  getPositionsState(providerAccountId: string) {
    const positions = [
      ...(this.#positions.get(providerAccountId)?.values() ?? []),
    ];
    const freshness = this.#freshness.get(providerAccountId) ?? {
      status: 'never-synchronized' as const,
    };

    return Promise.resolve({ positions, freshness });
  }
}
