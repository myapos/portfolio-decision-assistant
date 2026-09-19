import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';

export interface SuccessfulPositionsRefresh {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly positions: readonly PortfolioPosition[];
  readonly synchronizedAt: string;
  readonly providerObservedAt: string | null;
  readonly asOfDate: string | null;
}

export interface FailedPositionsRefresh {
  readonly provider: string;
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
    provider: string,
    providerAccountId: string,
  ): Promise<PortfolioPositionsState>;
}
