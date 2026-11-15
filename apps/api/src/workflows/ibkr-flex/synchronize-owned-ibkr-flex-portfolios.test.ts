import { describe, expect, it, vi } from 'vitest';

import type { BrokerAdapter } from '#modules/brokers/public';
import { BrokerIntegrationError } from '#modules/brokers/public';
import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import type {
  PortfolioAccountOwnership,
  PortfolioRepository,
} from '#modules/portfolio/public';
import { InMemoryPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-history-repository';
import { SynchronizeOwnedIbkrFlexPortfolios } from '#workflows/ibkr-flex/synchronize-owned-ibkr-flex-portfolios';

describe('SynchronizeOwnedIbkrFlexPortfolios', () => {
  it('synchronizes each credential owner and assigns discovered accounts', async () => {
    const reconcilePositions = vi.fn(() => Promise.resolve());
    const assign = vi.fn(() => Promise.resolve());
    const broker = brokerWithAccount('account-1');
    const workflow = workflowWith({
      owners: ['user-1'],
      createBroker: () => Promise.resolve(broker),
      repository: repository({ reconcilePositions }),
      ownership: {
        assign,
        listOwnedAccountIds: () => Promise.resolve([]),
        listOwnedAccounts: () => Promise.resolve([]),
      },
    });

    await expect(workflow.execute()).resolves.toEqual({
      ownerCount: 1,
      synchronizedAccountCount: 1,
      failedOwnerCount: 0,
    });
    expect(assign).toHaveBeenCalledWith('user-1', 'ibkr-flex', 'account-1');
    expect(reconcilePositions).toHaveBeenCalledOnce();
  });

  it('recreates the broker after a retryable provider failure', async () => {
    const wait = vi.fn(() => Promise.resolve());
    const createBroker = vi
      .fn<() => Promise<BrokerAdapter>>()
      .mockResolvedValueOnce({
        getAccounts: () =>
          Promise.reject(
            new BrokerIntegrationError('TRANSIENT', 'temporary', {
              retryable: true,
            }),
          ),
        getPositions: () => Promise.resolve([]),
      })
      .mockResolvedValueOnce(brokerWithAccount('account-1'));
    const workflow = workflowWith({
      owners: ['user-1'],
      createBroker,
      wait,
    });

    const result = await workflow.execute();

    expect(result.failedOwnerCount).toBe(0);
    expect(createBroker).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(5);
  });

  it('records authentication failure without retrying or exposing secrets', async () => {
    const recordAuthenticationFailure = vi.fn(() => Promise.resolve());
    const recordPositionsRefreshFailure = vi.fn(() => Promise.resolve());
    const createBroker = vi.fn(() =>
      Promise.resolve<BrokerAdapter>({
        getAccounts: () =>
          Promise.reject(
            new BrokerIntegrationError('AUTHENTICATION', 'rejected', {
              retryable: false,
            }),
          ),
        getPositions: () => Promise.resolve([]),
      }),
    );
    const workflow = workflowWith({
      owners: ['user-1'],
      createBroker,
      recordAuthenticationFailure,
      repository: repository({ recordPositionsRefreshFailure }),
      ownership: {
        assign: () => Promise.resolve(),
        listOwnedAccountIds: () => Promise.resolve(['account-1']),
        listOwnedAccounts: () => Promise.resolve([]),
      },
    });

    await expect(workflow.execute()).resolves.toEqual({
      ownerCount: 1,
      synchronizedAccountCount: 0,
      failedOwnerCount: 1,
    });
    expect(createBroker).toHaveBeenCalledOnce();
    expect(recordAuthenticationFailure).toHaveBeenCalledWith('user-1');
    expect(recordPositionsRefreshFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'ibkr-flex',
        providerAccountId: 'account-1',
        errorCode: 'AUTHENTICATION',
      }),
    );
  });
});

function workflowWith(options: {
  owners: readonly string[];
  createBroker: () => Promise<BrokerAdapter>;
  repository?: PortfolioRepository;
  ownership?: PortfolioAccountOwnership;
  wait?: (milliseconds: number) => Promise<void>;
  recordAuthenticationFailure?: (userId: string) => Promise<void>;
}) {
  return new SynchronizeOwnedIbkrFlexPortfolios({
    credentialVault: vault(options.owners, options.recordAuthenticationFailure),
    brokerFactory: { forUser: options.createBroker },
    portfolioRepository: options.repository ?? repository(),
    portfolioHistory: new InMemoryPortfolioHistoryRepository(),
    portfolioAccountOwnership: options.ownership ?? {
      assign: () => Promise.resolve(),
      listOwnedAccountIds: () => Promise.resolve([]),
      listOwnedAccounts: () => Promise.resolve([]),
    },
    maxAttempts: 2,
    retryDelayMs: 5,
    wait: options.wait ?? (() => Promise.resolve()),
  });
}

function vault(
  owners: readonly string[],
  recordAuthenticationFailure: (userId: string) => Promise<void> = () =>
    Promise.resolve(),
): IbkrFlexCredentialVault {
  return {
    replace: () => Promise.resolve(),
    load: () => Promise.resolve(null),
    has: () => Promise.resolve(false),
    disconnect: () => Promise.resolve(false),
    listOwnerUserIds: () => Promise.resolve(owners),
    recordAuthenticationFailure,
  };
}

function brokerWithAccount(
  providerAccountId: string,
): BrokerAdapter & { getTransactions: () => Promise<readonly never[]> } {
  return {
    getAccounts: () =>
      Promise.resolve([
        {
          providerAccountId,
          baseCurrency: { status: 'unavailable', reason: 'not-reported' },
          providerObservedAt: null,
          retrievedAt: '2026-10-30T08:00:00.000Z',
        },
      ]),
    getPositions: () => Promise.resolve([]),
    getTransactions: () => Promise.resolve([]),
  };
}

function repository(
  overrides: Partial<PortfolioRepository> = {},
): PortfolioRepository {
  return {
    reconcilePositions: () => Promise.resolve(),
    recordPositionsRefreshFailure: () => Promise.resolve(),
    getPositionsState: () =>
      Promise.resolve({
        positions: [],
        freshness: {
          status: 'current',
          lastSuccessfulAt: '2026-10-30T08:00:00.000Z',
          providerObservedAt: null,
          asOfDate: null,
          lastFailedAt: null,
          errorCode: null,
        },
      }),
    reconcileCashBalances: () => Promise.resolve(),
    recordCashBalancesRefreshFailure: () => Promise.resolve(),
    getCashBalancesState: () =>
      Promise.resolve({
        balances: [],
        freshness: { status: 'never-synchronized' },
      }),
    ...overrides,
  };
}
