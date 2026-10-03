import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { buildApp } from '#app';
import { GetBrokerConnectionStatus } from '#modules/brokers/public';
import { IbkrCpgwConnectionProbe } from '#modules/brokers/infrastructure/ibkr-cpgw/ibkr-cpgw-connection-probe';
import { AuthenticateUser } from '#modules/identity/public';
import { Auth0TokenVerifier } from '#modules/identity/infrastructure/auth0/auth0-token-verifier';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import { GetPortfolioPositions } from '#modules/portfolio/public';
import { createPrismaClient } from '#modules/portfolio/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { PrismaPortfolioAccountAccess } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-access';
import { resolveLocalOnlyHost } from '#shared/infrastructure/runtime/listen-host';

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
const app = buildApp({
  authenticateUser: new AuthenticateUser(
    new Auth0TokenVerifier({ domain: auth0Domain, audience: auth0Audience }),
    new PrismaUserIdentityRepository(prisma),
  ),
  getPortfolioPositions: new GetPortfolioPositions(
    portfolioRepository,
    portfolioAccountAccess,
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
});

app.addHook('onClose', async () => {
  await prisma.$disconnect();
});

try {
  await app.listen({
    host: resolveLocalOnlyHost(process.env.HOST),
    port: Number(process.env.PORT ?? 3000),
  });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exitCode = 1;
}
