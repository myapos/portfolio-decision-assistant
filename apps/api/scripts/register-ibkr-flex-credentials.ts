import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment, parse } from 'dotenv';

import { RegisterIbkrFlexCredentials } from '#modules/brokers/application/register-ibkr-flex-credentials';
import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

const root = new URL('../../../', import.meta.url);
const flexConfigPath = fileURLToPath(new URL('.local/ibkr/flex.env', root));

loadEnvironment({
  path: fileURLToPath(new URL('.env', root)),
  quiet: true,
});

const databaseUrl = requireEnvironment('DATABASE_URL');
assertLocalDatabase(databaseUrl);
const providerSubject = process.argv[2];
if (providerSubject === undefined || providerSubject.length === 0) {
  throw new Error(
    'Auth0 subject is required: npm run ibkr:flex:register -- <auth0-subject>',
  );
}

const localConfig = parse(await readFile(flexConfigPath));
const token = localConfig.IBKR_FLEX_TOKEN;
const queryId = localConfig.IBKR_FLEX_QUERY_ID;
if (token === undefined || queryId === undefined) {
  throw new Error('Run npm run ibkr:flex:setup first.');
}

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
  await new RegisterIbkrFlexCredentials(
    new PrismaIbkrFlexCredentialVault(prisma, cipher),
  ).execute(user.id, { token, queryId });

  console.log(
    'Registered encrypted IBKR Flex credentials for the selected user.',
  );
  console.log('No broker secret was written to command output.');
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
    throw new Error(
      'The local credential registration command requires a local database.',
    );
  }
}
