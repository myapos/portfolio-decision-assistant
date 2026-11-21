import { describe, expect, it } from 'vitest';
import { allocationSummaryLabel } from '@/features/portfolio/utils/allocation-summary-label';

describe('allocationSummaryLabel', () => {
  it('prompts for targets when allocation is unavailable', () => {
    expect(allocationSummaryLabel()).toBe('Set your targets');
  });

  it('counts tracked classes without performing decimal arithmetic', () => {
    expect(
      allocationSummaryLabel({
        status: 'available',
        categories: [{}, {}],
      } as never),
    ).toBe('2 asset classes tracked');
  });
});
