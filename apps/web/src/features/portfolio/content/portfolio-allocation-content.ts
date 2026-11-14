import type { PortfolioAllocationResponse } from '@/generated/api/models';

type AllocationUnavailableReason = Extract<
  PortfolioAllocationResponse,
  { readonly status: 'unavailable' }
>['reasons'][number];

export function allocationUnavailableReasonMessage(
  reason: AllocationUnavailableReason,
): string {
  if (reason === 'positions-unavailable')
    return 'Position data has not synchronized successfully.';
  if (reason === 'market-value-unavailable')
    return 'At least one position market value is unavailable.';
  if (reason === 'cash-balances-unavailable')
    return 'Cash balances have not synchronized successfully.';
  if (reason === 'exchange-rate-unavailable')
    return 'A required exchange rate is unavailable.';
  if (reason === 'exchange-rate-stale')
    return 'A required exchange rate is too old.';
  if (reason === 'exchange-rate-source-unavailable')
    return 'The exchange-rate source is unavailable.';
  return 'The combined portfolio value is not positive.';
}
