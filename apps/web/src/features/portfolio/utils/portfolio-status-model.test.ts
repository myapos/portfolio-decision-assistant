import { describe, expect, it } from 'vitest';
import {
  portfolioStatusColor,
  portfolioStatusLabel,
  portfolioStatusModel,
} from '@/features/portfolio/utils/portfolio-status-model';
import type { OwnedPortfolioPositionsAccount } from '@/features/portfolio/types/portfolio-types';

describe('portfolioStatusModel', () => {
  const current = {
    status: 'current' as const,
    lastSuccessfulAt: '2026-11-20T12:00:00.000Z',
    providerObservedAt: null,
    asOfDate: null,
  };
  const account = {
    provider: 'alpaca-paper',
    freshness: current,
    cashFreshness: current,
  } as OwnedPortfolioPositionsAccount;

  it('prioritizes synchronization and portfolio failure states', () => {
    expect(
      portfolioStatusModel({
        accounts: [account],
        isPortfolioError: true,
        isSynchronizing: true,
      }).kind,
    ).toBe('synchronizing');
    expect(
      portfolioStatusModel({
        accounts: [account],
        isPortfolioError: true,
        isSynchronizing: false,
      }).kind,
    ).toBe('unavailable');
  });

  it('retains the latest successful resource time', () => {
    expect(
      portfolioStatusModel({
        accounts: [account],
        isPortfolioError: false,
        isSynchronizing: false,
      }).latestSuccessfulAt,
    ).toBe(current.lastSuccessfulAt);
  });

  it('does not call a portfolio up to date when a resource never synchronized', () => {
    const result = portfolioStatusModel({
      accounts: [
        {
          ...account,
          cashFreshness: { status: 'never-synchronized' },
        },
      ],
      isPortfolioError: false,
      isSynchronizing: false,
    });

    expect(result.kind).toBe('partially-available');
    expect(result.missingResources).toEqual(['Alpaca cash balances']);
  });

  it('provides visible labels and semantic colors', () => {
    expect(portfolioStatusLabel('partially-available')).toBe(
      'Partially available',
    );
    expect(portfolioStatusColor('up-to-date')).toBe('text-success');
  });
});
