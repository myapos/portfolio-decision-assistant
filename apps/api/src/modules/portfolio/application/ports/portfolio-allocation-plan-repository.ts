import type { PortfolioAllocationPlan } from '#modules/portfolio/domain/portfolio-allocation';

export interface PortfolioAllocationPlanRepository {
  get(userId: string): Promise<PortfolioAllocationPlan>;
  replace(userId: string, plan: PortfolioAllocationPlan): Promise<void>;
}
