import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

loadEnvironment({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

const providerSubject = process.argv[2];
const provider = 'mock';
const providerAccountId = 'MOCK-ACCOUNT-001';
const databaseUrl = process.env.DATABASE_URL;

if (!providerSubject) {
  throw new Error(
    'Auth0 subject is required: npm run auth:grant-mock --workspace @portfolio-decision-assistant/api -- <auth0-subject>',
  );
}
if (!databaseUrl) throw new Error('DATABASE_URL is required');
assertLocalDatabase(databaseUrl);

const prisma = createPrismaClient(databaseUrl);
try {
  const user = await new PrismaUserIdentityRepository(prisma).resolve({
    provider: 'auth0',
    providerSubject,
  });
  await prisma.portfolioAccountOwnership.upsert({
    where: {
      provider_providerAccountId: { provider, providerAccountId },
    },
    create: { userId: user.id, provider, providerAccountId },
    update: { userId: user.id },
  });
  console.log(`Granted access to ${providerAccountId}.`);
} finally {
  await prisma.$disconnect();
}

function assertLocalDatabase(databaseUrl: string): void {
  const { hostname } = new URL(databaseUrl);
  if (!loopbackHostnames.includes(hostname)) {
    throw new Error(
      'Mock account access can only be granted in a local database',
    );
  }
}
