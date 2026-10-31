import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment, parse } from 'dotenv';

import { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';
import { PrismaAlpacaPaperCredentialVault } from '#modules/brokers/infrastructure/alpaca-paper/prisma-alpaca-paper-credential-vault';
import { PrismaUserIdentityRepository } from '#modules/identity/infrastructure/prisma/prisma-user-identity-repository';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

const root = new URL('../../../', import.meta.url);
const credentialsPath = fileURLToPath(new URL('.local/alpaca/paper.env', root));

loadEnvironment({
  path: fileURLToPath(new URL('.env', root)),
  quiet: true,
});

const databaseUrl = requireEnvironment('DATABASE_URL');
assertLocalDatabase(databaseUrl);
const providerSubject = process.argv[2];
if (providerSubject === undefined || providerSubject.length === 0) {
  throw new Error(
    'Auth0 subject is required: npm run alpaca:paper:register -- <auth0-subject>',
  );
}

const localConfig = parse(await readFile(credentialsPath));
const keyId = localConfig.ALPACA_PAPER_KEY_ID;
const secretKey = localConfig.ALPACA_PAPER_SECRET_KEY;
if (keyId === undefined || secretKey === undefined) {
  throw new Error('The ignored Alpaca paper credential file is incomplete.');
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
  await new PrismaAlpacaPaperCredentialVault(prisma, cipher).replace(user.id, {
    keyId,
    secretKey,
  });
  console.log(
    'Registered encrypted Alpaca paper credentials for the selected user.',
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
