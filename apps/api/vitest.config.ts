import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: '#app',
        replacement: fileURLToPath(new URL('./src/app.ts', import.meta.url)),
      },
      {
        find: /^#modules\/(.*)$/,
        replacement: `${fileURLToPath(new URL('./src/modules', import.meta.url))}/$1.ts`,
      },
      {
        find: /^#shared\/(.*)$/,
        replacement: `${fileURLToPath(new URL('./src/shared', import.meta.url))}/$1.ts`,
      },
      {
        find: /^#workflows\/(.*)$/,
        replacement: `${fileURLToPath(new URL('./src/workflows', import.meta.url))}/$1.ts`,
      },
    ],
    conditions: ['source'],
  },
});
