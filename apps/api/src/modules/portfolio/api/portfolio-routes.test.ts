import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildApp } from '#app';
import { createTestBrokerConnectionStatus } from '#modules/brokers/infrastructure/testing/test-broker-connection-status';
import { createTestAuthenticateUser } from '#modules/identity/infrastructure/testing/test-authentication';
import {
  AuthenticateUser,
  IdentityProviderUnavailableError,
} from '#modules/identity/public';
import {
  BrokerIntegrationError,
  MockBrokerAdapter,
} from '#modules/brokers/public';
import {
  GetOwnedPortfolioPositions,
  GetOwnedPortfolioOverview,
  GetPortfolioPositions,
  SetPortfolioReportingCurrency,
  SynchronizePortfolioCashBalances,
  SynchronizePortfolioPositions,
} from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { InMemoryPortfolioAccountAccess } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-account-access';
import { InMemoryPortfolioValuationPreference } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-valuation-preference';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

let app: ReturnType<typeof buildApp> | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('portfolio positions route', () => {
  it('returns positions grouped by every account owned by the user', async () => {
    const repository = new InMemoryPortfolioRepository();
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-10-31T12:00:00.000Z'),
    }).execute('ibkr-flex', 'MOCK-ACCOUNT-001');
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-10-31T12:01:00.000Z'),
    }).execute('alpaca-paper', 'MOCK-ACCOUNT-001');
    await new SynchronizePortfolioCashBalances(
      new MockBrokerAdapter(),
      repository,
      () => new Date('2026-10-31T12:01:00.000Z'),
    ).execute('alpaca-paper', 'MOCK-ACCOUNT-001');
    const ownership = {
      assign: () => Promise.resolve(),
      listOwnedAccountIds: () => Promise.resolve([]),
      listOwnedAccounts: () =>
        Promise.resolve([
          {
            provider: 'alpaca-paper',
            providerAccountId: 'MOCK-ACCOUNT-001',
          },
          {
            provider: 'ibkr-flex',
            providerAccountId: 'MOCK-ACCOUNT-001',
          },
        ]),
    };
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        repository,
        new InMemoryPortfolioAccountAccess(),
      ),
      getOwnedPortfolioOverview: testOverview(repository, ownership),
      getOwnedPortfolioPositions: new GetOwnedPortfolioPositions(
        repository,
        ownership,
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/accounts/positions',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      accounts: [
        {
          provider: 'alpaca-paper',
          positions: [{}, {}],
          freshness: { lastSuccessfulAt: '2026-10-31T12:01:00.000Z' },
          cashBalances: [{ currency: 'USD', cash: '250.75' }],
          cashFreshness: { lastSuccessfulAt: '2026-10-31T12:01:00.000Z' },
        },
        {
          provider: 'ibkr-flex',
          positions: [{}, {}],
          freshness: { lastSuccessfulAt: '2026-10-31T12:00:00.000Z' },
        },
      ],
    });

    const valuationResponse = await app.inject({
      method: 'GET',
      url: '/api/portfolio/valuation',
      headers: { authorization: 'Bearer test-token' },
    });
    expect(valuationResponse.statusCode).toBe(200);
    expect(valuationResponse.json()).toMatchObject({
      reportingCurrency: 'EUR',
      positionSubtotal: {
        availability: 'unavailable',
        currency: 'EUR',
        reasons: ['market-value-unavailable'],
      },
    });
  });

  it('persists an authenticated reporting-currency selection', async () => {
    const preference = new InMemoryPortfolioValuationPreference();
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
        new InMemoryPortfolioAccountAccess(),
      ),
      setPortfolioReportingCurrency: new SetPortfolioReportingCurrency(
        preference,
      ),
    });

    const response = await app.inject({
      method: 'PUT',
      url: '/api/portfolio/valuation-preference',
      headers: { authorization: 'Bearer test-token' },
      payload: { reportingCurrency: 'USD' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ reportingCurrency: 'USD' });
    await expect(preference.getReportingCurrency('test-user')).resolves.toEqual(
      CurrencyCode.from('USD'),
    );
  });

  it('should serialize exact values, provenance, unavailable data, and freshness', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    }).execute('mock', 'MOCK-ACCOUNT-001');
    accountAccess.grant('test-user', 'mock', 'MOCK-ACCOUNT-001');
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        repository,
        accountAccess,
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/providers/mock/accounts/MOCK-ACCOUNT-001/positions',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      positions: [
        expect.objectContaining({
          providerInstrumentId: 'MOCK-US-STOCK-001',
          quantity: '12.625934',
          currentPrice: {
            availability: 'available',
            value: '127.883741',
            provenance: 'broker-reported',
          },
          marketValue: {
            availability: 'available',
            value: '1614.651673539094',
            provenance: 'derived',
          },
          averageCost: {
            availability: 'unavailable',
            reason: 'not-reported',
          },
        }),
        expect.objectContaining({
          providerInstrumentId: 'MOCK-EU-STOCK-001',
          quantity: '0',
          currentPrice: {
            availability: 'unavailable',
            reason: 'not-reported',
          },
        }),
      ],
      freshness: {
        status: 'current',
        lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
        providerObservedAt: '2026-08-22T11:59:55.000Z',
        asOfDate: null,
      },
    });
  });

  it('should return empty state for an account without synchronized positions', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    accountAccess.grant('test-user', 'mock', 'UNKNOWN');
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        repository,
        accountAccess,
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/providers/mock/accounts/UNKNOWN/positions',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      positions: [],
      freshness: { status: 'never-synchronized' },
    });
  });

  it('should expose failed freshness while retaining prior valid positions', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    }).execute('mock', 'MOCK-ACCOUNT-001');
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter({
        positionsError: new BrokerIntegrationError(
          'RATE_LIMIT',
          'Synthetic rate limit',
          { retryable: true },
        ),
      }),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:02:00.000Z'),
    }).execute('mock', 'MOCK-ACCOUNT-001');
    accountAccess.grant('test-user', 'mock', 'MOCK-ACCOUNT-001');
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        repository,
        accountAccess,
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/providers/mock/accounts/MOCK-ACCOUNT-001/positions',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      positions: [{}, {}],
      freshness: {
        status: 'failed',
        lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
        providerObservedAt: '2026-08-22T11:59:55.000Z',
        lastFailedAt: '2026-08-22T12:02:00.000Z',
        errorCode: 'RATE_LIMIT',
      },
    });
  });

  it('should publish the route and decimal-string contract in OpenAPI', async () => {
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
        new InMemoryPortfolioAccountAccess(),
      ),
    });
    await app.ready();

    const document = app.swagger();
    const operation =
      document.paths?.[
        '/api/portfolio/providers/{provider}/accounts/{providerAccountId}/positions'
      ]?.get;

    expect(operation?.operationId).toBe('getPortfolioPositions');
    expect(JSON.stringify(operation)).toContain(
      '"$ref":"#/components/schemas/PortfolioPositionsResponse"',
    );
    expect(JSON.stringify(document)).toContain(
      '"pattern":"^-?(?:0|[1-9]\\\\d*)(?:\\\\.\\\\d+)?$"',
    );
    expect(operation?.security).toEqual([{ bearerAuth: [] }]);
  });

  it('should reject an unauthenticated request', async () => {
    const repository = new InMemoryPortfolioRepository();
    const accountAccess = new InMemoryPortfolioAccountAccess();
    accountAccess.grant('test-user', 'mock', 'MOCK-ACCOUNT-001');
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        repository,
        accountAccess,
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/providers/mock/accounts/MOCK-ACCOUNT-001/positions',
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Authentication required',
    });
  });

  it('should reject an authenticated user without account ownership', async () => {
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
        new InMemoryPortfolioAccountAccess(),
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/providers/mock/accounts/MOCK-ACCOUNT-001/positions',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      statusCode: 403,
      error: 'Forbidden',
      message: 'Portfolio account access denied',
    });
  });

  it('should report an unavailable identity provider as a service failure', async () => {
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: new AuthenticateUser(
        {
          verify: () => Promise.reject(new IdentityProviderUnavailableError()),
        },
        { resolve: () => Promise.resolve({ id: 'unused' }) },
      ),
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
        new InMemoryPortfolioAccountAccess(),
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/providers/mock/accounts/MOCK-ACCOUNT-001/positions',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Authentication service unavailable',
    });
  });

  it('accepts an authenticated background synchronization request', async () => {
    const request = vi.fn(() => ({
      disposition: 'started' as const,
      status: {
        state: 'running' as const,
        startedAt: '2026-11-07T10:00:00.000Z',
      },
    }));
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
        new InMemoryPortfolioAccountAccess(),
      ),
      portfolioSynchronization: {
        request,
        status: () => ({ state: 'idle' }),
      },
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/portfolio/synchronization',
      headers: { authorization: 'Bearer test-token' },
      payload: { mode: 'manual' },
    });

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({
      disposition: 'started',
      status: {
        state: 'running',
        startedAt: '2026-11-07T10:00:00.000Z',
      },
    });
    expect(request).toHaveBeenCalledWith('test-user', {
      bypassMinimumInterval: true,
    });
  });

  it('returns authenticated synchronization progress', async () => {
    app = buildApp({
      getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
      portfolioAccountAccess: new InMemoryPortfolioAccountAccess(),
      authenticateUser: createTestAuthenticateUser(),
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
        new InMemoryPortfolioAccountAccess(),
      ),
      portfolioSynchronization: {
        request: () => ({
          disposition: 'started',
          status: { state: 'idle' },
        }),
        status: () => ({
          state: 'completed',
          startedAt: '2026-11-07T10:00:00.000Z',
          completedAt: '2026-11-07T10:00:01.000Z',
          results: [
            {
              provider: 'alpaca-paper',
              providerAccountId: 'paper-account',
              status: 'synchronized',
              positionCount: 1,
            },
          ],
        }),
      },
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/synchronization',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      state: 'completed',
      results: [{ provider: 'alpaca-paper', status: 'synchronized' }],
    });
  });
});

function testOverview(
  repository: InMemoryPortfolioRepository,
  ownership: ConstructorParameters<typeof GetOwnedPortfolioPositions>[1],
) {
  return new GetOwnedPortfolioOverview(
    new GetOwnedPortfolioPositions(repository, ownership),
    new InMemoryPortfolioValuationPreference(),
    {
      getLatest: () =>
        Promise.resolve({
          baseCurrency: CurrencyCode.from('EUR'),
          rates: new Map([['USD', ExactDecimal.from('1.1')]]),
          observedOn: '2026-10-31',
          retrievedAt: '2026-10-31T12:00:00.000Z',
          source: 'ecb-reference-rates' as const,
        }),
    },
    () => new Date('2026-10-31T12:00:00.000Z'),
  );
}
