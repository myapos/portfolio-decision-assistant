import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

const localHostname = 'portfolio-assistant.test';
const certificateDirectory = new URL('../../.local-certs/', import.meta.url);

export default defineConfig(({ command }) => {
  const useLocalHttps = process.env.PDA_DEV_HTTPS === 'true';
  const useE2eMocks =
    command === 'serve' && process.env.PDA_E2E_MOCKS === 'true';

  return {
    envDir: '../..',
    plugins: [react(), tailwindcss()],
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
