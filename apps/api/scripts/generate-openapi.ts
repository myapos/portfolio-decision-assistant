import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { format } from 'prettier';

import { buildApp } from '#app';
import { GetBrokerConnectionStatus } from '#modules/brokers/public';
import { createTestAuthenticateUser } from '#modules/identity/infrastructure/testing/test-authentication';
import {
  GetOwnedPortfolioPositions,
  GetPortfolioPositions,
} from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { InMemoryPortfolioAccountAccess } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-account-access';

const outputPath = fileURLToPath(
  new URL('../openapi/openapi.json', import.meta.url),
);
const portfolioAccountAccess = new InMemoryPortfolioAccountAccess();
const portfolioRepository = new InMemoryPortfolioRepository();
const portfolioAccountOwnership = {
  assign: () => Promise.resolve(),
  listOwnedAccountIds: () => Promise.resolve([]),
  listOwnedAccounts: () => Promise.resolve([]),
};
const app = buildApp({
  authenticateUser: createTestAuthenticateUser(),
  getBrokerConnectionStatus: new GetBrokerConnectionStatus({
    check: () =>
      Promise.resolve({
        state: 'ready' as const,
        checkedAt: '2026-09-27T00:00:00.000Z',
      }),
  }),
  ibkrPortfolioProviders: new Set(['ibkr-flex']),
  getPortfolioPositions: new GetPortfolioPositions(
    portfolioRepository,
    portfolioAccountAccess,
  ),
  getOwnedPortfolioPositions: new GetOwnedPortfolioPositions(
    portfolioRepository,
    portfolioAccountOwnership,
  ),
  portfolioSynchronization: {
    request: () => ({
      disposition: 'started',
      status: {
        state: 'running',
        startedAt: '2026-11-07T00:00:00.000Z',
      },
    }),
    status: () => ({ state: 'idle' }),
  },
  portfolioAccountAccess,
});

await app.ready();
const generated = await format(JSON.stringify(app.swagger()), {
  parser: 'json',
});
await app.close();

if (process.argv.includes('--check')) {
  const checked = await readFile(outputPath, 'utf8').catch(() => '');
  if (checked !== generated) {
    throw new Error(
      'OpenAPI artifact is stale; run npm run openapi:generate --workspace @portfolio-decision-assistant/api',
    );
  }
} else {
  await mkdir(fileURLToPath(new URL('../openapi', import.meta.url)), {
    recursive: true,
  });
  await writeFile(outputPath, generated);
}
