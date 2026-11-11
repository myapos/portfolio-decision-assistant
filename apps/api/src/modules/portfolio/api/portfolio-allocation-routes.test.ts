import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildApp } from '#app';
import { createTestBrokerConnectionStatus } from '#modules/brokers/infrastructure/testing/test-broker-connection-status';
import { createTestAuthenticateUser } from '#modules/identity/infrastructure/testing/test-authentication';
import { GetPortfolioPositions } from '#modules/portfolio/public';
import { InMemoryPortfolioAccountAccess } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-account-access';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { ExactDecimal } from '#shared/domain/exact-decimal';

let app: ReturnType<typeof buildApp> | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('portfolio allocation routes', () => {
  it('serializes exact allocation values as decimal strings', async () => {
    app = buildAllocationApp({
      getPortfolioAllocation: {
        execute: () =>
          Promise.resolve({
            status: 'available',
            currency: 'EUR',
            totalValue: ExactDecimal.from('100'),
            categories: [
              {
                assetClass: 'fund',
                currentValue: ExactDecimal.from('60'),
                currentPercentage: ExactDecimal.from('60'),
                targetPercentage: ExactDecimal.from('50'),
                driftPercentage: ExactDecimal.from('10'),
                concentrated: true,
              },
            ],
            classifications: [],
            warnings: ['concentration'],
          }),
      } as never,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/allocation',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'available',
      totalValue: '100',
      categories: [{ driftPercentage: '10' }],
    });
  });

  it('maps validated target strings into the allocation use case', async () => {
    const execute = vi.fn(() => Promise.resolve());
    app = buildAllocationApp({
      setPortfolioAllocationPlan: { execute } as never,
    });

    const response = await app.inject({
      method: 'PUT',
      url: '/api/portfolio/allocation-plan',
      headers: { authorization: 'Bearer test-token' },
      payload: {
        targets: [
          { assetClass: 'fund', targetPercentage: '80' },
          { assetClass: 'cash', targetPercentage: '20' },
        ],
        overrides: [],
      },
    });

    expect(response.statusCode).toBe(200);
    expect(execute).toHaveBeenCalledWith('test-user', {
      targets: [
        { assetClass: 'fund', targetPercentage: ExactDecimal.from('80') },
        { assetClass: 'cash', targetPercentage: ExactDecimal.from('20') },
      ],
      overrides: [],
    });
  });
});

function buildAllocationApp(
  options: Pick<
    Parameters<typeof buildApp>[0],
    'getPortfolioAllocation' | 'setPortfolioAllocationPlan'
  >,
) {
  const accountAccess = new InMemoryPortfolioAccountAccess();
  return buildApp({
    authenticateUser: createTestAuthenticateUser(),
    getBrokerConnectionStatus: createTestBrokerConnectionStatus(),
    portfolioAccountAccess: accountAccess,
    getPortfolioPositions: new GetPortfolioPositions(
      new InMemoryPortfolioRepository(),
      accountAccess,
    ),
    ...options,
  });
}
