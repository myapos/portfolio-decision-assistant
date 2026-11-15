import { describe, expect, it, vi } from 'vitest';

import { SynchronizePortfolioTransactions } from '#modules/portfolio/application/synchronize-portfolio-transactions';
import { InMemoryPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-history-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('SynchronizePortfolioTransactions', () => {
  it('is idempotent and records an explicit broker correction', async () => {
    const history = new InMemoryPortfolioHistoryRepository();
    let amount = '10';
    const useCase = new SynchronizePortfolioTransactions(
      { getTransactions: () => Promise.resolve([observation(amount)]) },
      history,
      () => new Date('2026-01-03T00:00:00.000Z'),
    );
    await useCase.execute('mock', 'one');
    await useCase.execute('mock', 'one');
    amount = '12';
    await useCase.execute('mock', 'one');

    const transactions = await history.getTransactions(
      'user',
      '2026-01-01T00:00:00.000Z',
      '2026-01-04T00:00:00.000Z',
    );
    expect(transactions).toHaveLength(1);
    expect(transactions[0]?.revision).toBe(2);
    expect(transactions[0]?.correctedAt).toBe('2026-01-03T00:00:00.000Z');
  });

  it('rejects an invalid provider observation timestamp before persistence', async () => {
    const history = new InMemoryPortfolioHistoryRepository();
    const reconcile = vi.spyOn(history, 'reconcileTransactions');
    const useCase = new SynchronizePortfolioTransactions(
      {
        getTransactions: () =>
          Promise.resolve([
            { ...observation('10'), providerObservedAt: 'not-a-timestamp' },
          ]),
      },
      history,
    );

    await expect(useCase.execute('mock', 'one')).resolves.toEqual({
      status: 'failed',
      errorCode: 'INVALID_BROKER_DATA',
    });
    expect(reconcile).not.toHaveBeenCalled();
  });

  it('does not disguise persistence failures as broker failures', async () => {
    const history = new InMemoryPortfolioHistoryRepository();
    vi.spyOn(history, 'reconcileTransactions').mockRejectedValue(
      new Error('database unavailable'),
    );
    const useCase = new SynchronizePortfolioTransactions(
      { getTransactions: () => Promise.resolve([observation('10')]) },
      history,
    );

    await expect(useCase.execute('mock', 'one')).rejects.toThrow(
      'database unavailable',
    );
  });
});

function observation(amount: string) {
  return {
    providerAccountId: 'one',
    providerTransactionId: 'tx-1',
    type: 'dividend' as const,
    effectiveAt: '2026-01-02T00:00:00.000Z',
    currency: CurrencyCode.from('EUR'),
    amount: ExactDecimal.from(amount),
    providerObservedAt: null,
    retrievedAt: '2026-01-02T00:01:00.000Z',
  };
}
