import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import {
  mockProviderAccountId,
  MockBrokerAdapter,
} from '#modules/brokers/public';
import {
  SynchronizePortfolioCashBalances,
  SynchronizePortfolioPositions,
} from '#modules/portfolio/public';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';

loadEnvironment({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to synchronize the mock portfolio');
}

const prisma = createPrismaClient(databaseUrl);

try {
  const broker = new MockBrokerAdapter();
  const repository = new PrismaPortfolioRepository(prisma);
  const outcome = await new SynchronizePortfolioPositions({
    broker,
    portfolioRepository: repository,
  }).execute('mock', mockProviderAccountId);

  if (outcome.status === 'failed') {
    throw new Error(`Mock synchronization failed: ${outcome.errorCode}`);
  }
  const cashOutcome = await new SynchronizePortfolioCashBalances(
    broker,
    repository,
  ).execute('mock', mockProviderAccountId);
  if (cashOutcome.status === 'failed') {
    throw new Error(
      `Mock cash synchronization failed: ${cashOutcome.errorCode}`,
    );
  }

  console.log(
    `Synchronized ${outcome.positionCount} positions and ${cashOutcome.cashBalanceCount} cash balances for ${mockProviderAccountId}.`,
  );
} finally {
  await prisma.$disconnect();
}
