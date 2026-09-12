import assert from 'node:assert/strict';
import test from 'node:test';

import { validateLocalWebConfig } from './read-local-web-config.mjs';

test('should accept inert local portfolio resource values', () => {
  assert.deepEqual(
    validateLocalWebConfig({
      provider: 'ibkr-flex',
      providerAccountId: 'DU12345',
    }),
    { provider: 'ibkr-flex', providerAccountId: 'DU12345' },
  );
});

test('should reject values containing shell syntax', () => {
  assert.throws(() =>
    validateLocalWebConfig({
      provider: 'ibkr-flex',
      providerAccountId: 'DU123; touch /tmp/unsafe',
    }),
  );
});
