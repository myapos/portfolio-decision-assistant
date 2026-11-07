import { describe, expect, it } from 'vitest';

import {
  BrokerIntegrationError,
  MockBrokerAdapter,
  type AlpacaPaperCredentials,
} from '#modules/brokers/public';
import type { PortfolioAccountOwnership } from '#modules/portfolio/public';
import {
  PortfolioAccountOwnershipConflictError,
  SynchronizePortfolioPositions,
} from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { SynchronizeOwnedPortfolioAccounts } from '#workflows/portfolio-sync/synchronize-owned-portfolio-accounts';

const credentials: AlpacaPaperCredentials = {
  keyId: 'test-key',
  secretKey: 'test-secret',
};

describe('SynchronizeOwnedPortfolioAccounts', () => {
  it('synchronizes available providers independently', async () => {
    const repository = new InMemoryPortfolioRepository();
    const ownership = createOwnership([
      {
        userId: 'user-1',
        provider: 'ibkr-flex',
        providerAccountId: 'MOCK-ACCOUNT-001',
      },
    ]);
    const workflow = new SynchronizeOwnedPortfolioAccounts({
      alpacaCredentialVault: { load: () => Promise.resolve(credentials) },
      createAlpacaBroker: () => new MockBrokerAdapter(),
      ibkrCpgwConnectionProbe: {
        check: () =>
          Promise.resolve({
            state: 'ready',
            checkedAt: '2026-11-07T10:00:00.000Z',
          }),
      },
      createIbkrCpgwBroker: () => new MockBrokerAdapter(),
      portfolioRepository: repository,
      portfolioAccountOwnership: ownership,
      maxAttempts: 1,
    });

    const results = await workflow.execute('user-1');

    expect(results).toEqual([
      expect.objectContaining({
        provider: 'alpaca-paper',
        status: 'synchronized',
        positionCount: 2,
      }),
      expect.objectContaining({
        provider: 'ibkr-cpgw',
        status: 'synchronized',
        positionCount: 2,
      }),
    ]);
    expect(await ownership.listOwnedAccounts('user-1')).toEqual([
      {
        provider: 'ibkr-flex',
        providerAccountId: 'MOCK-ACCOUNT-001',
      },
      {
        provider: 'alpaca-paper',
        providerAccountId: 'MOCK-ACCOUNT-001',
      },
      {
        provider: 'ibkr-cpgw',
        providerAccountId: 'MOCK-ACCOUNT-001',
      },
    ]);
  });

  it('skips unavailable CPGW while preserving successful Alpaca work', async () => {
    const repository = new InMemoryPortfolioRepository();
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
    }).execute('ibkr-cpgw', 'MOCK-ACCOUNT-001');
    const workflow = new SynchronizeOwnedPortfolioAccounts({
      alpacaCredentialVault: { load: () => Promise.resolve(credentials) },
      createAlpacaBroker: () => new MockBrokerAdapter(),
      ibkrCpgwConnectionProbe: {
        check: () =>
          Promise.resolve({
            state: 'authentication-required',
            checkedAt: '2026-11-07T10:00:00.000Z',
          }),
      },
      createIbkrCpgwBroker: () =>
        new MockBrokerAdapter({
          positionsError: new BrokerIntegrationError(
            'BROKER_UNAVAILABLE',
            'must not be created',
            { retryable: false },
          ),
        }),
      portfolioRepository: repository,
      portfolioAccountOwnership: createOwnership([
        {
          userId: 'user-1',
          provider: 'ibkr-flex',
          providerAccountId: 'MOCK-ACCOUNT-001',
        },
        {
          userId: 'user-1',
          provider: 'ibkr-cpgw',
          providerAccountId: 'MOCK-ACCOUNT-001',
        },
      ]),
      maxAttempts: 1,
    });

    expect(await workflow.execute('user-1')).toEqual([
      expect.objectContaining({
        provider: 'alpaca-paper',
        status: 'synchronized',
      }),
      {
        provider: 'ibkr-cpgw',
        status: 'skipped',
        reason: 'authentication-required',
      },
    ]);
    await expect(
      repository.getPositionsState('ibkr-cpgw', 'MOCK-ACCOUNT-001'),
    ).resolves.toMatchObject({
      positions: expect.arrayContaining([expect.any(Object)]),
      freshness: {
        status: 'failed',
        lastSuccessfulAt: expect.any(String),
        errorCode: 'AUTHENTICATION',
      },
    });
  });

  it('retries retryable account discovery failures within the bound', async () => {
    let attempts = 0;
    const workflow = new SynchronizeOwnedPortfolioAccounts({
      alpacaCredentialVault: { load: () => Promise.resolve(credentials) },
      createAlpacaBroker: () => ({
        getAccounts: () => {
          attempts += 1;
          if (attempts === 1) {
            return Promise.reject(
              new BrokerIntegrationError('TRANSIENT', 'temporary', {
                retryable: true,
              }),
            );
          }
          return new MockBrokerAdapter().getAccounts();
        },
        getPositions: (accountId) =>
          new MockBrokerAdapter().getPositions(accountId),
      }),
      ibkrCpgwConnectionProbe: {
        check: () =>
          Promise.resolve({
            state: 'unavailable',
            checkedAt: '2026-11-07T10:00:00.000Z',
          }),
      },
      createIbkrCpgwBroker: () => new MockBrokerAdapter(),
      portfolioRepository: new InMemoryPortfolioRepository(),
      portfolioAccountOwnership: createOwnership(),
      maxAttempts: 2,
      retryDelayMs: 0,
    });

    const results = await workflow.execute('user-1');

    expect(attempts).toBe(2);
    expect(results[0]).toMatchObject({ status: 'synchronized' });
  });

  it('isolates a credential failure from another available provider', async () => {
    const workflow = new SynchronizeOwnedPortfolioAccounts({
      alpacaCredentialVault: {
        load: () => Promise.reject(new Error('credential store unavailable')),
      },
      createAlpacaBroker: () => new MockBrokerAdapter(),
      ibkrCpgwConnectionProbe: {
        check: () =>
          Promise.resolve({
            state: 'ready',
            checkedAt: '2026-11-07T10:00:00.000Z',
          }),
      },
      createIbkrCpgwBroker: () => new MockBrokerAdapter(),
      portfolioRepository: new InMemoryPortfolioRepository(),
      portfolioAccountOwnership: createOwnership([
        {
          userId: 'user-1',
          provider: 'ibkr-flex',
          providerAccountId: 'MOCK-ACCOUNT-001',
        },
      ]),
      maxAttempts: 1,
    });

    expect(await workflow.execute('user-1')).toEqual([
      {
        provider: 'alpaca-paper',
        status: 'failed',
        errorCode: 'BROKER_UNAVAILABLE',
      },
      expect.objectContaining({
        provider: 'ibkr-cpgw',
        status: 'synchronized',
      }),
    ]);
  });

  it('does not persist positions before account ownership is authorized', async () => {
    const repository = new InMemoryPortfolioRepository();
    const workflow = new SynchronizeOwnedPortfolioAccounts({
      alpacaCredentialVault: { load: () => Promise.resolve(credentials) },
      createAlpacaBroker: () => new MockBrokerAdapter(),
      ibkrCpgwConnectionProbe: {
        check: () =>
          Promise.resolve({
            state: 'unavailable',
            checkedAt: '2026-11-07T10:00:00.000Z',
          }),
      },
      createIbkrCpgwBroker: () => new MockBrokerAdapter(),
      portfolioRepository: repository,
      portfolioAccountOwnership: {
        assign: () =>
          Promise.reject(new PortfolioAccountOwnershipConflictError()),
        listOwnedAccountIds: () => Promise.resolve([]),
        listOwnedAccounts: () => Promise.resolve([]),
      },
      maxAttempts: 1,
    });

    expect(await workflow.execute('user-1')).toEqual([
      {
        provider: 'alpaca-paper',
        status: 'failed',
        errorCode: 'BROKER_UNAVAILABLE',
      },
      {
        provider: 'ibkr-cpgw',
        status: 'skipped',
        reason: 'not-connected',
      },
    ]);
    await expect(
      repository.getPositionsState('alpaca-paper', 'MOCK-ACCOUNT-001'),
    ).resolves.toEqual({
      positions: [],
      freshness: { status: 'never-synchronized' },
    });
  });
});

function createOwnership(
  initialAccounts: Array<{
    userId: string;
    provider: string;
    providerAccountId: string;
  }> = [],
): PortfolioAccountOwnership {
  const accounts = [...initialAccounts];
  return {
    assign: (userId, provider, providerAccountId) => {
      if (
        !accounts.some(
          (account) =>
            account.provider === provider &&
            account.providerAccountId === providerAccountId,
        )
      ) {
        accounts.push({ userId, provider, providerAccountId });
      }
      return Promise.resolve();
    },
    listOwnedAccountIds: (userId, provider) =>
      Promise.resolve(
        accounts
          .filter(
            (account) =>
              account.userId === userId && account.provider === provider,
          )
          .map(({ providerAccountId }) => providerAccountId),
      ),
    listOwnedAccounts: (userId) =>
      Promise.resolve(
        accounts
          .filter((account) => account.userId === userId)
          .map(({ provider, providerAccountId }) => ({
            provider,
            providerAccountId,
          })),
      ),
  };
}
