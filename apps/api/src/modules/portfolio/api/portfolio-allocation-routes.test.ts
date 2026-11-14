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
            valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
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

  it('maps a hypothetical contribution and serializes the recommendation', async () => {
    const execute = vi.fn(() =>
      Promise.resolve({
        status: 'available' as const,
        currency: 'EUR',
        contributionAmount: ExactDecimal.from('100'),
        portfolioValueBefore: ExactDecimal.from('1000'),
        portfolioValueAfter: ExactDecimal.from('1100'),
        valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
        method: 'proportional-shortfall' as const,
        recommendations: [
          {
            assetClass: 'stock' as const,
            currentPercentage: ExactDecimal.from('40'),
            targetPercentage: ExactDecimal.from('60'),
            recommendedContribution: ExactDecimal.from('100'),
            estimatedPercentage: ExactDecimal.from('45.4545'),
            estimatedDriftPercentage: ExactDecimal.from('-14.5455'),
          },
        ],
        warnings: [],
        limitations: [
          'asset-class-only' as const,
          'reporting-currency-only' as const,
          'fees-and-taxes-excluded' as const,
          'no-order-execution' as const,
        ],
      }),
    );
    app = buildAllocationApp({
      recommendPortfolioContribution: { execute } as never,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/portfolio/contribution-recommendation',
      headers: { authorization: 'Bearer test-token' },
      payload: { contributionAmount: '100' },
    });

    expect(response.statusCode).toBe(200);
    expect(execute).toHaveBeenCalledWith('test-user', ExactDecimal.from('100'));
    expect(response.json()).toMatchObject({
      status: 'available',
      contributionAmount: '100',
      recommendations: [
        {
          assetClass: 'stock',
          recommendedContribution: '100',
          estimatedDriftPercentage: '-14.5455',
        },
      ],
    });
  });

  it('rejects contribution amounts with unsupported precision', async () => {
    const execute = vi.fn();
    app = buildAllocationApp({
      recommendPortfolioContribution: { execute } as never,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/portfolio/contribution-recommendation',
      headers: { authorization: 'Bearer test-token' },
      payload: { contributionAmount: '0.001' },
    });

    expect(response.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('accepts a contribution below one with one decimal place', async () => {
    const execute = vi.fn(() =>
      Promise.resolve({ status: 'unconfigured' as const }),
    );
    app = buildAllocationApp({
      recommendPortfolioContribution: { execute } as never,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/api/portfolio/contribution-recommendation',
      headers: { authorization: 'Bearer test-token' },
      payload: { contributionAmount: '0.1' },
    });

    expect(response.statusCode).toBe(200);
    expect(execute).toHaveBeenCalledWith('test-user', ExactDecimal.from('0.1'));
  });

  it('serializes read-only rebalancing guidance as decimal strings', async () => {
    const execute = vi.fn(() =>
      Promise.resolve({
        status: 'available' as const,
        currency: 'EUR',
        portfolioValue: ExactDecimal.from('1000'),
        valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
        method: 'full-target-rebalance' as const,
        recommendations: [
          {
            assetClass: 'stock' as const,
            action: 'increase' as const,
            amount: ExactDecimal.from('300'),
            currentValue: ExactDecimal.from('500'),
            targetValue: ExactDecimal.from('800'),
            currentPercentage: ExactDecimal.from('50'),
            targetPercentage: ExactDecimal.from('80'),
          },
        ],
        warnings: [],
        limitations: [
          'asset-class-only' as const,
          'instrument-and-account-selection-unavailable' as const,
          'fees-taxes-lots-and-liquidity-unavailable' as const,
          'no-order-execution' as const,
        ],
      }),
    );
    app = buildAllocationApp({
      getPortfolioRebalancingGuidance: { execute } as never,
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/rebalancing-guidance',
      headers: { authorization: 'Bearer test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(execute).toHaveBeenCalledWith('test-user');
    expect(response.json()).toMatchObject({
      status: 'available',
      portfolioValue: '1000',
      recommendations: [
        {
          action: 'increase',
          amount: '300',
          targetValue: '800',
        },
      ],
    });
  });
});

function buildAllocationApp(
  options: Pick<
    Parameters<typeof buildApp>[0],
    | 'getPortfolioAllocation'
    | 'setPortfolioAllocationPlan'
    | 'recommendPortfolioContribution'
    | 'getPortfolioRebalancingGuidance'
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
