import { describe, expect, it } from 'vitest';
import {
  filterPortfolioAccounts,
  portfolioAccountFilter,
} from '@/features/portfolio/utils/portfolio-account-filter';
import type { OwnedPortfolioPositionsAccount } from '@/features/portfolio/types/portfolio-types';

describe('portfolioAccountFilter', () => {
  it.each([
    ['/portfolio/accounts', 'all'],
    ['/portfolio/accounts/ibkr', 'ibkr'],
    ['/portfolio/accounts/alpaca', 'alpaca'],
  ] as const)('maps %s to %s', (path, filter) => {
    expect(portfolioAccountFilter(path)).toBe(filter);
  });
});

describe('filterPortfolioAccounts', () => {
  const accounts = [
    { provider: 'ibkr-flex' },
    { provider: 'alpaca-paper' },
  ] as OwnedPortfolioPositionsAccount[];

  it('keeps only accounts owned by the selected broker family', () => {
    expect(filterPortfolioAccounts(accounts, 'ibkr')).toEqual([accounts[0]]);
    expect(filterPortfolioAccounts(accounts, 'alpaca')).toEqual([accounts[1]]);
    expect(filterPortfolioAccounts(accounts, 'all')).toBe(accounts);
  });
});
