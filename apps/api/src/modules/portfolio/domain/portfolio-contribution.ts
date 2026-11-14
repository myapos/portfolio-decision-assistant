import type { ExactDecimal } from '#shared/domain/exact-decimal';

export const portfolioContributionAmountPattern =
  '^(?:0\\.(?:0[1-9]|[1-9]\\d?)|[1-9]\\d*(?:\\.\\d{1,2})?)$';

const supportedContributionAmount = new RegExp(
  portfolioContributionAmountPattern,
  'u',
);

export function isSupportedPortfolioContributionAmount(
  amount: ExactDecimal,
): boolean {
  return supportedContributionAmount.test(amount.toString());
}
