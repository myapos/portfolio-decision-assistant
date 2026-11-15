import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { format } from 'prettier';

import { buildApp } from '#app';
import { GetBrokerConnectionStatus } from '#modules/brokers/public';
import { createTestAuthenticateUser } from '#modules/identity/infrastructure/testing/test-authentication';
import {
  GetOwnedPortfolioPositions,
  GetOwnedPortfolioOverview,
  GetPortfolioPositions,
  SetPortfolioReportingCurrency,
  GetPortfolioAllocation,
  SetPortfolioAllocationPlan,
  RecommendPortfolioContribution,
  GetPortfolioRebalancingGuidance,
  CapturePortfolioSnapshot,
  GetPortfolioPerformance,
  GetPortfolioInsights,
} from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { InMemoryPortfolioAccountAccess } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-account-access';
import { InMemoryPortfolioValuationPreference } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-valuation-preference';
import { InMemoryPortfolioAllocationPlanRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-allocation-plan-repository';
import { InMemoryPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-history-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const outputPath = fileURLToPath(
  new URL('../openapi/openapi.json', import.meta.url),
);
const portfolioAccountAccess = new InMemoryPortfolioAccountAccess();
const portfolioRepository = new InMemoryPortfolioRepository();
const valuationPreference = new InMemoryPortfolioValuationPreference();
const allocationPlans = new InMemoryPortfolioAllocationPlanRepository();
const portfolioHistory = new InMemoryPortfolioHistoryRepository();
const portfolioAccountOwnership = {
  assign: () => Promise.resolve(),
  listOwnedAccountIds: () => Promise.resolve([]),
  listOwnedAccounts: () => Promise.resolve([]),
};
const ownedPositions = new GetOwnedPortfolioPositions(
  portfolioRepository,
  portfolioAccountOwnership,
);
const ownedOverview = new GetOwnedPortfolioOverview(
  ownedPositions,
  valuationPreference,
  {
    getLatest: () =>
      Promise.resolve({
        baseCurrency: CurrencyCode.from('EUR'),
        rates: new Map([['USD', ExactDecimal.from('1.1')]]),
        observedOn: '2026-11-06',
        retrievedAt: '2026-11-07T00:00:00.000Z',
        source: 'ecb-reference-rates' as const,
      }),
  },
);
const getPortfolioAllocation = new GetPortfolioAllocation(
  ownedOverview,
  allocationPlans,
);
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
  getOwnedPortfolioOverview: ownedOverview,
  getOwnedPortfolioPositions: ownedPositions,
  setPortfolioReportingCurrency: new SetPortfolioReportingCurrency(
    valuationPreference,
  ),
  getPortfolioAllocation,
  setPortfolioAllocationPlan: new SetPortfolioAllocationPlan(
    allocationPlans,
    ownedPositions,
  ),
  recommendPortfolioContribution: new RecommendPortfolioContribution(
    getPortfolioAllocation,
  ),
  getPortfolioRebalancingGuidance: new GetPortfolioRebalancingGuidance(
    getPortfolioAllocation,
  ),
  capturePortfolioSnapshot: new CapturePortfolioSnapshot(
    ownedOverview,
    portfolioHistory,
  ),
  getPortfolioPerformance: new GetPortfolioPerformance(portfolioHistory),
  getPortfolioInsights: new GetPortfolioInsights(
    getPortfolioAllocation,
    ownedPositions,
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
