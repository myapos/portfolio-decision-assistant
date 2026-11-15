import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { buildApp } from '#app';
import {
  DisconnectIbkrFlexCredential,
  GetBrokerConnectionStatus,
  GetIbkrFlexCredentialStatus,
  RegisterIbkrFlexCredentials,
} from '#modules/brokers/public';
import { IbkrCpgwConnectionProbe } from '#modules/brokers/infrastructure/ibkr-cpgw/ibkr-cpgw-connection-probe';
import { IbkrCpgwAdapter } from '#modules/brokers/infrastructure/ibkr-cpgw/ibkr-cpgw-adapter';
import { AlpacaPaperAdapter } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-adapter';
import { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';
import { PrismaAlpacaPaperCredentialVault } from '#modules/brokers/infrastructure/alpaca-paper/prisma-alpaca-paper-credential-vault';
import { IbkrFlexBrokerFactory } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-broker-factory';
import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { AuthenticateUser } from '#modules/identity/public';
import { Auth0TokenVerifier } from '#modules/identity/infrastructure/auth0/auth0-token-verifier';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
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
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { PrismaPortfolioAccountAccess } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-access';
import { PrismaPortfolioAccountOwnership } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-ownership';
import { PrismaPortfolioValuationPreference } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-valuation-preference';
import { PrismaPortfolioAllocationPlanRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-allocation-plan-repository';
import { PrismaPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-history-repository';
import { EcbReferenceExchangeRates } from '#modules/portfolio/infrastructure/ecb/ecb-reference-exchange-rates';
import { resolveLocalOnlyHost } from '#shared/infrastructure/runtime/listen-host';
import {
  IbkrFlexScheduler,
  parseIbkrFlexSyncInterval,
} from '#workflows/ibkr-flex/ibkr-flex-scheduler';
import { SynchronizeOwnedIbkrFlexPortfolios } from '#workflows/ibkr-flex/synchronize-owned-ibkr-flex-portfolios';
import { PortfolioSynchronizationCoordinator } from '#workflows/portfolio-sync/portfolio-synchronization-coordinator';
import { SynchronizeOwnedPortfolioAccounts } from '#workflows/portfolio-sync/synchronize-owned-portfolio-accounts';
import {
  parsePortfolioSyncInterval,
  PortfolioSynchronizationScheduler,
} from '#workflows/portfolio-sync/portfolio-synchronization-scheduler';

loadEnvironment({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to start the API');
}

const auth0Domain = process.env.AUTH0_DOMAIN;
const auth0Audience = process.env.AUTH0_AUDIENCE;
if (!auth0Domain || !auth0Audience) {
  throw new Error(
    'AUTH0_DOMAIN and AUTH0_AUDIENCE are required to start the API',
  );
}

const prisma = createPrismaClient(databaseUrl);
const portfolioRepository = new PrismaPortfolioRepository(prisma);
const portfolioAccountAccess = new PrismaPortfolioAccountAccess(prisma);
const portfolioAccountOwnership = new PrismaPortfolioAccountOwnership(prisma);
const portfolioValuationPreference = new PrismaPortfolioValuationPreference(
  prisma,
);
const portfolioAllocationPlans = new PrismaPortfolioAllocationPlanRepository(
  prisma,
);
const portfolioHistory = new PrismaPortfolioHistoryRepository(prisma, {
  historyProviderByOwnedProvider: { 'ibkr-cpgw': 'ibkr-flex' },
  isProviderVisible: (provider) =>
    provider !== 'mock' || process.env.PDA_ENABLE_MOCK_BROKER === 'true',
});
const getOwnedPortfolioPositions = new GetOwnedPortfolioPositions(
  portfolioRepository,
  portfolioAccountOwnership,
  {
    isProviderVisible: (provider) =>
      provider !== 'mock' || process.env.PDA_ENABLE_MOCK_BROKER === 'true',
    equivalentProviderPrecedence: [['ibkr-cpgw', 'ibkr-flex']],
  },
);
const ibkrCpgwConnectionProbe = new IbkrCpgwConnectionProbe({
  ...(process.env.IBKR_CPGW_BASE_URL === undefined
    ? {}
    : { baseUrl: process.env.IBKR_CPGW_BASE_URL }),
});
const configuredCredentialVaults = createConfiguredCredentialVaults();
const getOwnedPortfolioOverview = new GetOwnedPortfolioOverview(
  getOwnedPortfolioPositions,
  portfolioValuationPreference,
  new EcbReferenceExchangeRates(),
);
const getPortfolioAllocation = new GetPortfolioAllocation(
  getOwnedPortfolioOverview,
  portfolioAllocationPlans,
);
const portfolioSynchronization = new PortfolioSynchronizationCoordinator(
  (userId) =>
    new SynchronizeOwnedPortfolioAccounts({
      alpacaCredentialVault: configuredCredentialVaults?.alpaca ?? {
        load: () => Promise.resolve(null),
      },
      createAlpacaBroker: (credentials) =>
        new AlpacaPaperAdapter({ credentials }),
      ibkrCpgwConnectionProbe,
      createIbkrCpgwBroker: () =>
        new IbkrCpgwAdapter({
          ...(process.env.IBKR_CPGW_BASE_URL === undefined
            ? {}
            : { baseUrl: process.env.IBKR_CPGW_BASE_URL }),
        }),
      portfolioRepository,
      portfolioHistory,
      portfolioAccountOwnership,
    }).execute(userId),
  {
    minimumIntervalMs: parseMinimumSyncInterval(
      process.env.PORTFOLIO_SYNC_MIN_INTERVAL_SECONDS,
    ),
  },
);
const portfolioSyncSchedule = parsePortfolioSyncInterval(
  process.env.PORTFOLIO_SYNC_INTERVAL_MINUTES,
);
const portfolioSyncScheduler =
  portfolioSyncSchedule.enabled === false
    ? undefined
    : new PortfolioSynchronizationScheduler(
        portfolioAccountOwnership,
        portfolioSynchronization,
        portfolioSyncSchedule.intervalMs,
        {
          info: (ownerCount) => {
            console.info(
              'Periodic portfolio synchronization requested',
              JSON.stringify({ ownerCount }),
            );
          },
          error: () => {
            console.error('Periodic portfolio synchronization failed');
          },
        },
      );
const flexSchedule = parseIbkrFlexSyncInterval(
  process.env.IBKR_FLEX_SYNC_INTERVAL_MINUTES,
);
const flexScheduler =
  flexSchedule.enabled === false
    ? undefined
    : createFlexScheduler(flexSchedule.intervalMs);
const app = buildApp({
  authenticateUser: new AuthenticateUser(
    new Auth0TokenVerifier({ domain: auth0Domain, audience: auth0Audience }),
    new PrismaUserIdentityRepository(prisma),
  ),
  getPortfolioPositions: new GetPortfolioPositions(
    portfolioRepository,
    portfolioAccountAccess,
  ),
  getOwnedPortfolioOverview,
  getOwnedPortfolioPositions,
  setPortfolioReportingCurrency: new SetPortfolioReportingCurrency(
    portfolioValuationPreference,
  ),
  getPortfolioAllocation,
  setPortfolioAllocationPlan: new SetPortfolioAllocationPlan(
    portfolioAllocationPlans,
    getOwnedPortfolioPositions,
  ),
  recommendPortfolioContribution: new RecommendPortfolioContribution(
    getPortfolioAllocation,
  ),
  getPortfolioRebalancingGuidance: new GetPortfolioRebalancingGuidance(
    getPortfolioAllocation,
  ),
  capturePortfolioSnapshot: new CapturePortfolioSnapshot(
    getOwnedPortfolioOverview,
    portfolioHistory,
  ),
  getPortfolioPerformance: new GetPortfolioPerformance(portfolioHistory),
  getPortfolioInsights: new GetPortfolioInsights(
    getPortfolioAllocation,
    getOwnedPortfolioPositions,
  ),
  getBrokerConnectionStatus: new GetBrokerConnectionStatus(
    ibkrCpgwConnectionProbe,
  ),
  portfolioSynchronization,
  ibkrPortfolioProviders: new Set(['ibkr-cpgw', 'ibkr-flex']),
  portfolioAccountAccess,
  ...(configuredCredentialVaults === undefined
    ? {}
    : {
        registerIbkrFlexCredentials: new RegisterIbkrFlexCredentials(
          configuredCredentialVaults.ibkrFlex,
        ),
        disconnectIbkrFlexCredential: new DisconnectIbkrFlexCredential(
          configuredCredentialVaults.ibkrFlex,
        ),
        getIbkrFlexCredentialStatus: new GetIbkrFlexCredentialStatus(
          configuredCredentialVaults.ibkrFlex,
        ),
      }),
});

app.addHook('onClose', async () => {
  await flexScheduler?.stop();
  await portfolioSyncScheduler?.stop();
  await portfolioSynchronization.stop();
  await prisma.$disconnect();
});

try {
  await app.listen({
    host: resolveLocalOnlyHost(process.env.HOST),
    port: Number(process.env.PORT ?? 3000),
  });
  flexScheduler?.start();
  portfolioSyncScheduler?.start();
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exitCode = 1;
}

function createFlexScheduler(intervalMs: number): IbkrFlexScheduler {
  const credentialVault = configuredCredentialVaults?.ibkrFlex;
  if (credentialVault === undefined) {
    throw new Error(
      'Broker credential encryption must be configured when Flex scheduling is enabled.',
    );
  }
  const workflow = new SynchronizeOwnedIbkrFlexPortfolios({
    credentialVault,
    brokerFactory: new IbkrFlexBrokerFactory(credentialVault),
    portfolioRepository,
    portfolioHistory,
    portfolioAccountOwnership,
  });
  return new IbkrFlexScheduler(() => workflow.execute(), intervalMs, {
    info: (summary) => {
      console.info(
        'IBKR Flex scheduled synchronization completed',
        JSON.stringify({
          ownerCount: summary.ownerCount,
          synchronizedAccountCount: summary.synchronizedAccountCount,
          failedOwnerCount: summary.failedOwnerCount,
        }),
      );
    },
    error: () => {
      console.error('IBKR Flex scheduled synchronization failed');
    },
  });
}

function createConfiguredCredentialVaults():
  | {
      readonly ibkrFlex: PrismaIbkrFlexCredentialVault;
      readonly alpaca: PrismaAlpacaPaperCredentialVault;
    }
  | undefined {
  const keyBase64 = process.env.BROKER_CREDENTIAL_KEY_BASE64;
  const keyVersion = process.env.BROKER_CREDENTIAL_KEY_VERSION;
  if (
    keyBase64 === undefined ||
    keyVersion === undefined ||
    keyBase64.startsWith('replace-with-')
  ) {
    return undefined;
  }
  return {
    ibkrFlex: new PrismaIbkrFlexCredentialVault(
      prisma,
      new IbkrFlexCredentialCipher({ keyBase64, keyVersion }),
    ),
    alpaca: new PrismaAlpacaPaperCredentialVault(
      prisma,
      new AlpacaPaperCredentialCipher({ keyBase64, keyVersion }),
    ),
  };
}

function parseMinimumSyncInterval(value: string | undefined): number {
  if (value === undefined || value.length === 0) return 60_000;
  if (!/^\d+$/u.test(value)) {
    throw new TypeError(
      'PORTFOLIO_SYNC_MIN_INTERVAL_SECONDS must be an integer.',
    );
  }
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds < 30) {
    throw new TypeError(
      'PORTFOLIO_SYNC_MIN_INTERVAL_SECONDS must be at least 30.',
    );
  }
  return seconds * 1_000;
}
