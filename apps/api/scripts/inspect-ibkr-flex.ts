import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment, parse } from 'dotenv';

import { IbkrFlexClient } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';
import type { IbkrFlexCredentials } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';

const configPath = fileURLToPath(
  new URL('../../../.local/ibkr/flex.env', import.meta.url),
);
const reportPath = fileURLToPath(
  new URL('../../../.local/ibkr/flex-contract-report.json', import.meta.url),
);

async function main(): Promise<void> {
  const { token, queryId } = await loadCredentials();

  const client = new IbkrFlexClient({ token, queryId });
  const shape = await client.inspectReport();
  const report = {
    generatedAt: new Date().toISOString(),
    provider: 'IBKR Flex Web Service',
    query: 'configured-portfolio-history-query',
    shape,
  };

  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
    mode: 0o600,
  });

  console.log('IBKR Flex authentication and report retrieval succeeded.');
  console.log(`Sanitized structural report: ${reportPath}`);
  console.log(
    'No token, query ID, account identifier, or financial value was recorded.',
  );
}

async function loadCredentials(): Promise<IbkrFlexCredentials> {
  try {
    const config = parse(await readFile(configPath));
    const token = config.IBKR_FLEX_TOKEN;
    const queryId = config.IBKR_FLEX_QUERY_ID;
    if (token !== undefined && queryId !== undefined) return { token, queryId };
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !('code' in error) ||
      error.code !== 'ENOENT'
    ) {
      throw error;
    }
  }

  const root = new URL('../../../', import.meta.url);
  loadEnvironment({
    path: fileURLToPath(new URL('.env', root)),
    quiet: true,
  });
  const databaseUrl = requireEnvironment('DATABASE_URL');
  const prisma = createPrismaClient(databaseUrl);
  try {
    const cipher = new IbkrFlexCredentialCipher({
      keyBase64: requireEnvironment('BROKER_CREDENTIAL_KEY_BASE64'),
      keyVersion: requireEnvironment('BROKER_CREDENTIAL_KEY_VERSION'),
    });
    const vault = new PrismaIbkrFlexCredentialVault(prisma, cipher);
    const ownerUserIds = await vault.listOwnerUserIds();
    if (ownerUserIds.length !== 1) {
      throw new Error(
        'Flex inspection requires exactly one locally registered credential owner.',
      );
    }
    const credentials = await vault.load(ownerUserIds[0]!);
    if (credentials === null) {
      throw new Error('No registered IBKR Flex credential was found.');
    }
    return credentials;
  } finally {
    await prisma.$disconnect();
  }
}

function requireEnvironment(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'IBKR Flex inspection failed.',
  );
  process.exitCode = 1;
});
