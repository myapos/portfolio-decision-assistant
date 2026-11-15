import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';
import { PrismaAlpacaPaperCredentialVault } from '#modules/brokers/infrastructure/alpaca-paper/prisma-alpaca-paper-credential-vault';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';

const root = new URL('../../../', import.meta.url);
const reportPath = fileURLToPath(
  new URL('.local/alpaca/paper-activities-contract.json', root),
);
loadEnvironment({ path: fileURLToPath(new URL('.env', root)), quiet: true });

const prisma = createPrismaClient(requireEnvironment('DATABASE_URL'));
try {
  const vault = new PrismaAlpacaPaperCredentialVault(
    prisma,
    new AlpacaPaperCredentialCipher({
      keyBase64: requireEnvironment('BROKER_CREDENTIAL_KEY_BASE64'),
      keyVersion: requireEnvironment('BROKER_CREDENTIAL_KEY_VERSION'),
    }),
  );
  const owners = await vault.listOwnerUserIds();
  if (owners.length !== 1) {
    throw new Error(
      'Alpaca inspection requires exactly one locally registered credential owner.',
    );
  }
  const credentials = await vault.load(owners[0]!);
  if (credentials === null)
    throw new Error('No Alpaca paper credential found.');

  const response = await fetch(
    'https://paper-api.alpaca.markets/v2/account/activities?direction=asc&page_size=100',
    {
      headers: {
        Accept: 'application/json',
        'APCA-API-KEY-ID': credentials.keyId,
        'APCA-API-SECRET-KEY': credentials.secretKey,
      },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Alpaca activities inspection failed with HTTP ${response.status}.`,
    );
  }
  const body = (await response.json()) as unknown;
  if (!Array.isArray(body))
    throw new Error('Alpaca returned a non-array response.');
  const records = body.filter(
    (item): item is Record<string, unknown> =>
      typeof item === 'object' && item !== null && !Array.isArray(item),
  );
  if (records.length !== body.length) {
    throw new Error('Alpaca returned an invalid activity record.');
  }
  const report = {
    generatedAt: new Date().toISOString(),
    provider: 'Alpaca Paper Trading API',
    endpoint: '/v2/account/activities',
    recordCount: records.length,
    activityTypes: [
      ...new Set(
        records.flatMap((record) =>
          typeof record.activity_type === 'string'
            ? [record.activity_type]
            : [],
        ),
      ),
    ].sort(),
    fieldsByActivityType: Object.fromEntries(
      [
        ...new Set(
          records.flatMap((record) =>
            typeof record.activity_type === 'string'
              ? [record.activity_type]
              : [],
          ),
        ),
      ]
        .sort()
        .map((type) => [
          type,
          [
            ...new Set(
              records
                .filter((record) => record.activity_type === type)
                .flatMap((record) => Object.keys(record)),
            ),
          ].sort(),
        ]),
    ),
    jnlcDescriptionEvidence: describeJnlcDescriptions(records),
  };
  await mkdir(new URL('.local/alpaca/', root), { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
    mode: 0o600,
  });
  console.log('Alpaca paper activities inspection succeeded.');
  console.log(`Sanitized structural report: ${reportPath}`);
  console.log(
    'No credential, account ID, symbol, amount, or activity ID was recorded.',
  );
} finally {
  await prisma.$disconnect();
}

function describeJnlcDescriptions(
  records: readonly Record<string, unknown>[],
): {
  readonly recordCount: number;
  readonly withDescriptionCount: number;
  readonly containingJournalWordCount: number;
  readonly containingCashWordCount: number;
  readonly containingBetweenWordCount: number;
  readonly containingAccountsWordCount: number;
} {
  const descriptions: string[][] = records
    .filter(({ activity_type }) => activity_type === 'JNLC')
    .flatMap(({ description }) =>
      typeof description === 'string'
        ? [description.toLowerCase().match(/[a-z]+/gu) ?? []]
        : [],
    );
  const containing = (word: string) =>
    descriptions.filter((words) => words.includes(word)).length;
  return {
    recordCount: records.filter(({ activity_type }) => activity_type === 'JNLC')
      .length,
    withDescriptionCount: descriptions.length,
    containingJournalWordCount: containing('journal'),
    containingCashWordCount: containing('cash'),
    containingBetweenWordCount: containing('between'),
    containingAccountsWordCount: containing('accounts'),
  };
}

function requireEnvironment(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`${name} is required.`);
  }
  return value;
}
