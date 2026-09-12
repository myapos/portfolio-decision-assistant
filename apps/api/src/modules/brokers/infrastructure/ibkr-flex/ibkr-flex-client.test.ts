import { describe, expect, it, vi } from 'vitest';

import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import { IbkrFlexClient } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';

describe('IbkrFlexClient', () => {
  it('should accept an empty account positions section and retain only its identifier', async () => {
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="PAPER-ACCOUNT"><OpenPositions /></FlexStatement></FlexStatements></FlexQueryResponse>',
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

    await expect(client.getEmptyPositionsReport()).resolves.toMatchObject({
      providerAccountIds: ['PAPER-ACCOUNT'],
    });
  });

  it('should fail closed when a report contains an unvalidated position', async () => {
    const responses = [
      new Response(
        '<FlexStatementResponse><Status>Success</Status><ReferenceCode>987654</ReferenceCode></FlexStatementResponse>',
      ),
      new Response(
        '<FlexQueryResponse><FlexStatements><FlexStatement accountId="PAPER-ACCOUNT"><OpenPositions><OpenPosition symbol="SECRET" /></OpenPositions></FlexStatement></FlexStatements></FlexQueryResponse>',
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

    await expect(client.getEmptyPositionsReport()).rejects.toMatchObject({
      code: 'INVALID_BROKER_DATA',
      retryable: false,
      message:
        'IBKR Flex non-empty position normalization is not yet validated.',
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
