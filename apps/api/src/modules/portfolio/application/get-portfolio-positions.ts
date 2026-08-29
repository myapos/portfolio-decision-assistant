import type { PortfolioRepository } from '#modules/portfolio/application/ports/portfolio-repository';
import type { PortfolioAccountAccess } from '#modules/portfolio/application/ports/portfolio-account-access';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';

export interface PortfolioPositionsResult {
  readonly positions: readonly PortfolioPosition[];
  readonly freshness: PositionsFreshness;
}

export class PortfolioAccountAccessDeniedError extends Error {
  constructor() {
    super('Portfolio account access denied');
    this.name = 'PortfolioAccountAccessDeniedError';
  }
}

export class GetPortfolioPositions {
  constructor(
    private readonly portfolioRepository: PortfolioRepository,
    private readonly accountAccess: PortfolioAccountAccess,
  ) {}

  async execute(
    userId: string,
    provider: string,
    providerAccountId: string,
  ): Promise<PortfolioPositionsResult> {
    if (
      !(await this.accountAccess.canRead(userId, provider, providerAccountId))
    ) {
      throw new PortfolioAccountAccessDeniedError();
    }

    return this.portfolioRepository.getPositionsState(
      provider,
      providerAccountId,
    );
  }
}
