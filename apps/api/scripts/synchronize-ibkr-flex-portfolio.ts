import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { IbkrFlexBrokerFactory } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-broker-factory';
import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import { SynchronizePortfolioPositions } from '#modules/portfolio/public';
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

const databaseUrl = requireEnvironment('DATABASE_URL');
assertLocalDatabase(databaseUrl);

const providerSubject = process.argv[2];
if (providerSubject === undefined || providerSubject.length === 0) {
  throw new Error(
    'Auth0 subject is required: npm run portfolio:sync-ibkr-flex -- <auth0-subject>',
  );
}

const provider = 'ibkr-flex';
const prisma = createPrismaClient(databaseUrl);

try {
  const user = await new PrismaUserIdentityRepository(prisma).resolve({
    provider: 'auth0',
    providerSubject,
  });

  const cipher = new IbkrFlexCredentialCipher({
    keyBase64: requireEnvironment('BROKER_CREDENTIAL_KEY_BASE64'),
    keyVersion: requireEnvironment('BROKER_CREDENTIAL_KEY_VERSION'),
  });
  const broker = await new IbkrFlexBrokerFactory(
    new PrismaIbkrFlexCredentialVault(prisma, cipher),
  ).forUser(user.id);
  const accounts = await broker.getAccounts();
  if (accounts.length !== 1 || accounts[0] === undefined) {
    throw new Error('The Flex spike requires exactly one account statement.');
  }
  const providerAccountId = requireSafeResourceId(
    accounts[0].providerAccountId,
  );

  const outcome = await new SynchronizePortfolioPositions({
    broker,
    portfolioRepository: new PrismaPortfolioRepository(prisma),
  }).execute(provider, providerAccountId);

  if (outcome.status === 'failed') {
    throw new Error(`IBKR Flex synchronization failed: ${outcome.errorCode}`);
  }

  await new PrismaPortfolioAccountOwnership(prisma).assign(
    user.id,
    provider,
    providerAccountId,
  );
  await writeFile(
    webConfigPath,
    `${JSON.stringify(
      { connectionProvider: 'ibkr', provider, providerAccountId },
      null,
      2,
    )}\n`,
    { mode: 0o600 },
  );

  console.log(`Synchronized ${outcome.positionCount} IBKR Flex positions.`);
  console.log('Prepared the ignored local UI account configuration.');
} finally {
  await prisma.$disconnect();
}

function requireSafeResourceId(value: string): string {
  if (!/^[A-Za-z0-9._:-]+$/.test(value)) {
    throw new Error('IBKR Flex returned an unsafe account identifier.');
  }
  return value;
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
    throw new Error(
      'The IBKR Flex spike can synchronize only to a local database.',
    );
  }
}
