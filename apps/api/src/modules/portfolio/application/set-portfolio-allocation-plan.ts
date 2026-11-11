import type { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import type { PortfolioAllocationPlanRepository } from '#modules/portfolio/application/ports/portfolio-allocation-plan-repository';
import { portfolioInstrumentKey } from '#modules/portfolio/application/portfolio-instrument-key';
import type { PortfolioAllocationPlan } from '#modules/portfolio/domain/portfolio-allocation';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const completePercentage = ExactDecimal.from('100');

export class InvalidPortfolioAllocationPlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPortfolioAllocationPlanError';
  }
}

export class SetPortfolioAllocationPlan {
  constructor(
    private readonly repository: PortfolioAllocationPlanRepository,
    private readonly getPositions: GetOwnedPortfolioPositions,
  ) {}

  async execute(userId: string, plan: PortfolioAllocationPlan): Promise<void> {
    validateTargets(plan);
    if (plan.targets.length === 0) {
      await this.repository.replace(userId, plan);
      return;
    }
    const accounts = await this.getPositions.execute(userId);
    const ownedInstruments = new Set(
      accounts.flatMap((account) =>
        account.positions.map((position) => portfolioInstrumentKey(position)),
      ),
    );
    const overrideKeys = new Set<string>();
    for (const override of plan.overrides) {
      const key = portfolioInstrumentKey(override);
      if (!ownedInstruments.has(key)) {
        throw new InvalidPortfolioAllocationPlanError(
          'A classification override does not identify a current owned instrument.',
        );
      }
      if (overrideKeys.has(key)) {
        throw new InvalidPortfolioAllocationPlanError(
          'Classification overrides must identify unique instruments.',
        );
      }
      overrideKeys.add(key);
    }
    await this.repository.replace(userId, plan);
  }
}

function validateTargets(plan: PortfolioAllocationPlan): void {
  if (plan.targets.length === 0) {
    if (plan.overrides.length > 0) {
      throw new InvalidPortfolioAllocationPlanError(
        'Classification overrides require an allocation target plan.',
      );
    }
    return;
  }
  const assetClasses = new Set<string>();
  let total = ExactDecimal.from('0');
  for (const target of plan.targets) {
    if (!target.targetPercentage.isPositive()) {
      throw new InvalidPortfolioAllocationPlanError(
        'Allocation targets must be positive.',
      );
    }
    if (assetClasses.has(target.assetClass)) {
      throw new InvalidPortfolioAllocationPlanError(
        'Allocation targets must use unique asset classes.',
      );
    }
    assetClasses.add(target.assetClass);
    total = total.add(target.targetPercentage);
  }
  if (!total.equals(completePercentage)) {
    throw new InvalidPortfolioAllocationPlanError(
      'Allocation targets must total exactly 100 percent.',
    );
  }
}
