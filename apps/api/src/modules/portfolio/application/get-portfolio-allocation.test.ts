import { describe, expect, it } from 'vitest';

import { GetOwnedPortfolioOverview } from '#modules/portfolio/application/get-owned-portfolio-overview';
import { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import { GetPortfolioAllocation } from '#modules/portfolio/application/get-portfolio-allocation';
import type { PortfolioAccountOwnership } from '#modules/portfolio/application/ports/portfolio-account-ownership';
import { InMemoryPortfolioAllocationPlanRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-allocation-plan-repository';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { InMemoryPortfolioValuationPreference } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-valuation-preference';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('GetPortfolioAllocation', () => {
  it('calculates exact current percentages and signed drift', async () => {
    const { allocation, plans } = await fixture();
    await plans.replace('user-1', {
      targets: [
        { assetClass: 'stock', targetPercentage: ExactDecimal.from('50') },
        { assetClass: 'cash', targetPercentage: ExactDecimal.from('50') },
      ],
      overrides: [],
    });

    const result = await allocation.execute('user-1');

    expect(result).toMatchObject({
      status: 'available',
      totalValue: ExactDecimal.from('100'),
      categories: [
        {
          assetClass: 'cash',
          currentPercentage: ExactDecimal.from('40'),
          targetPercentage: ExactDecimal.from('50'),
          driftPercentage: ExactDecimal.from('-10'),
        },
        {
          assetClass: 'stock',
          currentPercentage: ExactDecimal.from('60'),
          targetPercentage: ExactDecimal.from('50'),
          driftPercentage: ExactDecimal.from('10'),
          concentrated: true,
        },
      ],
      warnings: ['concentration'],
    });
  });

  it('uses an explicit user classification instead of broker-derived type', async () => {
    const { allocation, plans } = await fixture();
    await plans.replace('user-1', {
      targets: [
        { assetClass: 'fund', targetPercentage: ExactDecimal.from('60') },
        { assetClass: 'cash', targetPercentage: ExactDecimal.from('40') },
      ],
      overrides: [
        {
          provider: 'provider',
          providerAccountId: 'account',
          providerInstrumentId: 'instrument',
          assetClass: 'fund',
        },
      ],
    });

    const result = await allocation.execute('user-1');

    expect(result).toMatchObject({
      status: 'available',
      classifications: [
        {
          canonicalAssetClass: 'stock',
          effectiveAssetClass: 'fund',
          source: 'user-override',
        },
      ],
      categories: [{ assetClass: 'cash' }, { assetClass: 'fund' }],
    });
  });

  it('preserves the precise reason when allocation valuation is unavailable', async () => {
    const { allocation, plans } = await fixture({ includeCash: false });
    await plans.replace('user-1', {
      targets: [
        { assetClass: 'stock', targetPercentage: ExactDecimal.from('100') },
      ],
      overrides: [],
    });

    await expect(allocation.execute('user-1')).resolves.toMatchObject({
      status: 'unavailable',
      reasons: ['cash-balances-unavailable'],
    });
  });
});

async function fixture(options: { includeCash?: boolean } = {}) {
  const repository = new InMemoryPortfolioRepository();
  const unavailable = {
    availability: 'unavailable' as const,
    reason: 'not-reported' as const,
  };
  await repository.reconcilePositions({
    provider: 'provider',
    providerAccountId: 'account',
    positions: [
      {
        provider: 'provider',
        providerAccountId: 'account',
        providerInstrumentId: 'instrument',
        symbol: 'ETF',
        securityType: 'stock',
        currency: CurrencyCode.from('EUR'),
        quantity: ExactDecimal.from('1'),
        averageCost: unavailable,
        currentPrice: unavailable,
        marketValue: {
          availability: 'available',
          value: ExactDecimal.from('60'),
          provenance: 'broker-reported',
        },
        unrealizedPnl: unavailable,
        realizedPnl: unavailable,
        providerObservedAt: '2026-11-11T08:00:00.000Z',
        retrievedAt: '2026-11-11T08:00:00.000Z',
      },
    ],
    synchronizedAt: '2026-11-11T08:00:00.000Z',
    providerObservedAt: '2026-11-11T08:00:00.000Z',
    asOfDate: null,
  });
  if (options.includeCash !== false) {
    await repository.reconcileCashBalances({
      provider: 'provider',
      providerAccountId: 'account',
      balances: [
        {
          provider: 'provider',
          providerAccountId: 'account',
          currency: CurrencyCode.from('EUR'),
          cash: ExactDecimal.from('40'),
          settledCash: null,
          providerObservedAt: '2026-11-11T08:00:00.000Z',
          retrievedAt: '2026-11-11T08:00:00.000Z',
        },
      ],
      synchronizedAt: '2026-11-11T08:00:00.000Z',
      providerObservedAt: '2026-11-11T08:00:00.000Z',
    });
  }
  const ownership: PortfolioAccountOwnership = {
    assign: () => Promise.resolve(),
    listOwnedAccountIds: () => Promise.resolve(['account']),
    listOwnedAccounts: () =>
      Promise.resolve([{ provider: 'provider', providerAccountId: 'account' }]),
  };
  const positions = new GetOwnedPortfolioPositions(repository, ownership);
  const overview = new GetOwnedPortfolioOverview(
    positions,
    new InMemoryPortfolioValuationPreference(),
    { getLatest: () => Promise.reject(new Error('FX should not be required')) },
    () => new Date('2026-11-11T08:00:00.000Z'),
  );
  const plans = new InMemoryPortfolioAllocationPlanRepository();
  return {
    allocation: new GetPortfolioAllocation(overview, plans),
    plans,
  };
}
