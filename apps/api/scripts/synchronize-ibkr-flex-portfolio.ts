import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment, parse } from 'dotenv';

import { IbkrFlexAdapter } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-adapter';
import { IbkrFlexClient } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import { SynchronizePortfolioPositions } from '#modules/portfolio/public';
import { createPrismaClient } from '#modules/portfolio/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';

const root = new URL('../../../', import.meta.url);
const flexConfigPath = fileURLToPath(new URL('.local/ibkr/flex.env', root));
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
    'Auth0 subject is required: npm run portfolio:sync-ibkr-flex -- <auth0-subject>',
  );
}

const config = parse(await readFile(flexConfigPath));
const token = config.IBKR_FLEX_TOKEN;
const queryId = config.IBKR_FLEX_QUERY_ID;
if (token === undefined || queryId === undefined) {
  throw new Error('Run npm run ibkr:flex:setup first.');
}

const provider = 'ibkr-flex';
const prisma = createPrismaClient(databaseUrl);

try {
  const user = await new PrismaUserIdentityRepository(prisma).resolve({
    provider: 'auth0',
    providerSubject,
  });

  const broker = new IbkrFlexAdapter(new IbkrFlexClient({ token, queryId }));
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

  await prisma.portfolioAccountOwnership.upsert({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    create: { userId: user.id, provider, providerAccountId },
    update: { userId: user.id },
  });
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

function assertLocalDatabase(value: string): void {
  const { hostname } = new URL(value);
  if (!['127.0.0.1', 'localhost', '::1'].includes(hostname)) {
    throw new Error(
      'The IBKR Flex spike can synchronize only to a local database.',
    );
  }
}
