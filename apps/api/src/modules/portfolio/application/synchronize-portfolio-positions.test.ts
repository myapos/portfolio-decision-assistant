import { describe, expect, it } from 'vitest';

import {
  BrokerIntegrationError,
  MockBrokerAdapter,
} from '#modules/brokers/public';
import { SynchronizePortfolioPositions } from '#modules/portfolio/application/synchronize-portfolio-positions';
import type { PortfolioRepository } from '#modules/portfolio/application/ports/portfolio-repository';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';

const accountId = 'MOCK-ACCOUNT-001';
const provider = 'mock';

describe('SynchronizePortfolioPositions', () => {
  it('should reconcile equivalent refreshes idempotently', async () => {
    const repository = new InMemoryPortfolioRepository();
    const synchronize = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });

    await expect(synchronize.execute(provider, accountId)).resolves.toEqual({
      status: 'synchronized',
      positionCount: 2,
    });
    const firstState = await repository.getPositionsState(provider, accountId);

    await synchronize.execute(provider, accountId);
    const secondState = await repository.getPositionsState(provider, accountId);

    expect(secondState.positions).toHaveLength(2);
    expect(secondState).toEqual(firstState);
    expect(secondState.freshness).toEqual({
      status: 'current',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
      asOfDate: null,
    });
  });

  it('should preserve prior positions and success freshness when refresh fails', async () => {
    const repository = new InMemoryPortfolioRepository();
    const success = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });
    await success.execute(provider, accountId);
    const priorState = await repository.getPositionsState(provider, accountId);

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

    await expect(failed.execute(provider, accountId)).resolves.toEqual({
      status: 'failed',
      errorCode: 'RATE_LIMIT',
    });
    const failedState = await repository.getPositionsState(provider, accountId);
    expect(failedState.positions).toEqual(priorState.positions);
    expect(failedState.freshness).toEqual({
      status: 'failed',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
      asOfDate: null,
      lastFailedAt: '2026-08-22T12:02:00.000Z',
      errorCode: 'RATE_LIMIT',
    });
  });

  it('should preserve a broker report date separately from synchronization time', async () => {
    const repository = new InMemoryPortfolioRepository();
    const mock = new MockBrokerAdapter();
    const observations = (await mock.getPositions(accountId)).map(
      (position) => ({
        ...position,
        asOfDate: '2026-08-21',
      }),
    );
    const synchronize = new SynchronizePortfolioPositions({
      broker: {
        getAccounts: () => mock.getAccounts(),
        getPositions: () => Promise.resolve(observations),
      },
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });

    await synchronize.execute(provider, accountId);
    const state = await repository.getPositionsState(provider, accountId);
    expect(state.freshness).toMatchObject({
      asOfDate: '2026-08-21',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
    });
  });

  it('should keep previously known positions when a later response omits them', async () => {
    const repository = new InMemoryPortfolioRepository();
    const broker = new MockBrokerAdapter();
    const first = new SynchronizePortfolioPositions({
      broker,
      portfolioRepository: repository,
    });
    await first.execute(provider, accountId);

    const observations = await broker.getPositions(accountId);
    const partialBroker = {
      getAccounts: () => broker.getAccounts(),
      getPositions: () => Promise.resolve(observations.slice(0, 1)),
    };
    const second = new SynchronizePortfolioPositions({
      broker: partialBroker,
      portfolioRepository: repository,
    });
    await second.execute(provider, accountId);

    const state = await repository.getPositionsState(provider, accountId);
    expect(state.positions).toHaveLength(2);
  });

  it('should not misclassify persistence failures as broker failures', async () => {
    const repository: PortfolioRepository = {
      reconcilePositions: () =>
        Promise.reject(new Error('database unavailable')),
      recordPositionsRefreshFailure: () =>
        Promise.reject(new Error('must not be called')),
      getPositionsState: () =>
        Promise.resolve({
          positions: [],
          freshness: { status: 'never-synchronized' },
        }),
      reconcileCashBalances: () => Promise.resolve(),
      recordCashBalancesRefreshFailure: () => Promise.resolve(),
      getCashBalancesState: () =>
        Promise.resolve({
          balances: [],
          freshness: { status: 'never-synchronized' },
        }),
    };
    const synchronize = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
    });

    await expect(synchronize.execute(provider, accountId)).rejects.toThrow(
      'database unavailable',
    );
  });
});
