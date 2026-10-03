import { describe, expect, it } from 'vitest';

import { formatPortfolioMoney } from '@/features/portfolio/utils/portfolio-formatters';

describe('formatPortfolioMoney', () => {
  it('rounds exact broker decimals to currency display precision', () => {
    expect(formatPortfolioMoney('1.3350006103515568', 'EUR', 'en-US')).toBe(
      '1.34',
    );
    expect(formatPortfolioMoney('132.73500061035156', 'EUR', 'en-US')).toBe(
      '132.74',
    );
    expect(formatPortfolioMoney('-1.335', 'EUR', 'en-US')).toBe('-1.34');
  });

  it('uses the currency minor-unit convention without losing large integers', () => {
    expect(formatPortfolioMoney('9007199254740993.6', 'JPY', 'en-US')).toBe(
      '9,007,199,254,740,994',
    );
    expect(formatPortfolioMoney('1250.5', 'USD', 'de-DE')).toBe('1.250,50');
  });

  it('keeps invalid transport values visible instead of inventing a number', () => {
    expect(formatPortfolioMoney('unavailable', 'EUR', 'en-US')).toBe(
      'unavailable',
    );
  });
});
