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
import { IbkrFlexBrokerFactory } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-broker-factory';
import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { AuthenticateUser } from '#modules/identity/public';
import { Auth0TokenVerifier } from '#modules/identity/infrastructure/auth0/auth0-token-verifier';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import {
  GetOwnedPortfolioPositions,
  GetPortfolioPositions,
} from '#modules/portfolio/public';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { PrismaPortfolioAccountAccess } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-access';
import { PrismaPortfolioAccountOwnership } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-ownership';
import { resolveLocalOnlyHost } from '#shared/infrastructure/runtime/listen-host';
import {
  IbkrFlexScheduler,
  parseIbkrFlexSyncInterval,
} from '#workflows/ibkr-flex/ibkr-flex-scheduler';
import { SynchronizeOwnedIbkrFlexPortfolios } from '#workflows/ibkr-flex/synchronize-owned-ibkr-flex-portfolios';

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
const configuredCredentialVault = createConfiguredCredentialVault();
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
  getOwnedPortfolioPositions: new GetOwnedPortfolioPositions(
    portfolioRepository,
    new PrismaPortfolioAccountOwnership(prisma),
    {
      isProviderVisible: (provider) =>
        provider !== 'mock' || process.env.PDA_ENABLE_MOCK_BROKER === 'true',
      equivalentProviderPrecedence: [['ibkr-cpgw', 'ibkr-flex']],
    },
  ),
  getBrokerConnectionStatus: new GetBrokerConnectionStatus(
    new IbkrCpgwConnectionProbe({
      ...(process.env.IBKR_CPGW_BASE_URL === undefined
        ? {}
        : { baseUrl: process.env.IBKR_CPGW_BASE_URL }),
    }),
  ),
  ibkrPortfolioProviders: new Set(['ibkr-cpgw', 'ibkr-flex']),
  portfolioAccountAccess,
  ...(configuredCredentialVault === undefined
    ? {}
    : {
        registerIbkrFlexCredentials: new RegisterIbkrFlexCredentials(
          configuredCredentialVault,
        ),
        disconnectIbkrFlexCredential: new DisconnectIbkrFlexCredential(
          configuredCredentialVault,
        ),
        getIbkrFlexCredentialStatus: new GetIbkrFlexCredentialStatus(
          configuredCredentialVault,
        ),
      }),
});

app.addHook('onClose', async () => {
  await flexScheduler?.stop();
  await prisma.$disconnect();
});

try {
  await app.listen({
    host: resolveLocalOnlyHost(process.env.HOST),
    port: Number(process.env.PORT ?? 3000),
  });
  flexScheduler?.start();
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exitCode = 1;
}

function createFlexScheduler(intervalMs: number): IbkrFlexScheduler {
  const credentialVault = configuredCredentialVault;
  if (credentialVault === undefined) {
    throw new Error(
      'Broker credential encryption must be configured when Flex scheduling is enabled.',
    );
  }
  const workflow = new SynchronizeOwnedIbkrFlexPortfolios({
    credentialVault,
    brokerFactory: new IbkrFlexBrokerFactory(credentialVault),
    portfolioRepository,
    portfolioAccountOwnership: new PrismaPortfolioAccountOwnership(prisma),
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

function createConfiguredCredentialVault():
  PrismaIbkrFlexCredentialVault | undefined {
  const keyBase64 = process.env.BROKER_CREDENTIAL_KEY_BASE64;
  const keyVersion = process.env.BROKER_CREDENTIAL_KEY_VERSION;
  if (
    keyBase64 === undefined ||
    keyVersion === undefined ||
    keyBase64.startsWith('replace-with-')
  ) {
    return undefined;
  }
  return new PrismaIbkrFlexCredentialVault(
    prisma,
    new IbkrFlexCredentialCipher({ keyBase64, keyVersion }),
  );
}
