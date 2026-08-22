import { describe, expect, it } from 'vitest';

import {
  BrokerIntegrationError,
  MockBrokerAdapter,
} from '#modules/brokers/public';
import { SynchronizePortfolioPositions } from '#modules/portfolio/application/synchronize-portfolio-positions';
import type { PortfolioRepository } from '#modules/portfolio/application/ports/portfolio-repository';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';

const accountId = 'MOCK-ACCOUNT-001';

describe('SynchronizePortfolioPositions', () => {
  it('should reconcile equivalent refreshes idempotently', async () => {
    const repository = new InMemoryPortfolioRepository();
    const synchronize = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });

    await expect(synchronize.execute(accountId)).resolves.toEqual({
      status: 'synchronized',
      positionCount: 2,
    });
    const firstState = await repository.getPositions(accountId);

    await synchronize.execute(accountId);
    const secondState = await repository.getPositions(accountId);

    expect(secondState).toHaveLength(2);
    expect(secondState).toEqual(firstState);
    await expect(repository.getPositionsFreshness(accountId)).resolves.toEqual({
      status: 'current',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
    });
  });

  it('should preserve prior positions and success freshness when refresh fails', async () => {
    const repository = new InMemoryPortfolioRepository();
    const success = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });
    await success.execute(accountId);
    const priorPositions = await repository.getPositions(accountId);

    const failed = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter({
        positionsError: new BrokerIntegrationError(
          'RATE_LIMIT',
          'Synthetic rate limit',
          { retryable: true },
        ),
      }),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:02:00.000Z'),
    });

    await expect(failed.execute(accountId)).resolves.toEqual({
      status: 'failed',
      errorCode: 'RATE_LIMIT',
    });
    await expect(repository.getPositions(accountId)).resolves.toEqual(
      priorPositions,
    );
    await expect(repository.getPositionsFreshness(accountId)).resolves.toEqual({
      status: 'failed',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
      lastFailedAt: '2026-08-22T12:02:00.000Z',
      errorCode: 'RATE_LIMIT',
    });
  });

  it('should keep previously known positions when a later response omits them', async () => {
    const repository = new InMemoryPortfolioRepository();
    const broker = new MockBrokerAdapter();
    const first = new SynchronizePortfolioPositions({
      broker,
      portfolioRepository: repository,
    });
    await first.execute(accountId);

    const observations = await broker.getPositions(accountId);
    const partialBroker = {
      getAccounts: () => broker.getAccounts(),
      getPositions: () => Promise.resolve(observations.slice(0, 1)),
    };
    const second = new SynchronizePortfolioPositions({
      broker: partialBroker,
      portfolioRepository: repository,
    });
    await second.execute(accountId);

    await expect(repository.getPositions(accountId)).resolves.toHaveLength(2);
  });

  it('should not misclassify persistence failures as broker failures', async () => {
    const repository: PortfolioRepository = {
      reconcilePositions: () =>
        Promise.reject(new Error('database unavailable')),
      recordPositionsRefreshFailure: () =>
        Promise.reject(new Error('must not be called')),
      getPositions: () => Promise.resolve([]),
      getPositionsFreshness: () =>
        Promise.resolve({ status: 'never-synchronized' }),
    };
    const synchronize = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
    });

    await expect(synchronize.execute(accountId)).rejects.toThrow(
      'database unavailable',
    );
  });
});
