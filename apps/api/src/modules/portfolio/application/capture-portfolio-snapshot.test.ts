import { describe, expect, it } from 'vitest';

import { CapturePortfolioSnapshot } from '#modules/portfolio/application/capture-portfolio-snapshot';
import type { GetOwnedPortfolioOverview } from '#modules/portfolio/application/get-owned-portfolio-overview';
import { InMemoryPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-history-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('CapturePortfolioSnapshot', () => {
  it('does not create a snapshot without valuation inputs', async () => {
    const history = new InMemoryPortfolioHistoryRepository();
    const overview = {
      execute: () =>
        Promise.resolve({
          accounts: [],
          valuation: {
            reportingCurrency: CurrencyCode.from('EUR'),
            positionSubtotal: availableZero(),
            cashSubtotal: availableZero(),
            total: availableZero(),
          },
        }),
    } as unknown as GetOwnedPortfolioOverview;

    await expect(
      new CapturePortfolioSnapshot(overview, history).execute('user'),
    ).resolves.toEqual({
      status: 'skipped',
      reasons: ['valuation-inputs-unavailable'],
    });
    await expect(history.listSnapshots('user')).resolves.toEqual([]);
  });
});

function availableZero() {
  return {
    availability: 'available' as const,
    value: ExactDecimal.from('0'),
    currency: CurrencyCode.from('EUR'),
    provenance: 'derived' as const,
    calculatedAt: '2026-11-15T10:00:00.000Z',
    earliestInputAt: null,
    latestInputAt: null,
    warnings: [],
    exchangeRates: [],
  };
}
