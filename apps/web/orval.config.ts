import { defineConfig } from 'orval';

const outputRoot = process.env.ORVAL_OUTPUT_ROOT ?? './src/generated/api';

export default defineConfig({
  portfolioApi: {
    input: {
      target: '../api/openapi/openapi.json',
    },
    output: {
      mode: 'single',
      target: `${outputRoot}/portfolio-api.ts`,
      schemas: `${outputRoot}/models`,
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      formatter: 'prettier',
      urlEncodeParameters: true,
      override: {},
    },
  },
  portfolioSchemas: {
    input: {
      target: '../api/openapi/openapi.json',
    },
    output: {
      mode: 'single',
      target: `${outputRoot}/portfolio-schemas.zod.ts`,
      client: 'zod',
      formatter: 'prettier',
      override: {
        zod: {
          generateReusableSchemas: true,
          version: 4,
          strict: {
            response: true,
          },
        },
      },
    },
  },
});
