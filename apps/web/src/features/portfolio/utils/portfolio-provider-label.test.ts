import { describe, expect, it } from 'vitest';
import { portfolioProviderLabel } from '@/features/portfolio/utils/portfolio-provider-label';

describe('portfolioProviderLabel', () => {
  it.each([
    ['alpaca-paper', 'Alpaca'],
    ['ibkr-flex', 'IBKR'],
    ['ibkr-cpgw', 'IBKR'],
    ['mock-broker', 'mock broker'],
  ])('labels %s as %s', (provider, label) => {
    expect(portfolioProviderLabel(provider)).toBe(label);
  });
});
