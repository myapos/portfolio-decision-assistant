import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { DisconnectIbkrFlexCredential } from '#modules/brokers/application/disconnect-ibkr-flex-credential';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

loadEnvironment({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

const databaseUrl = requireEnvironment('DATABASE_URL');
assertLocalDatabase(databaseUrl);
const providerSubject = process.argv[2];
if (providerSubject === undefined || providerSubject.length === 0) {
  throw new Error(
    'Auth0 subject is required: npm run ibkr:flex:disconnect -- <auth0-subject>',
  );
}

const prisma = createPrismaClient(databaseUrl);
try {
  const user = await new PrismaUserIdentityRepository(prisma).resolve({
    provider: 'auth0',
    providerSubject,
  });
  const result = await new DisconnectIbkrFlexCredential(
    new PrismaIbkrFlexCredentialVault(prisma),
  ).execute(user.id);

  console.log(
    result.disconnected
      ? 'Disconnected the selected user from IBKR Flex.'
      : 'The selected user had no registered IBKR Flex credential.',
  );
  console.log(
    'Delete or regenerate the token in IBKR Client Portal to revoke it at the provider.',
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
    throw new Error('The local disconnect command requires a local database.');
  }
}
