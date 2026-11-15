import { describe, expect, it } from 'vitest';

import type { GetPortfolioAllocation } from '#modules/portfolio/application/get-portfolio-allocation';
import { GetPortfolioInsights } from '#modules/portfolio/application/get-portfolio-insights';
import type { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('GetPortfolioInsights', () => {
  it('explains deterministic drift, concentration, stale data, and sync failure rules', async () => {
    const getAllocation = {
      execute: async () => ({
        status: 'available' as const,
        currency: 'EUR',
        totalValue: ExactDecimal.from('1000'),
        valuationCalculatedAt: '2026-11-15T12:00:00.000Z',
        categories: [
          {
            assetClass: 'stock' as const,
            currentValue: ExactDecimal.from('600'),
            currentPercentage: ExactDecimal.from('60'),
            targetPercentage: ExactDecimal.from('50'),
            driftPercentage: ExactDecimal.from('10'),
            concentrated: true,
          },
        ],
        classifications: [],
        warnings: ['stale-valuation' as const],
      }),
    } as unknown as GetPortfolioAllocation;
    const getPositions = {
      execute: async () => [
        {
          provider: 'alpaca-paper',
          providerAccountId: 'account-1',
          positions: [],
          freshness: {
            status: 'failed' as const,
            attemptedAt: '2026-11-15T12:00:00.000Z',
            lastSuccessfulAt: '2026-11-14T12:00:00.000Z',
            providerObservedAt: null,
            asOfDate: null,
            errorCode: 'provider-unavailable',
          },
          cashBalances: [],
          cashFreshness: {
            status: 'never-synchronized' as const,
            lastSuccessfulAt: null,
            providerObservedAt: null,
            asOfDate: null,
          },
          cashProvider: 'alpaca-paper',
        },
      ],
    } as unknown as GetOwnedPortfolioPositions;

    const result = await new GetPortfolioInsights(
      getAllocation,
      getPositions,
      () => new Date('2026-11-15T13:00:00.000Z'),
    ).execute('user-1');

    expect(result.evaluatedAt).toBe('2026-11-15T13:00:00.000Z');
    expect(result.insights.map(({ id }) => id)).toEqual([
      'allocation-drift:stock',
      'concentration:stock',
      'stale-data:portfolio-valuation',
      'synchronization-failure:alpaca-paper:account-1',
    ]);
    expect(result.insights[0]?.evidence).toContain(
      'Threshold: 5 percentage points',
    );
  });

  it('does not emit drift below the inclusive five-point threshold', async () => {
    const getAllocation = {
      execute: async () => ({
        status: 'available' as const,
        currency: 'EUR',
        totalValue: ExactDecimal.from('1000'),
        valuationCalculatedAt: '2026-11-15T12:00:00.000Z',
        categories: [
          {
            assetClass: 'cash' as const,
            currentValue: ExactDecimal.from('10'),
            currentPercentage: ExactDecimal.from('1'),
            targetPercentage: ExactDecimal.from('5.9999'),
            driftPercentage: ExactDecimal.from('-4.9999'),
            concentrated: false,
          },
        ],
        classifications: [],
        warnings: [],
      }),
    } as unknown as GetPortfolioAllocation;
    const getPositions = {
      execute: async () => [],
    } as unknown as GetOwnedPortfolioPositions;

    const result = await new GetPortfolioInsights(
      getAllocation,
      getPositions,
    ).execute('user-1');

    expect(result.insights).toEqual([]);
  });
});
