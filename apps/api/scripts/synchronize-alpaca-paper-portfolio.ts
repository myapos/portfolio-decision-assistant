import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { AlpacaPaperAdapter } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-adapter';
import { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';
import { PrismaAlpacaPaperCredentialVault } from '#modules/brokers/infrastructure/alpaca-paper/prisma-alpaca-paper-credential-vault';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import {
  SynchronizePortfolioCashBalances,
  SynchronizePortfolioPositions,
} from '#modules/portfolio/public';
import { PrismaPortfolioAccountOwnership } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-ownership';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

const root = new URL('../../../', import.meta.url);
loadEnvironment({
  path: fileURLToPath(new URL('.env', root)),
  quiet: true,
});

const databaseUrl = requireEnvironment('DATABASE_URL');
assertLocalDatabase(databaseUrl);
const providerSubject = process.argv[2];
if (providerSubject === undefined || providerSubject.length === 0) {
  throw new Error(
    'Auth0 subject is required: npm run portfolio:sync-alpaca-paper -- <auth0-subject>',
  );
}

const provider = 'alpaca-paper';
const prisma = createPrismaClient(databaseUrl);
try {
  const user = await new PrismaUserIdentityRepository(prisma).resolve({
    provider: 'auth0',
    providerSubject,
  });
  const cipher = new AlpacaPaperCredentialCipher({
    keyBase64: requireEnvironment('BROKER_CREDENTIAL_KEY_BASE64'),
    keyVersion: requireEnvironment('BROKER_CREDENTIAL_KEY_VERSION'),
  });
  const credentials = await new PrismaAlpacaPaperCredentialVault(
    prisma,
    cipher,
  ).load(user.id);
  if (credentials === null) {
    throw new Error('No Alpaca paper credential is registered for this user.');
  }
  const broker = new AlpacaPaperAdapter({ credentials });
  const accounts = await broker.getAccounts();
  if (accounts.length !== 1 || accounts[0] === undefined) {
    throw new Error('Alpaca paper returned an unexpected account set.');
  }
  const providerAccountId = accounts[0].providerAccountId;
  const repository = new PrismaPortfolioRepository(prisma);
  const outcome = await new SynchronizePortfolioPositions({
    broker,
    portfolioRepository: repository,
  }).execute(provider, providerAccountId);
  if (outcome.status === 'failed') {
    throw new Error(
      `Alpaca paper synchronization failed: ${outcome.errorCode}`,
    );
  }
  const cashOutcome = await new SynchronizePortfolioCashBalances(
    broker,
    repository,
  ).execute(provider, providerAccountId);
  if (cashOutcome.status === 'failed') {
    throw new Error(
      `Alpaca paper cash synchronization failed: ${cashOutcome.errorCode}`,
    );
  }
  await new PrismaPortfolioAccountOwnership(prisma).assign(
    user.id,
    provider,
    providerAccountId,
  );
  console.log(
    `Synchronized ${outcome.positionCount} Alpaca paper positions and ${cashOutcome.cashBalanceCount} cash balances.`,
  );
} finally {
  await prisma.$disconnect();
}

function requireEnvironment(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

function assertLocalDatabase(value: string): void {
  const { hostname } = new URL(value);
  if (!loopbackHostnames.includes(hostname)) {
    throw new Error('Alpaca paper can synchronize only to a local database.');
  }
}
