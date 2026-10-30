import { afterEach, describe, expect, it, vi } from 'vitest';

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

describe('IBKR Flex credential lifecycle routes', () => {
  it('returns service unavailable when credential encryption is not configured', async () => {
    app = createApp(new InMemoryPortfolioAccountAccess());

    const response = await app.inject({
      method: 'GET',
      url: '/api/broker-connections/ibkr-flex/credential',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Broker credential service unavailable',
    });
  });

  it('registers a credential only for the authenticated application user', async () => {
    const execute = vi.fn(() => Promise.resolve());
    app = createApp(new InMemoryPortfolioAccountAccess(), {
      registerIbkrFlexCredentials: { execute },
    });

    const response = await app.inject({
      method: 'PUT',
      url: '/api/broker-connections/ibkr-flex/credential',
      headers: { authorization: 'Bearer test-token' },
      payload: { token: '123456', queryId: '7890' },
    });

    expect(response.statusCode).toBe(204);
    expect(execute).toHaveBeenCalledWith('test-user', {
      token: '123456',
      queryId: '7890',
    });
    expect(response.body).toBe('');
  });

  it('rejects malformed credentials before the use case', async () => {
    const execute = vi.fn(() => Promise.resolve());
    app = createApp(new InMemoryPortfolioAccountAccess(), {
      registerIbkrFlexCredentials: { execute },
    });

    const response = await app.inject({
      method: 'PUT',
      url: '/api/broker-connections/ibkr-flex/credential',
      headers: { authorization: 'Bearer test-token' },
      payload: { token: 'not-a-token', queryId: '7890' },
    });

    expect(response.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('returns status without decrypting or returning the credential', async () => {
    app = createApp(new InMemoryPortfolioAccountAccess(), {
      getIbkrFlexCredentialStatus: {
        execute: () => Promise.resolve({ registered: true }),
      },
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/broker-connections/ibkr-flex/credential',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ registered: true });
  });

  it('disconnects idempotently and requires provider revocation', async () => {
    const execute = vi.fn(() => Promise.resolve({ disconnected: true }));
    app = createApp(new InMemoryPortfolioAccountAccess(), {
      disconnectIbkrFlexCredential: { execute },
    });

    const response = await app.inject({
      method: 'DELETE',
      url: '/api/broker-connections/ibkr-flex/credential',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(execute).toHaveBeenCalledWith('test-user');
    expect(response.json()).toEqual({
      disconnected: true,
      providerRevocationRequired: true,
    });
  });
});

function createApp(
  accountAccess: InMemoryPortfolioAccountAccess,
  lifecycle: {
    registerIbkrFlexCredentials?: {
      execute: (
        userId: string,
        input: { token: string; queryId: string },
      ) => Promise<void>;
    };
    disconnectIbkrFlexCredential?: {
      execute: (userId: string) => Promise<{ disconnected: boolean }>;
    };
    getIbkrFlexCredentialStatus?: {
      execute: (userId: string) => Promise<{ registered: boolean }>;
    };
  } = {},
) {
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
    ...lifecycle,
  });
}
