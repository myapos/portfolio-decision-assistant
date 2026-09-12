import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { parse } from 'dotenv';

import { IbkrFlexClient } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';

const configPath = fileURLToPath(
  new URL('../../../.local/ibkr/flex.env', import.meta.url),
);
const reportPath = fileURLToPath(
  new URL('../../../.local/ibkr/flex-contract-report.json', import.meta.url),
);

async function main(): Promise<void> {
  const config = parse(await readFile(configPath));
  const token = config.IBKR_FLEX_TOKEN;
  const queryId = config.IBKR_FLEX_QUERY_ID;

  if (token === undefined || queryId === undefined) {
    throw new Error(
      'Run npm run ibkr:flex:setup before inspecting the Flex report.',
    );
  }

  const client = new IbkrFlexClient({ token, queryId });
  const shape = await client.inspectReport();
  const report = {
    generatedAt: new Date().toISOString(),
    provider: 'IBKR Flex Web Service',
    query: 'configured-open-positions-query',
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

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'IBKR Flex inspection failed.',
  );
  process.exitCode = 1;
});
