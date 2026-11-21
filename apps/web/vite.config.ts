import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

import { getMockApiResponse } from '../../e2e/support/mock-api.ts';

const localHostname = 'portfolio-assistant.test';
const certificateDirectory = new URL('../../.local-certs/', import.meta.url);

export default defineConfig(({ command }) => {
  const useLocalHttps = process.env.PDA_DEV_HTTPS === 'true';
  const useE2eMocks =
    command === 'serve' && process.env.PDA_E2E_MOCKS === 'true';

  return {
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'auth-vendor',
                test: /node_modules\/@auth0\//,
              },
              {
                name: 'query-vendor',
                test: /node_modules\/@tanstack\//,
              },
              {
                name: 'react-vendor',
                test: /node_modules\/(?:react|react-dom|react-router|react-router-dom)\//,
              },
              {
                name: 'validation-vendor',
                test: /node_modules\/zod\//,
              },
            ],
          },
        },
      },
    },
    envDir: '../..',
    plugins: [
      react(),
      tailwindcss(),
      ...(useE2eMocks ? [e2eMockApiPlugin()] : []),
    ],
    server: {
      ...(useLocalHttps
        ? {
            host: localHostname,
            https: {
              cert: readFileSync(
                new URL('portfolio-assistant.test.pem', certificateDirectory),
              ),
              key: readFileSync(
                new URL(
                  'portfolio-assistant.test-key.pem',
                  certificateDirectory,
                ),
              ),
            },
          }
        : {}),
      proxy: {
        '/api': 'http://127.0.0.1:3000',
      },
    },
    resolve: {
      alias: {
        ...(useE2eMocks
          ? {
              '@auth0/auth0-react': fileURLToPath(
                new URL(
                  '../../e2e/support/mock-auth0-react.tsx',
                  import.meta.url,
                ),
              ),
            }
          : {}),
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  };
});

function e2eMockApiPlugin(): Plugin {
  return {
    name: 'pda-e2e-mock-api',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(
          request.url ?? '/',
          'https://portfolio-assistant.test',
        ).pathname;
        const mocked = getMockApiResponse(request.method ?? 'GET', pathname);
        if (mocked === undefined) return next();
        response.statusCode = mocked.status;
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(mocked.json));
      });
    },
  };
}
