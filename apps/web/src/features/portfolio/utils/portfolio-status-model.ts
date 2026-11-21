import type {
  OwnedPortfolioPositionsAccount,
  PortfolioValuation,
} from '@/features/portfolio/types/portfolio-types';
import { portfolioProviderLabel } from '@/features/portfolio/utils/portfolio-provider-label';

export type PortfolioStatusKind =
  | 'up-to-date'
  | 'synchronizing'
  | 'partially-available'
  | 'needs-attention'
  | 'unavailable';

export interface PortfolioStatusModel {
  readonly failedResources: readonly string[];
  readonly hasValuationWarning: boolean;
  readonly kind: PortfolioStatusKind;
  readonly latestSuccessfulAt?: string;
  readonly missingResources: readonly string[];
}

export function portfolioStatusModel(input: {
  readonly accounts: readonly OwnedPortfolioPositionsAccount[];
  readonly isPortfolioError: boolean;
  readonly isSynchronizing: boolean;
  readonly valuation?: PortfolioValuation;
}): PortfolioStatusModel {
  const failedResources = input.accounts.flatMap((account) => [
    ...(account.freshness.status === 'failed'
      ? [`${portfolioProviderLabel(account.provider)} positions`]
      : []),
    ...(account.cashFreshness.status === 'failed'
      ? [`${portfolioProviderLabel(account.provider)} cash balances`]
      : []),
  ]);
  const missingResources = input.accounts.flatMap((account) => [
    ...(account.freshness.status === 'never-synchronized'
      ? [`${portfolioProviderLabel(account.provider)} positions`]
      : []),
    ...(account.cashFreshness.status === 'never-synchronized'
      ? [`${portfolioProviderLabel(account.provider)} cash balances`]
      : []),
  ]);
  const hasValuationWarning =
    input.valuation?.total.availability === 'available' &&
    input.valuation.total.warnings.length > 0;
  const kind: PortfolioStatusKind = input.isSynchronizing
    ? 'synchronizing'
    : input.isPortfolioError ||
        input.valuation?.total.availability === 'unavailable'
      ? 'unavailable'
      : failedResources.length > 0 || missingResources.length > 0
        ? 'partially-available'
        : hasValuationWarning
          ? 'needs-attention'
          : 'up-to-date';
  const latestSuccessfulAt = latestDate(
    input.accounts.flatMap((account) => [
      freshnessDate(account.freshness),
      freshnessDate(account.cashFreshness),
    ]),
  );
  return {
    failedResources,
    hasValuationWarning,
    kind,
    missingResources,
    ...(latestSuccessfulAt ? { latestSuccessfulAt } : {}),
  };
}

export function portfolioStatusLabel(kind: PortfolioStatusKind): string {
  if (kind === 'up-to-date') return 'Up to date';
  if (kind === 'synchronizing') return 'Synchronizing';
  if (kind === 'partially-available') return 'Partially available';
  if (kind === 'needs-attention') return 'Needs attention';
  return 'Unavailable';
}

export function portfolioStatusColor(kind: PortfolioStatusKind): string {
  if (kind === 'up-to-date') return 'text-success';
  if (kind === 'synchronizing') return 'text-accent';
  return 'text-warning';
}

function freshnessDate(
  freshness: OwnedPortfolioPositionsAccount['freshness'],
): string | null {
  return freshness.status === 'never-synchronized'
    ? null
    : freshness.lastSuccessfulAt;
}

function latestDate(values: readonly (string | null)[]): string | undefined {
  return values
    .filter((value): value is string => value !== null)
    .sort((left, right) => Date.parse(right) - Date.parse(left))[0];
}
