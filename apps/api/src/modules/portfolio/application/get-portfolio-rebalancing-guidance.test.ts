import { describe, expect, it } from 'vitest';

import { GetPortfolioRebalancingGuidance } from '#modules/portfolio/application/get-portfolio-rebalancing-guidance';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('GetPortfolioRebalancingGuidance', () => {
  it('calculates deterministic increases and decreases at the current total value', async () => {
    const useCase = new GetPortfolioRebalancingGuidance({
      execute: () =>
        Promise.resolve({
          status: 'available' as const,
          currency: 'EUR',
          totalValue: ExactDecimal.from('100'),
          valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
          categories: [
            category('bond', '10', '10', '20'),
            category('cash', '40', '40', '0'),
            category('stock', '50', '50', '80'),
          ],
          classifications: [],
          warnings: [],
        }),
    } as never);

    await expect(useCase.execute('user-1')).resolves.toMatchObject({
      status: 'available',
      portfolioValue: ExactDecimal.from('100'),
      recommendations: [
        {
          assetClass: 'bond',
          action: 'increase',
          amount: ExactDecimal.from('10'),
        },
        {
          assetClass: 'cash',
          action: 'decrease',
          amount: ExactDecimal.from('40'),
        },
        {
          assetClass: 'stock',
          action: 'increase',
          amount: ExactDecimal.from('30'),
        },
      ],
    });
  });

  it('returns hold when an asset class is exactly on target', async () => {
    const useCase = new GetPortfolioRebalancingGuidance({
      execute: () =>
        Promise.resolve({
          status: 'available' as const,
          currency: 'EUR',
          totalValue: ExactDecimal.from('100'),
          valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
          categories: [category('stock', '100', '100', '100')],
          classifications: [],
          warnings: [],
        }),
    } as never);

    await expect(useCase.execute('user-1')).resolves.toMatchObject({
      recommendations: [{ action: 'hold', amount: ExactDecimal.from('0') }],
    });
  });

  it('preserves exact target values beyond display precision', async () => {
    const useCase = new GetPortfolioRebalancingGuidance({
      execute: () =>
        Promise.resolve({
          status: 'available' as const,
          currency: 'EUR',
          totalValue: ExactDecimal.from('1.123456789012345678'),
          valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
          categories: [category('stock', '0.561728394506172839', '50', '50')],
          classifications: [],
          warnings: [],
        }),
    } as never);

    await expect(useCase.execute('user-1')).resolves.toMatchObject({
      recommendations: [
        {
          targetValue: ExactDecimal.from('0.561728394506172839'),
          action: 'hold',
          amount: ExactDecimal.from('0'),
        },
      ],
    });
  });

  it('requires classifications before producing rebalance guidance', async () => {
    const useCase = new GetPortfolioRebalancingGuidance({
      execute: () =>
        Promise.resolve({
          status: 'available' as const,
          currency: 'EUR',
          totalValue: ExactDecimal.from('100'),
          valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
          categories: [category('unclassified', '100', '100', '0')],
          classifications: [],
          warnings: ['missing-classification' as const],
        }),
    } as never);

    await expect(useCase.execute('user-1')).resolves.toEqual({
      status: 'unavailable',
      reasons: ['unclassified-holdings'],
    });
  });

  it('preserves unconfigured and unavailable allocation states', async () => {
    const unconfigured = new GetPortfolioRebalancingGuidance({
      execute: () =>
        Promise.resolve({ status: 'unconfigured', classifications: [] }),
    } as never);
    const unavailable = new GetPortfolioRebalancingGuidance({
      execute: () =>
        Promise.resolve({
          status: 'unavailable',
          targets: [],
          classifications: [],
          reasons: ['exchange-rate-unavailable'],
        }),
    } as never);

    await expect(unconfigured.execute('user-1')).resolves.toEqual({
      status: 'unconfigured',
    });
    await expect(unavailable.execute('user-1')).resolves.toEqual({
      status: 'unavailable',
      reasons: ['exchange-rate-unavailable'],
    });
  });
});

function category(
  assetClass: 'stock' | 'bond' | 'cash' | 'unclassified',
  currentValue: string,
  currentPercentage: string,
  targetPercentage: string,
) {
  const current = ExactDecimal.from(currentPercentage);
  const target = ExactDecimal.from(targetPercentage);
  return {
    assetClass,
    currentValue: ExactDecimal.from(currentValue),
    currentPercentage: current,
    targetPercentage: target,
    driftPercentage: current.subtract(target),
    concentrated: current.isGreaterThanOrEqualTo(ExactDecimal.from('50')),
  };
}
