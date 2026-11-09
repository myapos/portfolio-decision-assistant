import { describe, expect, it, vi } from 'vitest';

import {
  IbkrCpgwAdapter,
  parseLosslessJson,
  type GatewayRequest,
} from '#modules/brokers/infrastructure/ibkr-cpgw/ibkr-cpgw-adapter';

const now = () => new Date('2026-09-22T10:00:05.000Z');
const accountBody = JSON.stringify([
  {
    id: 'PAPER',
    accountId: 'PAPER',
    accountAlias: 'Paper account',
    currency: 'USD',
  },
]);
const positionBody = `[{"acctId":"PAPER","conid":"123456789","description":"ACME","assetClass":"STK","secType":"STK","currency":"USD","position":12.625934123456789,"avgCost":null,"marketPrice":127.883741,"marketValue":1614.342333579437016949,"unrealizedPnl":0,"realizedPnl":-1.25,"timestamp":1789984800}]`;
const ledgerBody = `{"BASE":{"currency":"BASE","cashbalance":1000,"timestamp":1789984800},"USD":{"currency":"USD","cashbalance":900.123456789,"settledcash":850.5,"timestamp":1789984800},"EUR":{"currency":"EUR","cashbalance":0,"settledcash":0,"timestamp":1789984800}}`;

describe('IbkrCpgwAdapter', () => {
  it('normalizes the validated stock shape without losing numeric tokens', async () => {
    const request = responses(accountBody, positionBody);
    const adapter = new IbkrCpgwAdapter({ request, now });

    await expect(adapter.getAccounts()).resolves.toEqual([
      {
        providerAccountId: 'PAPER',
        alias: 'Paper account',
        baseCurrency: {
          status: 'available',
          provenance: 'broker-reported',
          value: expect.objectContaining({}),
        },
        providerObservedAt: null,
        retrievedAt: '2026-09-22T10:00:05.000Z',
      },
    ]);
    const positions = await adapter.getPositions('PAPER');
    expect(positions).toHaveLength(1);
    expect(positions[0]?.quantity.toString()).toBe('12.625934123456789');
    expect(positions[0]?.marketValue).toMatchObject({
      status: 'available',
      provenance: 'broker-reported',
    });
    if (positions[0]?.marketValue.status === 'available') {
      expect(positions[0].marketValue.value.toString()).toBe(
        '1614.342333579437016949',
      );
    }
    expect(positions[0]).toMatchObject({
      providerAccountId: 'PAPER',
      providerInstrumentId: '123456789',
      symbol: 'ACME',
      securityType: 'stock',
      providerObservedAt: '2026-09-21T10:00:00.000Z',
      averageCost: { status: 'unavailable', reason: 'not-reported' },
    });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('keeps known zero distinct from missing values', async () => {
    const adapter = new IbkrCpgwAdapter({
      request: responses(accountBody, positionBody),
      now,
    });
    const [position] = await adapter.getPositions('PAPER');
    expect(position?.unrealizedPnl.status).toBe('available');
    if (position?.unrealizedPnl.status === 'available') {
      expect(position.unrealizedPnl.value.isZero()).toBe(true);
    }
    expect(position?.averageCost.status).toBe('unavailable');
  });

  it('normalizes per-currency ledger cash without double-counting BASE', async () => {
    const adapter = new IbkrCpgwAdapter({
      request: responses(accountBody, positionBody, ledgerBody),
      now,
    });

    const balances = await adapter.getCashBalances('PAPER');

    expect(balances).toHaveLength(2);
    expect(balances.map(({ currency }) => currency.toString())).toEqual([
      'USD',
      'EUR',
    ]);
    expect(balances[0]?.cash.toString()).toBe('900.123456789');
    expect(balances[0]?.settledCash?.toString()).toBe('850.5');
    expect(balances[1]?.cash.isZero()).toBe(true);
  });

  it('rejects a ledger balance attributed to a different account', async () => {
    const adapter = new IbkrCpgwAdapter({
      request: responses(
        accountBody,
        positionBody,
        ledgerBody.replace(
          '"currency":"USD"',
          '"acctcode":"OTHER","currency":"USD"',
        ),
      ),
      now,
    });

    await expect(adapter.getCashBalances('PAPER')).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
    });
  });

  it.each([
    ['unsupported category', positionBody.replaceAll('STK', 'OPT')],
    ['mismatched account', positionBody.replace('PAPER', 'OTHER')],
    ['exponent decimal', positionBody.replace('127.883741', '1.27883741e2')],
    [
      'duplicate identifier',
      `[${positionBody.slice(1, -1)},${positionBody.slice(1, -1)}]`,
    ],
  ])('fails closed for %s', async (_name, body) => {
    const adapter = new IbkrCpgwAdapter({
      request: responses(accountBody, body),
      now,
    });
    await expect(adapter.getPositions('PAPER')).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
    });
  });

  it.each([
    [401, 'AUTHENTICATION', false],
    [403, 'AUTHORIZATION', false],
    [429, 'RATE_LIMIT', true],
    [503, 'BROKER_UNAVAILABLE', true],
  ])(
    'translates HTTP %i without treating it as empty positions',
    async (statusCode, code, retryable) => {
      const request = vi
        .fn<GatewayRequest>()
        .mockResolvedValueOnce({ statusCode: 200, body: accountBody })
        .mockResolvedValueOnce({ statusCode, body: '{}' });
      const adapter = new IbkrCpgwAdapter({ request, now });
      await expect(adapter.getPositions('PAPER')).rejects.toMatchObject({
        code,
        retryable,
      });
    },
  );
});

describe('parseLosslessJson', () => {
  it('preserves numeric lexemes while leaving strings and booleans unchanged', () => {
    expect(
      parseLosslessJson('{"value":9007199254740993,"text":"12.3","ok":true}'),
    ).toEqual({
      value: '9007199254740993',
      text: '12.3',
      ok: true,
    });
  });
});

function responses(accounts: string, positions: string, ledger = '{}') {
  return vi.fn<GatewayRequest>(async (url) => ({
    statusCode: 200,
    body: url.pathname.endsWith('/portfolio/accounts')
      ? accounts
      : url.pathname.endsWith('/ledger')
        ? ledger
        : positions,
  }));
}
