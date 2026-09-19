import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CpgwHttpError,
  comparePositionSamples,
  describeObjects,
  requirePositionSamples,
  requestPositions,
  resolveGatewayUrl,
  selectAccount,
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

test('should accept matching account identifiers and reject ambiguous ones', () => {
  const previousIndex = process.env.IBKR_CPGW_ACCOUNT_INDEX;
  process.env.IBKR_CPGW_ACCOUNT_INDEX = '0';

  try {
    assert.equal(
      selectAccount([{ id: 'PAPER', accountId: 'PAPER' }]).accountId,
      'PAPER',
    );
    assert.throws(() => selectAccount([{ id: 'FIRST', accountId: 'SECOND' }]));
    assert.throws(() => selectAccount([{ accountAlias: 'display-only' }]));
  } finally {
    if (previousIndex === undefined) {
      delete process.env.IBKR_CPGW_ACCOUNT_INDEX;
    } else {
      process.env.IBKR_CPGW_ACCOUNT_INDEX = previousIndex;
    }
  }
});

test('should fail closed for missing or malformed comparable position fields', () => {
  const sample = {
    conid: '123456789',
    timestamp: 1_717_444_668,
    marketPrice: 0,
    marketValue: 0,
    position: 0,
  };

  assert.deepEqual(requirePositionSamples([sample]), [sample]);
  assert.throws(() =>
    requirePositionSamples([{ ...sample, marketPrice: null }]),
  );
  assert.throws(() =>
    requirePositionSamples([{ ...sample, marketValue: Infinity }]),
  );
  assert.throws(() =>
    requirePositionSamples([{ ...sample, conid: 123456789 }]),
  );
  assert.throws(() => requirePositionSamples([{ ...sample, timestamp: null }]));
  assert.throws(() => requirePositionSamples([null]));
});

test('should use an uncached complete response without calling the legacy endpoint', async () => {
  /** @type {string[]} */
  const endpoints = [];
  const result = await requestPositions(
    new URL('https://localhost:5000/v1/api/'),
    'PAPER',
    new Map(),
    async (_baseUrl, endpoint) => {
      endpoints.push(endpoint);
      return { body: [{ conid: '123' }], durationMs: 7 };
    },
  );

  assert.deepEqual(endpoints, ['portfolio2/PAPER/positions']);
  assert.equal(result.source, 'uncached');
  assert.equal(result.body.length, 1);
});

test('should fall back only for documented uncached endpoint rejection', async () => {
  /** @type {string[]} */
  const endpoints = [];
  const result = await requestPositions(
    new URL('https://localhost:5000/v1/api/'),
    'PAPER',
    new Map(),
    async (_baseUrl, endpoint) => {
      endpoints.push(endpoint);
      if (endpoint.startsWith('portfolio2/')) throw new CpgwHttpError(404);
      return { body: [{ conid: '123' }], durationMs: 7 };
    },
  );

  assert.deepEqual(endpoints, [
    'portfolio2/PAPER/positions',
    'portfolio/PAPER/positions/0',
  ]);
  assert.equal(result.source, 'legacy-paginated');
  assert.equal(result.uncachedEndpointStatus, 404);
});

test('should continue legacy pagination after a full page', async () => {
  /** @type {string[]} */
  const endpoints = [];
  const result = await requestPositions(
    new URL('https://localhost:5000/v1/api/'),
    'PAPER',
    new Map(),
    async (_baseUrl, endpoint) => {
      endpoints.push(endpoint);
      if (endpoint.startsWith('portfolio2/')) throw new CpgwHttpError(404);
      return {
        body: endpoint.endsWith('/0')
          ? Array.from({ length: 100 }, (_, index) => ({ conid: index }))
          : [],
        durationMs: 7,
      };
    },
  );

  assert.deepEqual(endpoints, [
    'portfolio2/PAPER/positions',
    'portfolio/PAPER/positions/0',
    'portfolio/PAPER/positions/1',
  ]);
  assert.equal(result.body.length, 100);
  assert.equal(result.pageCount, 2);
});

test('should never convert an authorization or resource failure into empty positions', async () => {
  await assert.rejects(
    requestPositions(
      new URL('https://localhost:5000/v1/api/'),
      'PAPER',
      new Map(),
      async () => {
        throw new CpgwHttpError(403);
      },
    ),
    { name: 'CpgwPositionsAccessError' },
  );
  await assert.rejects(
    requestPositions(
      new URL('https://localhost:5000/v1/api/'),
      'PAPER',
      new Map(),
      async () => {
        throw new CpgwHttpError(503);
      },
    ),
    { statusCode: 503 },
  );
});

test('should compare freshness without returning financial values or identifiers', () => {
  assert.deepEqual(
    comparePositionSamples(
      [
        {
          conid: 'sensitive',
          timestamp: 100,
          marketPrice: 12,
          marketValue: 12,
          position: 1,
        },
      ],
      [
        {
          conid: 'sensitive',
          timestamp: 120,
          marketPrice: 13,
          marketValue: 13,
          position: 1,
        },
      ],
    ),
    {
      comparable: true,
      timestampAdvanced: 1,
      priceChanged: 1,
      valueChanged: 1,
      quantityChanged: 0,
    },
  );
  assert.deepEqual(
    comparePositionSamples(
      [
        {
          conid: 'first',
          timestamp: 100,
          marketPrice: 12,
          marketValue: 12,
          position: 1,
        },
      ],
      [
        {
          conid: 'second',
          timestamp: 120,
          marketPrice: 13,
          marketValue: 13,
          position: 1,
        },
      ],
    ),
    { comparable: false },
  );
});
