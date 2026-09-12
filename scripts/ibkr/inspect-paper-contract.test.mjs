import assert from 'node:assert/strict';
import test from 'node:test';

import {
  describeObjects,
  resolveGatewayUrl,
} from './inspect-paper-contract.mjs';

test('should allow only a local HTTPS Client Portal Gateway URL', () => {
  assert.equal(
    resolveGatewayUrl('https://127.0.0.1:5000/v1/api').href,
    'https://127.0.0.1:5000/v1/api/',
  );
  assert.throws(() => resolveGatewayUrl('http://localhost:5000/v1/api'));
  assert.throws(() => resolveGatewayUrl('https://example.com/v1/api'));
});

test('should describe provider fields without retaining their values', () => {
  assert.deepEqual(
    describeObjects([
      { accountId: 'sensitive', avgCost: null, position: 1.25 },
      { accountId: 'also-sensitive', position: 0 },
    ]),
    {
      accountId: {
        absent: 0,
        present: 2,
        types: { string: 2 },
      },
      avgCost: {
        absent: 1,
        present: 1,
        types: { null: 1 },
      },
      position: {
        absent: 0,
        present: 2,
        types: { number: 2 },
      },
    },
  );
});
