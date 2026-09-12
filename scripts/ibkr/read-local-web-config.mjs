import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const configPath = '.local/ibkr/web.json';
const safeValue = /^[A-Za-z0-9._:-]+$/;

export function validateLocalWebConfig(value) {
  if (value === null || Array.isArray(value) || typeof value !== 'object') {
    throw new Error('The local IBKR web configuration must be an object.');
  }
  const { provider, providerAccountId } = value;
  if (
    typeof provider !== 'string' ||
    typeof providerAccountId !== 'string' ||
    !safeValue.test(provider) ||
    !safeValue.test(providerAccountId)
  ) {
    throw new Error('The local IBKR web configuration contains unsafe values.');
  }
  return { provider, providerAccountId };
}

async function main() {
  const config = validateLocalWebConfig(
    JSON.parse(await readFile(configPath, 'utf8')),
  );
  process.stdout.write(`${config.provider}\n${config.providerAccountId}\n`);
}

const isEntryPoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntryPoint) {
  main().catch((error) => {
    console.error(
      error instanceof Error
        ? error.message
        : 'Could not read the local IBKR web configuration.',
    );
    process.exitCode = 1;
  });
}
