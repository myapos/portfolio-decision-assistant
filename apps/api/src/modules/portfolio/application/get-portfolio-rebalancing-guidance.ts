import {
  type GetPortfolioAllocation,
  type PortfolioAllocation,
} from '#modules/portfolio/application/get-portfolio-allocation';
import type { AllocationAssetClass } from '#modules/portfolio/domain/portfolio-allocation';
import type { PortfolioValuationUnavailableReason } from '#modules/portfolio/domain/portfolio-valuation';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const percentageDecimalPlaces = 2;

type AllocationWarning = Extract<
  PortfolioAllocation,
  { readonly status: 'available' }
>['warnings'][number];

export type PortfolioRebalancingGuidance =
  | { readonly status: 'unconfigured' }
  | {
      readonly status: 'unavailable';
      readonly reasons: readonly (
        | PortfolioValuationUnavailableReason
        | 'non-positive-total'
        | 'unclassified-holdings'
      )[];
    }
  | {
      readonly status: 'available';
      readonly currency: string;
      readonly portfolioValue: ExactDecimal;
      readonly valuationCalculatedAt: string;
      readonly method: 'full-target-rebalance';
      readonly recommendations: readonly {
        readonly assetClass: AllocationAssetClass;
        readonly action: 'increase' | 'decrease' | 'hold';
        readonly amount: ExactDecimal;
        readonly currentValue: ExactDecimal;
        readonly targetValue: ExactDecimal;
        readonly currentPercentage: ExactDecimal;
        readonly targetPercentage: ExactDecimal;
      }[];
      readonly warnings: readonly AllocationWarning[];
      readonly limitations: readonly (
        | 'asset-class-only'
        | 'instrument-and-account-selection-unavailable'
        | 'fees-taxes-lots-and-liquidity-unavailable'
        | 'no-order-execution'
      )[];
    };

export class GetPortfolioRebalancingGuidance {
  constructor(private readonly getAllocation: GetPortfolioAllocation) {}

  async execute(userId: string): Promise<PortfolioRebalancingGuidance> {
    const allocation = await this.getAllocation.execute(userId);
    if (allocation.status === 'unconfigured') return { status: 'unconfigured' };
    if (allocation.status === 'unavailable') {
      return { status: 'unavailable', reasons: allocation.reasons };
    }
    if (allocation.warnings.includes('missing-classification')) {
      return { status: 'unavailable', reasons: ['unclassified-holdings'] };
    }

    return guidanceFor(allocation);
  }
}

function guidanceFor(
  allocation: Extract<PortfolioAllocation, { readonly status: 'available' }>,
): PortfolioRebalancingGuidance {
  return {
    status: 'available',
    currency: allocation.currency,
    portfolioValue: allocation.totalValue,
    valuationCalculatedAt: allocation.valuationCalculatedAt,
    method: 'full-target-rebalance',
    recommendations: allocation.categories
      .filter(
        (
          category,
        ): category is typeof category & {
          readonly assetClass: AllocationAssetClass;
        } => category.assetClass !== 'unclassified',
      )
      .map((category) => {
        const targetValue = allocation.totalValue
          .multiply(category.targetPercentage)
          .shiftDecimalPlaces(-percentageDecimalPlaces);
        const difference = targetValue.subtract(category.currentValue);
        return {
          assetClass: category.assetClass,
          action: difference.isPositive()
            ? ('increase' as const)
            : difference.isNegative()
              ? ('decrease' as const)
              : ('hold' as const),
          amount: difference.isNegative()
            ? ExactDecimal.from('0').subtract(difference)
            : difference,
          currentValue: category.currentValue,
          targetValue,
          currentPercentage: category.currentPercentage,
          targetPercentage: category.targetPercentage,
        };
      }),
    warnings: allocation.warnings,
    limitations: [
      'asset-class-only',
      'instrument-and-account-selection-unavailable',
      'fees-taxes-lots-and-liquidity-unavailable',
      'no-order-execution',
    ],
  };
}
