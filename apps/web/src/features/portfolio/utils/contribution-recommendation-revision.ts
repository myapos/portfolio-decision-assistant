export function contributionRecommendationRevision(allocation: {
  readonly currency: string;
  readonly totalValue: string;
  readonly categories: readonly {
    readonly assetClass: string;
    readonly currentValue: string;
    readonly targetPercentage: string;
  }[];
  readonly warnings: readonly string[];
}): string {
  return JSON.stringify([
    allocation.currency,
    allocation.totalValue,
    allocation.categories.map((category) => [
      category.assetClass,
      category.currentValue,
      category.targetPercentage,
    ]),
    allocation.warnings,
  ]);
}
