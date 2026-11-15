import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { AlpacaPaperAdapter } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-adapter';
import { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';
import { PrismaAlpacaPaperCredentialVault } from '#modules/brokers/infrastructure/alpaca-paper/prisma-alpaca-paper-credential-vault';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import {
  SynchronizePortfolioCashBalances,
  SynchronizePortfolioPositions,
  SynchronizePortfolioTransactions,
} from '#modules/portfolio/public';
import { PrismaPortfolioAccountOwnership } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-ownership';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { PrismaPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-history-repository';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

const root = new URL('../../../', import.meta.url);
loadEnvironment({
  path: fileURLToPath(new URL('.env', root)),
  quiet: true,
});

const databaseUrl = requireEnvironment('DATABASE_URL');
assertLocalDatabase(databaseUrl);
const provider = 'alpaca-paper';
const prisma = createPrismaClient(databaseUrl);
try {
  const cipher = new AlpacaPaperCredentialCipher({
    keyBase64: requireEnvironment('BROKER_CREDENTIAL_KEY_BASE64'),
    keyVersion: requireEnvironment('BROKER_CREDENTIAL_KEY_VERSION'),
  });
  const vault = new PrismaAlpacaPaperCredentialVault(prisma, cipher);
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
  const credentials = await vault.load(userId);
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
  const transactionOutcome = await new SynchronizePortfolioTransactions(
    broker,
    new PrismaPortfolioHistoryRepository(prisma),
  ).execute(provider, providerAccountId);
  if (transactionOutcome.status === 'failed') {
    throw new Error(
      `Alpaca paper positions and cash synchronized, but transaction history remains unavailable: ${transactionOutcome.errorCode}. Previously valid data was preserved. Run npm run alpaca:paper:inspect-activities --workspace=@portfolio-decision-assistant/api and review the sanitized activity types under .local/alpaca/.`,
    );
  }
  await new PrismaPortfolioAccountOwnership(prisma).assign(
    userId,
    provider,
    providerAccountId,
  );
  console.log(
    `Synchronized ${outcome.positionCount} Alpaca paper positions, ${cashOutcome.cashBalanceCount} cash balances, and ${transactionOutcome.transactionCount} monetary transactions.`,
  );
} finally {
  await prisma.$disconnect();
}

async function requireOnlyOwner(
  vault: PrismaAlpacaPaperCredentialVault,
): Promise<string> {
  const userIds = await vault.listOwnerUserIds();
  if (userIds.length !== 1) {
    throw new Error(
      'Pass an Auth0 subject when there is not exactly one registered Alpaca owner.',
    );
  }
  return userIds[0]!;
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
