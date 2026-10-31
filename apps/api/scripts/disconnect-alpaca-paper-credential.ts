import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { DisconnectAlpacaPaperCredential } from '#modules/brokers/application/disconnect-alpaca-paper-credential';
import { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';
import { PrismaAlpacaPaperCredentialVault } from '#modules/brokers/infrastructure/alpaca-paper/prisma-alpaca-paper-credential-vault';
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
    'Auth0 subject is required: npm run alpaca:paper:disconnect -- <auth0-subject>',
  );
}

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
  const result = await new DisconnectAlpacaPaperCredential(
    new PrismaAlpacaPaperCredentialVault(prisma, cipher),
  ).execute(user.id);

  console.log(
    result.disconnected
      ? 'Disconnected the selected user from Alpaca paper trading.'
      : 'The selected user had no registered Alpaca paper credential.',
  );
  console.log(
    'Delete the API key in the Alpaca paper dashboard to revoke it at the provider.',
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
