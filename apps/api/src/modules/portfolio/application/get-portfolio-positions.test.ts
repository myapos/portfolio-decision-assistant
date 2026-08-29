import { describe, expect, it } from 'vitest';

import { MockBrokerAdapter } from '#modules/brokers/public';
import { GetPortfolioPositions } from '#modules/portfolio/application/get-portfolio-positions';
import { SynchronizePortfolioPositions } from '#modules/portfolio/application/synchronize-portfolio-positions';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';

describe('GetPortfolioPositions', () => {
  it('should return persisted positions with their resource freshness', async () => {
    const repository = new InMemoryPortfolioRepository();
    const synchronize = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });
    await synchronize.execute('MOCK-ACCOUNT-001');

    const result = await new GetPortfolioPositions(repository).execute(
      'MOCK-ACCOUNT-001',
    );

    expect(result.positions).toHaveLength(2);
    expect(result.freshness).toEqual({
      status: 'current',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
    });
  });

  it('should return empty never-synchronized state for an unknown account', async () => {
    const result = await new GetPortfolioPositions(
      new InMemoryPortfolioRepository(),
    ).execute('UNKNOWN');

    expect(result).toEqual({
      positions: [],
      freshness: { status: 'never-synchronized' },
    });
  });
});
