import { afterEach, describe, expect, it } from 'vitest';

import { buildApp } from '#app';
import {
  BrokerIntegrationError,
  MockBrokerAdapter,
} from '#modules/brokers/public';
import {
  GetPortfolioPositions,
  SynchronizePortfolioPositions,
} from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';

let app: ReturnType<typeof buildApp> | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('portfolio positions route', () => {
  it('should serialize exact values, provenance, unavailable data, and freshness', async () => {
    const repository = new InMemoryPortfolioRepository();
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    }).execute('MOCK-ACCOUNT-001');
    app = buildApp({
      getPortfolioPositions: new GetPortfolioPositions(repository),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/accounts/MOCK-ACCOUNT-001/positions',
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
      },
    });
  });

  it('should return empty state for an account without synchronized positions', async () => {
    app = buildApp({
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
      ),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/accounts/UNKNOWN/positions',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      positions: [],
      freshness: { status: 'never-synchronized' },
    });
  });

  it('should expose failed freshness while retaining prior valid positions', async () => {
    const repository = new InMemoryPortfolioRepository();
    await new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    }).execute('MOCK-ACCOUNT-001');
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
    }).execute('MOCK-ACCOUNT-001');
    app = buildApp({
      getPortfolioPositions: new GetPortfolioPositions(repository),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/portfolio/accounts/MOCK-ACCOUNT-001/positions',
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
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
      ),
    });
    await app.ready();

    const document = app.swagger();
    const operation =
      document.paths?.['/api/portfolio/accounts/{providerAccountId}/positions']
        ?.get;

    expect(operation?.operationId).toBe('getPortfolioPositions');
    expect(JSON.stringify(operation)).toContain(
      '"$ref":"#/components/schemas/PortfolioPositionsResponse"',
    );
    expect(JSON.stringify(document)).toContain(
      '"pattern":"^-?(?:0|[1-9]\\\\d*)(?:\\\\.\\\\d+)?$"',
    );
  });
});
