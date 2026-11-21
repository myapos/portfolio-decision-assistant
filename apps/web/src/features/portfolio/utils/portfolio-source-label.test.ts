import { describe, expect, it } from 'vitest';
import { portfolioSourceLabel } from '@/features/portfolio/utils/portfolio-source-label';

describe('portfolioSourceLabel', () => {
  it.each([
    ['ibkr-cpgw', 'Client Portal Gateway'],
    ['ibkr-flex', 'Flex'],
    ['alpaca-paper', 'alpaca paper'],
  ])('labels %s as %s', (provider, label) => {
    expect(portfolioSourceLabel(provider)).toBe(label);
  });
});
