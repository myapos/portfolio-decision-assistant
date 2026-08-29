import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { format } from 'prettier';

import { buildApp } from '#app';
import { GetPortfolioPositions } from '#modules/portfolio/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';

const outputPath = fileURLToPath(
  new URL('../openapi/openapi.json', import.meta.url),
);
const app = buildApp({
  getPortfolioPositions: new GetPortfolioPositions(
    new InMemoryPortfolioRepository(),
  ),
});

await app.ready();
const generated = await format(JSON.stringify(app.swagger()), {
  parser: 'json',
});
await app.close();

if (process.argv.includes('--check')) {
  const checked = await readFile(outputPath, 'utf8').catch(() => '');
  if (checked !== generated) {
    throw new Error(
      'OpenAPI artifact is stale; run npm run openapi:generate --workspace @portfolio-decision-assistant/api',
    );
  }
} else {
  await mkdir(fileURLToPath(new URL('../openapi', import.meta.url)), {
    recursive: true,
  });
  await writeFile(outputPath, generated);
}
