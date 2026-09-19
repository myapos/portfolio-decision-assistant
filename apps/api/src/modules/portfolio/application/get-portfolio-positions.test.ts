import { describe, expect, it } from 'vitest';

import { MockBrokerAdapter } from '#modules/brokers/public';
import { GetPortfolioPositions } from '#modules/portfolio/application/get-portfolio-positions';
import { SynchronizePortfolioPositions } from '#modules/portfolio/application/synchronize-portfolio-positions';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { InMemoryPortfolioAccountAccess } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-account-access';

describe('GetPortfolioPositions', () => {
  it('should return persisted positions with their resource freshness', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    const synchronize = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });
    await synchronize.execute('mock', 'MOCK-ACCOUNT-001');
    accountAccess.grant('user-1', 'mock', 'MOCK-ACCOUNT-001');

    const result = await new GetPortfolioPositions(
      repository,
      accountAccess,
    ).execute('user-1', 'mock', 'MOCK-ACCOUNT-001');

    expect(result.positions).toHaveLength(2);
    expect(result.freshness).toEqual({
      status: 'current',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
      asOfDate: null,
    });
  });

  it('should return empty never-synchronized state for an unknown account', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    accountAccess.grant('user-1', 'mock', 'UNKNOWN');
    const result = await new GetPortfolioPositions(
      repository,
      accountAccess,
    ).execute('user-1', 'mock', 'UNKNOWN');

    expect(result).toEqual({
      positions: [],
      freshness: { status: 'never-synchronized' },
    });
  });

  it('should reject access to an account owned by another user', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    accountAccess.grant('owner', 'mock', 'PRIVATE-ACCOUNT');

    await expect(
      new GetPortfolioPositions(repository, accountAccess).execute(
        'different-user',
        'mock',
        'PRIVATE-ACCOUNT',
      ),
    ).rejects.toThrow('Portfolio account access denied');
  });

  it('should keep ownership scoped to the broker provider', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    accountAccess.grant('owner', 'mock', 'SHARED-ACCOUNT-ID');

    await expect(
      new GetPortfolioPositions(repository, accountAccess).execute(
        'owner',
        'another-broker',
        'SHARED-ACCOUNT-ID',
      ),
    ).rejects.toThrow('Portfolio account access denied');
  });
});
