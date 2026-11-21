import { describe, expect, it } from 'vitest';
import { formatPortfolioRate } from '@/features/portfolio/utils/format-portfolio-rate';

describe('formatPortfolioRate', () => {
  it('formats a decimal return as a percentage for display', () => {
    expect(formatPortfolioRate('0.095238')).toBe('9.52%');
  });
});
