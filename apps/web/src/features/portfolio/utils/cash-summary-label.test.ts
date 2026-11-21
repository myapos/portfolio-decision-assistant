import { describe, expect, it } from 'vitest';
import { cashSummaryLabel } from '@/features/portfolio/utils/cash-summary-label';

describe('cashSummaryLabel', () => {
  it('formats available cash with its currency', () => {
    expect(
      cashSummaryLabel({
        availability: 'available',
        value: '1234.5',
        currency: 'EUR',
      }),
    ).toContain('EUR cash');
  });

  it('preserves unavailable semantics', () => {
    expect(cashSummaryLabel({ availability: 'unavailable' })).toBe(
      'Cash unavailable',
    );
  });
});
