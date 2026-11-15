import { describe, expect, it, vi } from 'vitest';

import { IbkrFlexAdapter } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-adapter';
import type { IbkrFlexClient } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';

describe('IbkrFlexAdapter', () => {
  it('should expose a validated empty paper account without fabricating values', async () => {
    const client = {
      getPositionsReport: vi.fn(async () => ({
        providerAccountIds: ['PAPER-ACCOUNT'],
        positions: [],
        transactions: [],
        transactionHistoryComplete: true,
        retrievedAt: '2026-09-12T16:37:52.151Z',
      })),
    } as unknown as IbkrFlexClient;
    const adapter = new IbkrFlexAdapter(client);

    await expect(adapter.getAccounts()).resolves.toEqual([
      {
        providerAccountId: 'PAPER-ACCOUNT',
        baseCurrency: { status: 'unavailable', reason: 'not-reported' },
        providerObservedAt: null,
        retrievedAt: '2026-09-12T16:37:52.151Z',
      },
    ]);
    await expect(adapter.getPositions('PAPER-ACCOUNT')).resolves.toEqual([]);
    await expect(adapter.getTransactions('PAPER-ACCOUNT')).resolves.toEqual([]);
    await expect(adapter.getPositions('OTHER')).rejects.toMatchObject({
      code: 'AUTHORIZATION',
      retryable: false,
    });
    expect(client.getPositionsReport).toHaveBeenCalledOnce();
  });
});
