import type { PortfolioAllocationPlanRepository } from '#modules/portfolio/application/ports/portfolio-allocation-plan-repository';
import type { PortfolioAllocationPlan } from '#modules/portfolio/domain/portfolio-allocation';

export class InMemoryPortfolioAllocationPlanRepository implements PortfolioAllocationPlanRepository {
  readonly #plans = new Map<string, PortfolioAllocationPlan>();

  get(userId: string): Promise<PortfolioAllocationPlan> {
    return Promise.resolve(
      this.#plans.get(userId) ?? { targets: [], overrides: [] },
    );
  }

  replace(userId: string, plan: PortfolioAllocationPlan): Promise<void> {
    this.#plans.set(userId, {
      targets: [...plan.targets],
      overrides: [...plan.overrides],
    });
    return Promise.resolve();
  }
}
