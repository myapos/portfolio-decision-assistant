import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { buildApp } from '#app';
import { GetPortfolioPositions } from '#modules/portfolio/public';
import { createPrismaClient } from '#modules/portfolio/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { resolveLocalOnlyHost } from '#shared/infrastructure/runtime/listen-host';

loadEnvironment({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to start the API');
}

const prisma = createPrismaClient(databaseUrl);
const portfolioRepository = new PrismaPortfolioRepository(prisma);
const app = buildApp({
  getPortfolioPositions: new GetPortfolioPositions(portfolioRepository),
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
