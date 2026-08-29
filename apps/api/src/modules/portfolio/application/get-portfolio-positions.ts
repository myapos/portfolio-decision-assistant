import type { PortfolioRepository } from '#modules/portfolio/application/ports/portfolio-repository';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';

export interface PortfolioPositionsResult {
  readonly positions: readonly PortfolioPosition[];
  readonly freshness: PositionsFreshness;
}

export class GetPortfolioPositions {
  readonly #portfolioRepository: PortfolioRepository;

  constructor(portfolioRepository: PortfolioRepository) {
    this.#portfolioRepository = portfolioRepository;
  }

  async execute(providerAccountId: string): Promise<PortfolioPositionsResult> {
    return this.#portfolioRepository.getPositionsState(providerAccountId);
  }
}
