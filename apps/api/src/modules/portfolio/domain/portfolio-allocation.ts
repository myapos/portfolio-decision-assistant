import type { ExactDecimal } from '#shared/domain/exact-decimal';

export const allocationAssetClasses = [
  'stock',
  'fund',
  'bond',
  'option',
  'future',
  'forex',
  'crypto',
  'cash',
  'other',
] as const;

export type AllocationAssetClass = (typeof allocationAssetClasses)[number];
export type InstrumentAllocationAssetClass = Exclude<
  AllocationAssetClass,
  'cash'
>;
export type EffectiveAllocationAssetClass =
  AllocationAssetClass | 'unclassified';

export interface PortfolioAllocationTarget {
  readonly assetClass: AllocationAssetClass;
  readonly targetPercentage: ExactDecimal;
}

export interface PortfolioClassificationOverride {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly providerInstrumentId: string;
  readonly assetClass: InstrumentAllocationAssetClass;
}

export interface PortfolioAllocationPlan {
  readonly targets: readonly PortfolioAllocationTarget[];
  readonly overrides: readonly PortfolioClassificationOverride[];
}
