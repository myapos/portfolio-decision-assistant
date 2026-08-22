import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^#modules\/(.*)$/,
        replacement: `${fileURLToPath(new URL('./src/modules', import.meta.url))}/$1.ts`,
      },
      {
        find: /^#shared\/(.*)$/,
        replacement: `${fileURLToPath(new URL('./src/shared', import.meta.url))}/$1.ts`,
      },
    ],
    conditions: ['source'],
  },
});
