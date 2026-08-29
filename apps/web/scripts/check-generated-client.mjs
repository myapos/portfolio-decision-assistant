import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

import { generate } from 'orval';
import { format, resolveConfig } from 'prettier';

const checkedDirectory = resolve('src/generated/api');
const temporaryRoot = mkdtempSync(join(tmpdir(), 'portfolio-client-'));
const generatedDirectory = join(temporaryRoot, 'api');

try {
  process.env.ORVAL_OUTPUT_ROOT = generatedDirectory;
  await generate('orval.config.ts', process.cwd());

  const prettierConfig = (await resolveConfig(resolve('package.json'))) ?? {};
  const checkedFiles = await readDirectory(checkedDirectory, prettierConfig);
  const generatedFiles = await readDirectory(
    generatedDirectory,
    prettierConfig,
  );

  if (JSON.stringify(checkedFiles) !== JSON.stringify(generatedFiles)) {
    throw new Error(
      'Generated API client is stale. Run `npm run client:generate --workspace @portfolio-decision-assistant/web`.',
    );
  }
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}

/**
 * @param {string} directory
 * @param {import('prettier').Options} prettierConfig
 */
async function readDirectory(directory, prettierConfig) {
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();

  return Promise.all(
    files.map(async (path) => [
      relative(directory, path),
      await format(readFileSync(path, 'utf8'), {
        ...prettierConfig,
        parser: 'typescript',
      }),
    ]),
  );
}
