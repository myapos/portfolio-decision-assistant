import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { IbkrCpgwAdapter } from '#modules/brokers/infrastructure/ibkr-cpgw/ibkr-cpgw-adapter';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import {
  SynchronizePortfolioCashBalances,
  SynchronizePortfolioPositions,
} from '#modules/portfolio/public';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { PrismaPortfolioAccountOwnership } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-ownership';

const root = new URL('../../../', import.meta.url);
const webConfigPath = fileURLToPath(new URL('.local/ibkr/web.json', root));

loadEnvironment({
  path: fileURLToPath(new URL('.env', root)),
  quiet: true,
});

const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl === undefined) throw new Error('DATABASE_URL is required.');
assertLocalDatabase(databaseUrl);

const providerSubject = process.argv[2];
if (providerSubject === undefined || providerSubject.length === 0) {
  throw new Error(
    'Auth0 subject is required: npm run portfolio:sync-ibkr-cpgw -- <auth0-subject>',
  );
}

const provider = 'ibkr-cpgw';
const prisma = createPrismaClient(databaseUrl);

try {
  const user = await new PrismaUserIdentityRepository(prisma).resolve({
    provider: 'auth0',
    providerSubject,
  });
  const broker = new IbkrCpgwAdapter({
    ...(process.env.IBKR_CPGW_BASE_URL === undefined
      ? {}
      : { baseUrl: process.env.IBKR_CPGW_BASE_URL }),
  });
  const accounts = await broker.getAccounts();
  const requestedAccountId = process.env.IBKR_CPGW_ACCOUNT_ID;
  const account =
    requestedAccountId === undefined
      ? accounts.length === 1
        ? accounts[0]
        : undefined
      : accounts.find(
          ({ providerAccountId }) => providerAccountId === requestedAccountId,
        );
  if (account === undefined) {
    throw new Error(
      requestedAccountId === undefined
        ? 'Set IBKR_CPGW_ACCOUNT_ID when the Gateway exposes more than one account.'
        : 'IBKR_CPGW_ACCOUNT_ID is not available to the current Gateway session.',
    );
  }
  const providerAccountId = requireSafeResourceId(account.providerAccountId);
  const repository = new PrismaPortfolioRepository(prisma);
  const outcome = await new SynchronizePortfolioPositions({
    broker,
    portfolioRepository: repository,
  }).execute(provider, providerAccountId);
  if (outcome.status === 'failed') {
    throw new Error(`IBKR CPGW synchronization failed: ${outcome.errorCode}`);
  }
  const cashOutcome = await new SynchronizePortfolioCashBalances(
    broker,
    repository,
  ).execute(provider, providerAccountId);
  if (cashOutcome.status === 'failed') {
    throw new Error(
      `IBKR CPGW cash synchronization failed: ${cashOutcome.errorCode}`,
    );
  }

  await new PrismaPortfolioAccountOwnership(prisma).assign(
    user.id,
    provider,
    providerAccountId,
  );
  // Preserve the previous config until broker synchronization has succeeded.
  await mkdir(new URL('.local/ibkr/', root), { recursive: true });
  await writeFile(
    webConfigPath,
    `${JSON.stringify(
      { connectionProvider: 'ibkr', provider, providerAccountId },
      null,
      2,
    )}\n`,
    { mode: 0o600 },
  );

  console.log(
    `Synchronized ${outcome.positionCount} IBKR CPGW positions and ${cashOutcome.cashBalanceCount} cash balances.`,
  );
  console.log('Prepared the ignored local UI account configuration.');
} finally {
  await prisma.$disconnect();
}

function requireSafeResourceId(value: string): string {
  if (!/^[A-Za-z0-9._:-]+$/u.test(value)) {
    throw new Error('IBKR CPGW returned an unsafe account identifier.');
  }
  return value;
}

function assertLocalDatabase(value: string): void {
  const { hostname } = new URL(value);
  if (!loopbackHostnames.includes(hostname)) {
    throw new Error(
      'The IBKR CPGW command can synchronize only to a local database.',
    );
  }
}
