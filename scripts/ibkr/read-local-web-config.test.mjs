import assert from 'node:assert/strict';
import test from 'node:test';

import { validateLocalWebConfig } from './read-local-web-config.mjs';

test('should accept an explicit IBKR connection capability', () => {
  assert.deepEqual(
    validateLocalWebConfig({
      connectionProvider: 'ibkr',
      provider: 'ibkr-flex',
      providerAccountId: 'DU12345',
    }),
    {
      connectionProvider: 'ibkr',
      provider: 'ibkr-flex',
      providerAccountId: 'DU12345',
    },
  );
});

test('should preserve existing ignored IBKR configuration files', () => {
  assert.deepEqual(
    validateLocalWebConfig({
      provider: 'ibkr-flex',
      providerAccountId: 'DU12345',
    }),
    {
      connectionProvider: 'ibkr',
      provider: 'ibkr-flex',
      providerAccountId: 'DU12345',
    },
  );
});

test('should reject unsupported connection capabilities', () => {
  assert.throws(() =>
    validateLocalWebConfig({
      connectionProvider: 'mock',
      provider: 'ibkr-flex',
      providerAccountId: 'DU12345',
    }),
  );
});

test('should reject values containing shell syntax', () => {
  assert.throws(() =>
    validateLocalWebConfig({
      connectionProvider: 'ibkr',
      provider: 'ibkr-flex',
      providerAccountId: 'DU123; touch /tmp/unsafe',
    }),
  );
});
