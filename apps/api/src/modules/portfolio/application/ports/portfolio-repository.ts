import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';

export interface SuccessfulPositionsRefresh {
  readonly providerAccountId: string;
  readonly positions: readonly PortfolioPosition[];
  readonly synchronizedAt: string;
  readonly providerObservedAt: string | null;
}

export interface FailedPositionsRefresh {
  readonly providerAccountId: string;
  readonly failedAt: string;
  readonly errorCode: string;
}

export interface PortfolioPositionsState {
  readonly positions: readonly PortfolioPosition[];
  readonly freshness: PositionsFreshness;
}

export interface PortfolioRepository {
  reconcilePositions(refresh: SuccessfulPositionsRefresh): Promise<void>;
  recordPositionsRefreshFailure(refresh: FailedPositionsRefresh): Promise<void>;
  getPositionsState(
    providerAccountId: string,
  ): Promise<PortfolioPositionsState>;
}
