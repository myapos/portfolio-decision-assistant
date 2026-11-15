import { describe, expect, it, vi } from 'vitest';

import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import { IbkrFlexClient } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';

describe('IbkrFlexClient', () => {
  it('should normalize a populated summary position with exact decimals and provenance', async () => {
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="PAPER-ACCOUNT" toDate="20260918"><OpenPositions><OpenPosition accountId="PAPER-ACCOUNT" currency="EUR" assetCategory="STK" symbol="SYNTH" conid="123456789" listingExchange="TESTEX" reportDate="20260918" position="1.000001" markPrice="127.123456" positionValue="127.123583123456" costBasisPrice="126.10" fifoPnlUnrealized="1.023583123456" side="Long" levelOfDetail="SUMMARY" /></OpenPositions></FlexStatement></FlexStatements></FlexQueryResponse>',
      ),
    ];
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () => {
        const response = responses.shift();
        if (response === undefined) throw new Error('Unexpected request');
        return response;
      }),
    });

    const report = await client.getPositionsReport();
    const position = report.positions[0];
    expect(report.providerAccountIds).toEqual(['PAPER-ACCOUNT']);
    expect(position?.providerInstrumentId).toBe('123456789');
    expect(position?.quantity.toString()).toBe('1.000001');
    expect(position?.currentPrice).toMatchObject({
      status: 'available',
      provenance: 'broker-reported',
    });
    expect(
      position?.currentPrice.status === 'available' &&
        position.currentPrice.value.toString(),
    ).toBe('127.123456');
    expect(
      position?.marketValue.status === 'available' &&
        position.marketValue.value.toString(),
    ).toBe('127.123583123456');
    expect(
      position?.unrealizedPnl.status === 'available' &&
        position.unrealizedPnl.value.toString(),
    ).toBe('1.023583123456');
    expect(position?.realizedPnl).toEqual({
      status: 'unavailable',
      reason: 'not-reported',
    });
    expect(position?.providerObservedAt).toBeNull();
    expect(position?.asOfDate).toBe('2026-09-18');
  });

  it('should accept an empty account positions section and retain only its identifier', async () => {
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="PAPER-ACCOUNT" toDate="20260918"><OpenPositions /></FlexStatement></FlexStatements></FlexQueryResponse>',
      ),
    ];
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () => {
        const response = responses.shift();
        if (response === undefined) throw new Error('Unexpected request');
        return response;
      }),
    });

    await expect(client.getPositionsReport()).resolves.toMatchObject({
      providerAccountIds: ['PAPER-ACCOUNT'],
      positions: [],
    });
  });

  it('normalizes execution trades and signed external cash flows with timezone provenance', async () => {
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="PAPER-ACCOUNT" toDate="20261115"><OpenPositions /><CashTransactions><CashTransaction accountId="PAPER-ACCOUNT" transactionID="cash-1" type="Deposits/Withdrawals" dateTime="20261110;120000 EDT" currency="USD" amount="100.25" /></CashTransactions><Trades><Trade accountId="PAPER-ACCOUNT" tradeID="trade-1" dateTime="20261111;093000 EST" currency="USD" netCash="-50.125" /></Trades></FlexStatement></FlexStatements></FlexQueryResponse>',
      ),
    ];
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () => responses.shift()!),
    });

    const report = await client.getPositionsReport();

    expect(report.transactionHistoryComplete).toBe(true);
    expect(report.transactions).toEqual([
      expect.objectContaining({
        providerTransactionId: 'cash:cash-1',
        type: 'deposit',
        effectiveAt: '2026-11-10T16:00:00.000Z',
      }),
      expect.objectContaining({
        providerTransactionId: 'trade:trade-1',
        type: 'trade',
        effectiveAt: '2026-11-11T14:30:00.000Z',
      }),
    ]);
    expect(report.transactions[0]?.amount.toString()).toBe('100.25');
    expect(report.transactions[1]?.amount.toString()).toBe('-50.125');
  });

  it('rejects a transaction timestamp whose components overflow', async () => {
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="PAPER-ACCOUNT" toDate="20261115"><OpenPositions /><CashTransactions><CashTransaction accountId="PAPER-ACCOUNT" transactionID="cash-1" type="Deposits/Withdrawals" dateTime="20261340;256199 EDT" currency="USD" amount="100.25" /></CashTransactions><Trades /></FlexStatement></FlexStatements></FlexQueryResponse>',
      ),
    ];
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () => responses.shift()!),
    });

    await expect(client.getPositionsReport()).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
    });
  });

  it('should fail closed when a position lacks the validated fields', async () => {
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="PAPER-ACCOUNT" toDate="20260918"><OpenPositions><OpenPosition symbol="SECRET" /></OpenPositions></FlexStatement></FlexStatements></FlexQueryResponse>',
      ),
    ];
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () => {
        const response = responses.shift();
        if (response === undefined) throw new Error('Unexpected request');
        return response;
      }),
    });

    await expect(client.getPositionsReport()).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
    });
  });

  it('should return only sanitized report structure', async () => {
    const requests: URL[] = [];
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="SENSITIVE"><OpenPositions><OpenPosition symbol="SECRET" position="12.5" /></OpenPositions></FlexStatement></FlexStatements></FlexQueryResponse>',
        { headers: { 'Content-Type': 'text/xml' } },
      ),
    ];
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async (input) => {
        requests.push(
          input instanceof Request ? new URL(input.url) : new URL(input),
        );
        const response = responses.shift();
        if (response === undefined) throw new Error('Unexpected request');
        return response;
      }),
    });

    const result = await client.inspectReport();

    expect(result).toEqual({
      contentType: 'text/xml',
      elementNames: [
        'FlexQueryResponse',
        'FlexStatement',
        'FlexStatements',
        'OpenPosition',
        'OpenPositions',
      ],
      hasOpenPositionsSection: true,
      openPositionCount: 1,
      sectionFields: {
        OpenPositions: ['position', 'symbol'],
        CashTransactions: [],
        Trades: [],
        TransactionTaxes: [],
      },
      cashTransactionTypes: [],
      timeZoneLabels: [],
      dateTimeShapes: [],
    });
    expect(JSON.stringify(result)).not.toContain('SENSITIVE');
    expect(JSON.stringify(result)).not.toContain('SECRET');
    expect(requests[0]?.searchParams.get('t')).toBe('123456789');
    expect(requests[1]?.searchParams.get('q')).toBe('987654');
  });

  it('should translate an invalid token without retaining the provider message', async () => {
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () =>
        Promise.resolve(
          new Response(
            '<FlexStatementResponse><Status>Fail</Status><ErrorCode>1012</ErrorCode><ErrorMessage>secret provider detail</ErrorMessage></FlexStatementResponse>',
          ),
        ),
      ),
    });

    const error = await client.inspectReport().catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(BrokerIntegrationError);
    expect(error).toMatchObject({
      code: 'AUTHENTICATION',
      retryable: false,
      message: 'IBKR Flex authentication or query authorization failed.',
    });
    expect(JSON.stringify(error)).not.toContain('secret provider detail');
  });

  it('should poll a bounded number of times while report generation is pending', async () => {
    const wait = vi.fn(async () => Promise.resolve());
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexStatementResponse><Status>Fail</Status><ErrorCode>1019</ErrorCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement><OpenPositions /></FlexStatement></FlexStatements></FlexQueryResponse>',
      ),
    ];
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      wait,
      fetch: vi.fn(async () => {
        const response = responses.shift();
        if (response === undefined) throw new Error('Unexpected request');
        return response;
      }),
    });

    await expect(client.inspectReport()).resolves.toMatchObject({
      hasOpenPositionsSection: true,
      openPositionCount: 0,
    });
    expect(wait).toHaveBeenCalledOnce();
    expect(wait).toHaveBeenCalledWith(2_000);
  });

  it('should translate HTTP pacing without retrying automatically', async () => {
    const fetch = vi.fn(async () =>
      Promise.resolve(new Response('', { status: 429 })),
    );
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch,
    });

    await expect(client.inspectReport()).rejects.toMatchObject({
      code: 'RATE_LIMIT',
      retryable: true,
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('should sanitize transport failures that may contain a token-bearing URL', async () => {
    const client = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () => {
        throw new Error(
          'request failed for https://provider.test/?t=123456789',
        );
      }),
    });

    const error = await client.inspectReport().catch((cause: unknown) => cause);

    expect(error).toMatchObject({
      code: 'BROKER_UNAVAILABLE',
      retryable: true,
      cause: { errorName: 'Error' },
    });
    expect(JSON.stringify(error)).not.toContain('123456789');
  });

  it('should reject an invalid query and a malformed report without exposing their bodies', async () => {
    const invalidQueryClient = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi.fn(async () =>
        Promise.resolve(
          new Response(
            '<FlexStatementResponse><Status>Fail</Status><ErrorCode>1014</ErrorCode><ErrorMessage>sensitive query detail</ErrorMessage></FlexStatementResponse>',
          ),
        ),
      ),
    });
    const malformedReportClient = new IbkrFlexClient({
      token: '123456789',
      queryId: '12345',
      fetch: vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
          ),
        )
        .mockResolvedValueOnce(new Response('sensitive non-XML report')),
    });

    await expect(invalidQueryClient.inspectReport()).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
    });
    await expect(malformedReportClient.inspectReport()).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
      message: 'IBKR Flex returned a non-XML report.',
    });
  });
});
