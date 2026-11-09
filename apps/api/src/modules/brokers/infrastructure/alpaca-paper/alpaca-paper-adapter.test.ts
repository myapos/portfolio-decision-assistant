import { describe, expect, it, vi } from 'vitest';

import {
  AlpacaPaperAdapter,
  type AlpacaPaperRequest,
} from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-adapter';

const credentials = { keyId: 'paper-key', secretKey: 'paper-secret' };
const now = () => new Date('2026-10-31T12:00:00.000Z');
const account = JSON.stringify({
  id: 'paper-account-id',
  status: 'ACTIVE',
  currency: 'USD',
  cash: '1234.56789',
});
const position = JSON.stringify([
  {
    asset_id: 'asset-id',
    asset_class: 'crypto',
    symbol: 'BTCUSD',
    exchange: 'CRYPTO',
    side: 'long',
    qty: '0.000123456',
    avg_entry_price: '70000.01',
    current_price: '70123.45',
    market_value: '8.6571486432',
    unrealized_pl: '0.01523950656',
  },
]);
const asset = JSON.stringify({
  id: 'different-metadata-id',
  class: 'crypto',
  symbol: 'BTC/USD',
  exchange: 'CRYPTO',
});

describe('AlpacaPaperAdapter', () => {
  it('normalizes the validated crypto position with exact decimals', async () => {
    const request = responses();
    const adapter = new AlpacaPaperAdapter({ credentials, now, request });

    await expect(adapter.getAccounts()).resolves.toMatchObject([
      {
        providerAccountId: 'paper-account-id',
        displayName: 'Alpaca account',
        baseCurrency: { status: 'available', provenance: 'broker-reported' },
        providerObservedAt: null,
      },
    ]);
    const [normalized] = await adapter.getPositions('paper-account-id');
    expect(normalized).toMatchObject({
      providerInstrumentId: 'asset-id',
      symbol: 'BTC/USD',
      localSymbol: 'BTCUSD',
      securityType: 'crypto',
      listingExchange: 'CRYPTO',
      providerObservedAt: null,
      realizedPnl: { status: 'unavailable', reason: 'not-reported' },
    });
    expect(normalized?.currency.toString()).toBe('USD');
    expect(normalized?.quantity.toString()).toBe('0.000123456');
    if (normalized?.unrealizedPnl.status === 'available') {
      expect(normalized.unrealizedPnl.value.toString()).toBe('0.01523950656');
    }
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('returns an empty positions resource without fabricating a holding', async () => {
    const request = vi
      .fn<AlpacaPaperRequest>()
      .mockResolvedValueOnce({ statusCode: 200, body: account })
      .mockResolvedValueOnce({ statusCode: 200, body: '[]' });
    const adapter = new AlpacaPaperAdapter({ credentials, now, request });

    await expect(adapter.getPositions('paper-account-id')).resolves.toEqual([]);
  });

  it('normalizes the account cash balance independently from positions', async () => {
    const adapter = new AlpacaPaperAdapter({
      credentials,
      now,
      request: responses(),
    });

    const [balance] = await adapter.getCashBalances('paper-account-id');

    expect(balance?.currency.toString()).toBe('USD');
    expect(balance?.cash.toString()).toBe('1234.56789');
    expect(balance?.settledCash).toBeNull();
    expect(balance?.providerObservedAt).toBeNull();
  });

  it.each([
    [401, 'AUTHENTICATION', false],
    [403, 'AUTHORIZATION', false],
    [429, 'RATE_LIMIT', true],
    [503, 'TRANSIENT', true],
  ])(
    'translates HTTP %i into canonical failure semantics',
    async (status, code, retryable) => {
      const request = vi
        .fn<AlpacaPaperRequest>()
        .mockResolvedValueOnce({ statusCode: 200, body: account })
        .mockResolvedValueOnce({
          statusCode: status,
          body: '{"secret":"detail"}',
        });
      const adapter = new AlpacaPaperAdapter({ credentials, now, request });

      await expect(
        adapter.getPositions('paper-account-id'),
      ).rejects.toMatchObject({
        code,
        retryable,
      });
    },
  );

  it.each([
    ['unsupported asset class', position.replaceAll('crypto', 'us_equity')],
    ['unsupported short side', position.replace('long', 'short')],
    ['mismatched symbol', position.replace('BTCUSD', 'ETHUSD')],
    ['invalid decimal', position.replace('0.000123456', '1.2e-4')],
    [
      'duplicate asset identifier',
      `[${position.slice(1, -1)},${position.slice(1, -1)}]`,
    ],
  ])('fails closed for %s', async (_name, body) => {
    const request = responses(body);
    const adapter = new AlpacaPaperAdapter({ credentials, now, request });
    await expect(
      adapter.getPositions('paper-account-id'),
    ).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
    });
  });
});

function responses(positions = position) {
  return vi.fn<AlpacaPaperRequest>(async (path) => ({
    statusCode: 200,
    body:
      path === 'account' ? account : path === 'positions' ? positions : asset,
  }));
}
