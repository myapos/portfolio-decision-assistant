import { afterEach, describe, expect, it } from 'vitest';

import { buildApp } from '#app';
import { GetBrokerConnectionStatus } from '#modules/brokers/public';
import { createTestAuthenticateUser } from '#modules/identity/infrastructure/testing/test-authentication';
import { GetPortfolioPositions } from '#modules/portfolio/public';
import { InMemoryPortfolioAccountAccess } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-account-access';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';

const statusUrl =
  '/api/broker-connections/ibkr/providers/ibkr-flex/accounts/PAPER/status';
let app: ReturnType<typeof buildApp> | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('broker connection status route', () => {
  it('should return the canonical IBKR connection state to an owning user', async () => {
    const accountAccess = new InMemoryPortfolioAccountAccess();
    accountAccess.grant('test-user', 'ibkr-flex', 'PAPER');
    app = createApp(accountAccess);

    const response = await app.inject({
      method: 'GET',
      url: statusUrl,
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      provider: 'ibkr',
      state: 'authentication-required',
      checkedAt: '2026-09-27T10:00:00.000Z',
    });
  });

  it('should reject an unauthenticated connection probe', async () => {
    app = createApp(new InMemoryPortfolioAccountAccess());
    const response = await app.inject({ method: 'GET', url: statusUrl });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Authentication required',
    });
  });

  it('should reject a user without access to the requested account', async () => {
    app = createApp(new InMemoryPortfolioAccountAccess());
    const response = await app.inject({
      method: 'GET',
      url: statusUrl,
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      statusCode: 403,
      error: 'Forbidden',
      message: 'Portfolio account access denied',
    });
  });

  it('should reject an owned account that is not associated with IBKR', async () => {
    const accountAccess = new InMemoryPortfolioAccountAccess();
    accountAccess.grant('test-user', 'mock', 'MOCK-ACCOUNT-001');
    app = createApp(accountAccess);
    const response = await app.inject({
      method: 'GET',
      url: '/api/broker-connections/ibkr/providers/mock/accounts/MOCK-ACCOUNT-001/status',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      error: 'Forbidden',
      message: 'Portfolio account access denied',
    });
  });
});

function createApp(accountAccess: InMemoryPortfolioAccountAccess) {
  return buildApp({
    authenticateUser: createTestAuthenticateUser(),
    getBrokerConnectionStatus: new GetBrokerConnectionStatus({
      check: () =>
        Promise.resolve({
          state: 'authentication-required',
          checkedAt: '2026-09-27T10:00:00.000Z',
        }),
    }),
    ibkrPortfolioProviders: new Set(['ibkr-flex']),
    getPortfolioPositions: new GetPortfolioPositions(
      new InMemoryPortfolioRepository(),
      accountAccess,
    ),
    portfolioAccountAccess: accountAccess,
  });
}
