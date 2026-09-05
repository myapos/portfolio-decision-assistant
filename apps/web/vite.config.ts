import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

const localHostname = 'portfolio-assistant.test';
const certificateDirectory = new URL('../../.local-certs/', import.meta.url);

export default defineConfig(() => {
  const useLocalHttps = process.env.PDA_DEV_HTTPS === 'true';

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
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  };
});
