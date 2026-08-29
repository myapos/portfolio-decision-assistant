import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import {
  mockProviderAccountId,
  MockBrokerAdapter,
} from '#modules/brokers/public';
import { SynchronizePortfolioPositions } from '#modules/portfolio/public';
import { createPrismaClient } from '#modules/portfolio/infrastructure/prisma/prisma-client';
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
  const outcome = await new SynchronizePortfolioPositions({
    broker: new MockBrokerAdapter(),
    portfolioRepository: new PrismaPortfolioRepository(prisma),
  }).execute('mock', mockProviderAccountId);

  if (outcome.status === 'failed') {
    throw new Error(`Mock synchronization failed: ${outcome.errorCode}`);
  }

  console.log(
    `Synchronized ${outcome.positionCount} positions for ${mockProviderAccountId}.`,
  );
} finally {
  await prisma.$disconnect();
}
