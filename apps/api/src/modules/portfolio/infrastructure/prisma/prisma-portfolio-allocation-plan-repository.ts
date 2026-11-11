import type { PortfolioAllocationPlanRepository } from '#modules/portfolio/application/ports/portfolio-allocation-plan-repository';
import {
  allocationAssetClasses,
  type AllocationAssetClass,
  type InstrumentAllocationAssetClass,
  type PortfolioAllocationPlan,
} from '#modules/portfolio/domain/portfolio-allocation';
import {
  Prisma,
  type PrismaClient,
} from '#shared/infrastructure/prisma/generated/client';
import { ExactDecimal } from '#shared/domain/exact-decimal';

export class PrismaPortfolioAllocationPlanRepository implements PortfolioAllocationPlanRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async get(userId: string): Promise<PortfolioAllocationPlan> {
    const [targets, overrides] = await Promise.all([
      this.prisma.portfolioAllocationTarget.findMany({
        where: { userId },
        orderBy: { assetClass: 'asc' },
      }),
      this.prisma.portfolioInstrumentClassificationOverride.findMany({
        where: { userId },
        orderBy: [
          { provider: 'asc' },
          { providerAccountId: 'asc' },
          { providerInstrumentId: 'asc' },
        ],
      }),
    ]);
    return {
      targets: targets.map((target) => ({
        assetClass: toAssetClass(target.assetClass),
        targetPercentage: ExactDecimal.from(target.targetPercentage.toFixed()),
      })),
      overrides: overrides.map((override) => ({
        provider: override.provider,
        providerAccountId: override.providerAccountId,
        providerInstrumentId: override.providerInstrumentId,
        assetClass: toInstrumentAssetClass(override.assetClass),
      })),
    };
  }

  async replace(userId: string, plan: PortfolioAllocationPlan): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await Promise.all([
        transaction.portfolioAllocationTarget.deleteMany({
          where: { userId },
        }),
        transaction.portfolioInstrumentClassificationOverride.deleteMany({
          where: { userId },
        }),
      ]);
      if (plan.targets.length > 0) {
        await transaction.portfolioAllocationTarget.createMany({
          data: plan.targets.map((target) => ({
            userId,
            assetClass: target.assetClass,
            targetPercentage: new Prisma.Decimal(
              target.targetPercentage.toString(),
            ),
          })),
        });
      }
      if (plan.overrides.length > 0) {
        await transaction.portfolioInstrumentClassificationOverride.createMany({
          data: plan.overrides.map((override) => ({
            userId,
            ...override,
          })),
        });
      }
    });
  }
}

function toInstrumentAssetClass(value: string): InstrumentAllocationAssetClass {
  const assetClass = toAssetClass(value);
  if (assetClass === 'cash') {
    throw new Error('Invalid persisted instrument allocation asset class');
  }
  return assetClass;
}

function toAssetClass(value: string): AllocationAssetClass {
  if ((allocationAssetClasses as readonly string[]).includes(value)) {
    return value as AllocationAssetClass;
  }
  throw new Error('Invalid persisted allocation asset class');
}
