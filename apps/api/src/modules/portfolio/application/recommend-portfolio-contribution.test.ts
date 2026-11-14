import { describe, expect, it } from 'vitest';

import {
  InvalidPortfolioContributionError,
  RecommendPortfolioContribution,
} from '#modules/portfolio/application/recommend-portfolio-contribution';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('RecommendPortfolioContribution', () => {
  it('allocates new money proportionally to post-contribution shortfalls', async () => {
    const useCase = new RecommendPortfolioContribution({
      execute: () =>
        Promise.resolve({
          status: 'available' as const,
          currency: 'EUR',
          totalValue: ExactDecimal.from('100'),
          valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
          categories: [
            category('stock', '40', '40', '50'),
            category('bond', '20', '20', '30'),
            category('cash', '40', '40', '20'),
          ],
          classifications: [],
          warnings: [],
        }),
    } as never);

    const result = await useCase.execute('user-1', ExactDecimal.from('10'));

    expect(result).toMatchObject({
      status: 'available',
      contributionAmount: ExactDecimal.from('10'),
      portfolioValueBefore: ExactDecimal.from('100'),
      portfolioValueAfter: ExactDecimal.from('110'),
      recommendations: [
        {
          assetClass: 'bond',
          recommendedContribution: ExactDecimal.from('4.64'),
          estimatedPercentage: ExactDecimal.from('22.4'),
          estimatedDriftPercentage: ExactDecimal.from('-7.6'),
        },
        {
          assetClass: 'cash',
          recommendedContribution: ExactDecimal.from('0'),
        },
        {
          assetClass: 'stock',
          recommendedContribution: ExactDecimal.from('5.36'),
          estimatedPercentage: ExactDecimal.from('41.2364'),
          estimatedDriftPercentage: ExactDecimal.from('-8.7636'),
        },
      ],
    });
  });

  it('does not recommend selling an overweight asset class', async () => {
    const useCase = new RecommendPortfolioContribution({
      execute: () =>
        Promise.resolve({
          status: 'available' as const,
          currency: 'EUR',
          totalValue: ExactDecimal.from('100'),
          valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
          categories: [
            category('stock', '80', '80', '50'),
            category('bond', '20', '20', '50'),
          ],
          classifications: [],
          warnings: [],
        }),
    } as never);

    const result = await useCase.execute('user-1', ExactDecimal.from('10'));

    expect(result).toMatchObject({
      status: 'available',
      recommendations: [
        {
          assetClass: 'bond',
          recommendedContribution: ExactDecimal.from('10'),
        },
        {
          assetClass: 'stock',
          recommendedContribution: ExactDecimal.from('0'),
        },
      ],
    });
  });

  it('reports that targets must be configured first', async () => {
    const useCase = new RecommendPortfolioContribution({
      execute: () =>
        Promise.resolve({ status: 'unconfigured', classifications: [] }),
    } as never);

    await expect(
      useCase.execute('user-1', ExactDecimal.from('100')),
    ).resolves.toEqual({ status: 'unconfigured' });
  });

  it('preserves allocation unavailability reasons', async () => {
    const useCase = new RecommendPortfolioContribution({
      execute: () =>
        Promise.resolve({
          status: 'unavailable',
          targets: [],
          classifications: [],
          reasons: ['exchange-rate-unavailable'],
        }),
    } as never);

    await expect(
      useCase.execute('user-1', ExactDecimal.from('100')),
    ).resolves.toEqual({
      status: 'unavailable',
      reasons: ['exchange-rate-unavailable'],
    });
  });

  it('rejects a contribution below the supported currency increment', async () => {
    const useCase = new RecommendPortfolioContribution({} as never);

    await expect(
      useCase.execute('user-1', ExactDecimal.from('0.001')),
    ).rejects.toBeInstanceOf(InvalidPortfolioContributionError);
  });

  it('rejects contribution precision beyond two decimal places', async () => {
    const useCase = new RecommendPortfolioContribution({} as never);

    await expect(
      useCase.execute('user-1', ExactDecimal.from('1.001')),
    ).rejects.toBeInstanceOf(InvalidPortfolioContributionError);
  });

  it('accepts a positive amount with one decimal place', async () => {
    const useCase = new RecommendPortfolioContribution({
      execute: () =>
        Promise.resolve({ status: 'unconfigured', classifications: [] }),
    } as never);

    await expect(
      useCase.execute('user-1', ExactDecimal.from('0.1')),
    ).resolves.toEqual({ status: 'unconfigured' });
  });
});

function category(
  assetClass: 'stock' | 'bond' | 'cash',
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
