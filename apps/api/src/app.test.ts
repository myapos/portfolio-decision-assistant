import { afterEach, describe, expect, it } from 'vitest';

import { buildApp } from '#app';
import { GetPortfolioPositions } from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';

let app: ReturnType<typeof buildApp> | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('health endpoint', () => {
  it('should report that the API is available', async () => {
    app = buildApp({
      getPortfolioPositions: new GetPortfolioPositions(
        new InMemoryPortfolioRepository(),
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
