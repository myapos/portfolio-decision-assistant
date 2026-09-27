import { afterEach, describe, expect, it } from 'vitest';

import { buildApp } from '#app';
import { createTestBrokerConnectionStatus } from '#modules/brokers/infrastructure/testing/test-broker-connection-status';
import { createTestAuthenticateUser } from '#modules/identity/infrastructure/testing/test-authentication';
import { GetPortfolioPositions } from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { InMemoryPortfolioAccountAccess } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-account-access';

let app: ReturnType<typeof buildApp> | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('health endpoint', () => {
  it('should report that the API is available', async () => {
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
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });
});
