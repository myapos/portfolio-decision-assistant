import { describe, expect, it, vi } from 'vitest';

import { SetPortfolioAllocationPlan } from '#modules/portfolio/application/set-portfolio-allocation-plan';
import { InMemoryPortfolioAllocationPlanRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-allocation-plan-repository';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('SetPortfolioAllocationPlan', () => {
  it('allows the user to clear targets and overrides together', async () => {
    const repository = new InMemoryPortfolioAllocationPlanRepository();
    const execute = vi.fn(() =>
      Promise.reject(new Error('Portfolio positions are unavailable')),
    );
    const useCase = new SetPortfolioAllocationPlan(repository, {
      execute,
    } as never);

    await useCase.execute('user-1', { targets: [], overrides: [] });

    await expect(repository.get('user-1')).resolves.toEqual({
      targets: [],
      overrides: [],
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects targets that do not total exactly 100 percent', async () => {
    const useCase = new SetPortfolioAllocationPlan(
      new InMemoryPortfolioAllocationPlanRepository(),
      { execute: () => Promise.resolve([]) } as never,
    );

    await expect(
      useCase.execute('user-1', {
        targets: [
          {
            assetClass: 'stock',
            targetPercentage: ExactDecimal.from('99.99'),
          },
        ],
        overrides: [],
      }),
    ).rejects.toThrow('exactly 100 percent');
  });

  it('rejects overrides for instruments outside the current owned portfolio', async () => {
    const useCase = new SetPortfolioAllocationPlan(
      new InMemoryPortfolioAllocationPlanRepository(),
      { execute: () => Promise.resolve([]) } as never,
    );

    await expect(
      useCase.execute('user-1', {
        targets: [
          {
            assetClass: 'fund',
            targetPercentage: ExactDecimal.from('100'),
          },
        ],
        overrides: [
          {
            provider: 'provider',
            providerAccountId: 'other-account',
            providerInstrumentId: 'instrument',
            assetClass: 'fund',
          },
        ],
      }),
    ).rejects.toThrow('current owned instrument');
  });
});
