import { describe, expect, it } from 'vitest';

import { GetPortfolioPerformance } from '#modules/portfolio/application/get-portfolio-performance';
import type { PortfolioHistoryRepository } from '#modules/portfolio/application/ports/portfolio-history-repository';
import { InMemoryPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-history-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('GetPortfolioPerformance', () => {
  it('calculates Modified Dietz using the timing of external cash flows', async () => {
    const history = new InMemoryPortfolioHistoryRepository();
    await history.appendSnapshot(
      snapshot('start', '2026-01-01T00:00:00.000Z', '1000'),
    );
    await history.appendSnapshot(
      snapshot('end', '2026-01-11T00:00:00.000Z', '1200'),
    );
    await history.reconcileTransactions(
      [
        {
          provider: 'mock',
          providerAccountId: 'one',
          providerTransactionId: 'deposit-1',
          type: 'deposit',
          effectiveAt: '2026-01-06T00:00:00.000Z',
          currency: CurrencyCode.from('EUR'),
          amount: ExactDecimal.from('100'),
          providerObservedAt: '2026-01-06T00:00:00.000Z',
          retrievedAt: '2026-01-06T00:01:00.000Z',
        },
      ],
      '2026-01-06T00:01:00.000Z',
    );

    const result = await new GetPortfolioPerformance(history).execute('user');

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.returnRate.toString()).toBe('0.095238095238095238');
      expect(result.netExternalCashFlow.toString()).toBe('100');
      expect(result.methodology).toBe('modified-dietz');
    }
  });

  it('does not treat dividends and fees as external cash flows', async () => {
    const history = new InMemoryPortfolioHistoryRepository();
    await history.appendSnapshot(
      snapshot('start', '2026-01-01T00:00:00.000Z', '1000'),
    );
    await history.appendSnapshot(
      snapshot('end', '2026-01-11T00:00:00.000Z', '1010'),
    );
    await history.reconcileTransactions(
      ['dividend', 'fee'].map((type, index) => ({
        provider: 'mock',
        providerAccountId: 'one',
        providerTransactionId: String(index),
        type: type as 'dividend' | 'fee',
        effectiveAt: '2026-01-05T00:00:00.000Z',
        currency: CurrencyCode.from('EUR'),
        amount: ExactDecimal.from(index === 0 ? '12' : '-2'),
        providerObservedAt: null,
        retrievedAt: '2026-01-05T00:01:00.000Z',
      })),
      '2026-01-05T00:01:00.000Z',
    );
    const result = await new GetPortfolioPerformance(history).execute('user');
    expect(result.status === 'available' && result.returnRate.toString()).toBe(
      '0.01',
    );
  });

  it('uses the latest two snapshots instead of mixing an older seeded series', async () => {
    const history = new InMemoryPortfolioHistoryRepository();
    await history.appendSnapshot(
      snapshot('old-seed', '2026-01-01T00:00:00.000Z', '100'),
    );
    await history.appendSnapshot(
      snapshot('live-start', '2026-11-01T00:00:00.000Z', '1000'),
    );
    await history.appendSnapshot(
      snapshot('live-end', '2026-11-11T00:00:00.000Z', '1100'),
    );

    const result = await new GetPortfolioPerformance(history).execute('user');

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.from).toBe('2026-11-01T00:00:00.000Z');
      expect(result.to).toBe('2026-11-11T00:00:00.000Z');
      expect(result.returnRate.toString()).toBe('0.1');
    }
  });

  it('requires history through the latest valuation input rather than capture time', async () => {
    let requiredThrough: string | undefined;
    const start = snapshot('start', '2026-11-15T12:00:00.000Z', '1000');
    const end = {
      ...snapshot('end', '2026-11-15T13:00:00.000Z', '1100'),
      capturedAt: '2026-11-15T13:05:00.000Z',
      latestInputAt: '2026-11-15T12:59:00.000Z',
    };
    const history = {
      listSnapshots: () =>
        Promise.resolve([
          { ...start, id: '1' },
          { ...end, id: '2' },
        ]),
      hasCompleteTransactionHistory: (_userId: string, through: string) => {
        requiredThrough = through;
        return Promise.resolve(true);
      },
      getTransactions: () => Promise.resolve([]),
    } as unknown as PortfolioHistoryRepository;

    await new GetPortfolioPerformance(history).execute('user');

    expect(requiredThrough).toBe('2026-11-15T12:59:00.000Z');
  });
});

function snapshot(
  inputFingerprint: string,
  valuationAt: string,
  value: string,
) {
  return {
    userId: 'user',
    capturedAt: valuationAt,
    valuationAt,
    value: ExactDecimal.from(value),
    currency: CurrencyCode.from('EUR'),
    earliestInputAt: valuationAt,
    latestInputAt: valuationAt,
    exchangeRates: [],
    inputFingerprint,
  };
}
