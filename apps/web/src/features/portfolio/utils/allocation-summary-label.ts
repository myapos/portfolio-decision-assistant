import type { PortfolioAllocation } from '@/features/portfolio/types/portfolio-types';

export function allocationSummaryLabel(
  allocation?: PortfolioAllocation,
): string {
  if (allocation?.status !== 'available') return 'Set your targets';
  return `${allocation.categories.length} asset classes tracked`;
}
