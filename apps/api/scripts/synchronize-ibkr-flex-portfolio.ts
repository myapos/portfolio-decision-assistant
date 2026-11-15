import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { IbkrFlexBrokerFactory } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-broker-factory';
import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import {
  SynchronizePortfolioPositions,
  SynchronizePortfolioTransactions,
} from '#modules/portfolio/public';
import type { TransactionCapability } from '#modules/brokers/public';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { PrismaPortfolioAccountOwnership } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-ownership';
import { PrismaPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-history-repository';

const root = new URL('../../../', import.meta.url);
const webConfigPath = fileURLToPath(new URL('.local/ibkr/web.json', root));

loadEnvironment({
  path: fileURLToPath(new URL('.env', root)),
  quiet: true,
});

const databaseUrl = requireEnvironment('DATABASE_URL');
assertLocalDatabase(databaseUrl);

const provider = 'ibkr-flex';
const prisma = createPrismaClient(databaseUrl);

try {
  const cipher = new IbkrFlexCredentialCipher({
    keyBase64: requireEnvironment('BROKER_CREDENTIAL_KEY_BASE64'),
    keyVersion: requireEnvironment('BROKER_CREDENTIAL_KEY_VERSION'),
  });
  const vault = new PrismaIbkrFlexCredentialVault(prisma, cipher);
  const providerSubject = process.argv[2];
  const userId =
    providerSubject === undefined || providerSubject.length === 0
      ? await requireOnlyOwner(vault)
      : (
          await new PrismaUserIdentityRepository(prisma).resolve({
            provider: 'auth0',
            providerSubject,
          })
        ).id;
  const broker = await new IbkrFlexBrokerFactory(vault).forUser(userId);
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
  if (!hasTransactionCapability(broker)) {
    throw new Error(
      'The configured IBKR Flex query has no transaction capability.',
    );
  }
  const transactionOutcome = await new SynchronizePortfolioTransactions(
    broker,
    new PrismaPortfolioHistoryRepository(prisma),
  ).execute(provider, providerAccountId);
  if (transactionOutcome.status === 'failed') {
    throw new Error(
      `IBKR Flex transaction synchronization failed: ${transactionOutcome.errorCode}`,
    );
  }

  await new PrismaPortfolioAccountOwnership(prisma).assign(
    userId,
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

  console.log(
    `Synchronized ${outcome.positionCount} IBKR Flex positions and ${transactionOutcome.transactionCount} transactions.`,
  );
  console.log('Prepared the ignored local UI account configuration.');
} finally {
  await prisma.$disconnect();
}

async function requireOnlyOwner(
  vault: PrismaIbkrFlexCredentialVault,
): Promise<string> {
  const userIds = await vault.listOwnerUserIds();
  if (userIds.length !== 1) {
    throw new Error(
      'Pass an Auth0 subject when there is not exactly one registered Flex owner.',
    );
  }
  return userIds[0]!;
}

function hasTransactionCapability(
  broker: object,
): broker is TransactionCapability {
  return (
    'getTransactions' in broker && typeof broker.getTransactions === 'function'
  );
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
