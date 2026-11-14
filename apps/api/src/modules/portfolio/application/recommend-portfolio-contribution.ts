import {
  type GetPortfolioAllocation,
  type PortfolioAllocation,
} from '#modules/portfolio/application/get-portfolio-allocation';
import type { AllocationAssetClass } from '#modules/portfolio/domain/portfolio-allocation';
import { isSupportedPortfolioContributionAmount } from '#modules/portfolio/domain/portfolio-contribution';
import type { PortfolioValuationUnavailableReason } from '#modules/portfolio/domain/portfolio-valuation';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const percentageMultiplier = ExactDecimal.from('100');
const targetValueScale = 8;
const moneyScale = 2;
const percentageScale = 4;

type AllocationWarning = Extract<
  PortfolioAllocation,
  { readonly status: 'available' }
>['warnings'][number];

export type PortfolioContributionRecommendation =
  | { readonly status: 'unconfigured' }
  | {
      readonly status: 'unavailable';
      readonly reasons: readonly (
        PortfolioValuationUnavailableReason | 'non-positive-total'
      )[];
    }
  | {
      readonly status: 'available';
      readonly currency: string;
      readonly contributionAmount: ExactDecimal;
      readonly portfolioValueBefore: ExactDecimal;
      readonly portfolioValueAfter: ExactDecimal;
      readonly valuationCalculatedAt: string;
      readonly method: 'proportional-shortfall';
      readonly recommendations: readonly {
        readonly assetClass: AllocationAssetClass;
        readonly currentPercentage: ExactDecimal;
        readonly targetPercentage: ExactDecimal;
        readonly recommendedContribution: ExactDecimal;
        readonly estimatedPercentage: ExactDecimal;
        readonly estimatedDriftPercentage: ExactDecimal;
      }[];
      readonly warnings: readonly AllocationWarning[];
      readonly limitations: readonly (
        | 'asset-class-only'
        | 'reporting-currency-only'
        | 'fees-and-taxes-excluded'
        | 'no-order-execution'
      )[];
    };

export class InvalidPortfolioContributionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPortfolioContributionError';
  }
}

export class RecommendPortfolioContribution {
  constructor(private readonly getAllocation: GetPortfolioAllocation) {}

  async execute(
    userId: string,
    contributionAmount: ExactDecimal,
  ): Promise<PortfolioContributionRecommendation> {
    if (!isSupportedPortfolioContributionAmount(contributionAmount)) {
      throw new InvalidPortfolioContributionError(
        'Contribution amount must be at least 0.01 with at most two decimal places.',
      );
    }

    const allocation = await this.getAllocation.execute(userId);
    if (allocation.status === 'unconfigured') {
      return { status: 'unconfigured' };
    }
    if (allocation.status === 'unavailable') {
      return {
        status: 'unavailable',
        reasons: allocation.reasons,
      };
    }

    return recommend(allocation, contributionAmount);
  }
}

function recommend(
  allocation: Extract<PortfolioAllocation, { readonly status: 'available' }>,
  contributionAmount: ExactDecimal,
): PortfolioContributionRecommendation {
  const portfolioValueAfter = allocation.totalValue.add(contributionAmount);
  const targetCategories = allocation.categories
    .filter(
      (
        category,
      ): category is typeof category & {
        readonly assetClass: AllocationAssetClass;
      } =>
        category.assetClass !== 'unclassified' &&
        category.targetPercentage.isPositive(),
    )
    .sort((left, right) =>
      left.assetClass < right.assetClass
        ? -1
        : left.assetClass > right.assetClass
          ? 1
          : 0,
    );
  const shortfalls = targetCategories.map((category) => {
    const targetEndingValue = portfolioValueAfter
      .multiply(category.targetPercentage)
      .divide(percentageMultiplier, targetValueScale);
    const difference = targetEndingValue.subtract(category.currentValue);
    return {
      assetClass: category.assetClass,
      value: difference.isPositive() ? difference : ExactDecimal.from('0'),
    };
  });
  let remainingContribution = contributionAmount;
  let remainingShortfall = shortfalls.reduce(
    (total, shortfall) => total.add(shortfall.value),
    ExactDecimal.from('0'),
  );
  if (remainingShortfall.isZero()) {
    throw new Error('Configured targets produced no contribution shortfall');
  }

  const recommendedByClass = new Map<AllocationAssetClass, ExactDecimal>();
  const positiveShortfalls = shortfalls.filter(({ value }) =>
    value.isPositive(),
  );
  positiveShortfalls.forEach((shortfall, index) => {
    const isLast = index === positiveShortfalls.length - 1;
    const proportionalAmount = isLast
      ? remainingContribution
      : remainingContribution
          .multiply(shortfall.value)
          .divide(remainingShortfall, moneyScale);
    const recommendedContribution = proportionalAmount.isGreaterThanOrEqualTo(
      remainingContribution,
    )
      ? remainingContribution
      : proportionalAmount;
    recommendedByClass.set(shortfall.assetClass, recommendedContribution);
    remainingContribution = remainingContribution.subtract(
      recommendedContribution,
    );
    remainingShortfall = remainingShortfall.subtract(shortfall.value);
  });

  return {
    status: 'available',
    currency: allocation.currency,
    contributionAmount,
    portfolioValueBefore: allocation.totalValue,
    portfolioValueAfter,
    valuationCalculatedAt: allocation.valuationCalculatedAt,
    method: 'proportional-shortfall',
    recommendations: targetCategories.map((category) => {
      const recommendedContribution =
        recommendedByClass.get(category.assetClass) ?? ExactDecimal.from('0');
      const estimatedValue = category.currentValue.add(recommendedContribution);
      const estimatedPercentage = estimatedValue
        .multiply(percentageMultiplier)
        .divide(portfolioValueAfter, percentageScale);
      return {
        assetClass: category.assetClass,
        currentPercentage: category.currentPercentage,
        targetPercentage: category.targetPercentage,
        recommendedContribution,
        estimatedPercentage,
        estimatedDriftPercentage: estimatedPercentage.subtract(
          category.targetPercentage,
        ),
      };
    }),
    warnings: allocation.warnings,
    limitations: [
      'asset-class-only',
      'reporting-currency-only',
      'fees-and-taxes-excluded',
      'no-order-execution',
    ],
  };
}
