import { describe, expect, it } from 'vitest';

import { GetOwnedPortfolioOverview } from '#modules/portfolio/application/get-owned-portfolio-overview';
import { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import type { PortfolioAccountOwnership } from '#modules/portfolio/application/ports/portfolio-account-ownership';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import { InMemoryPortfolioValuationPreference } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-valuation-preference';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const now = new Date('2026-11-07T12:00:00.000Z');

describe('GetOwnedPortfolioOverview', () => {
  it('does not treat a never-synchronized account as a zero subtotal', async () => {
    const result = await createOverview(
      new InMemoryPortfolioRepository(),
      [],
    ).execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({
      availability: 'unavailable',
      reasons: ['positions-unavailable'],
    });
  });

  it('does not treat an account with no successful refresh as a zero subtotal', async () => {
    const repository = new InMemoryPortfolioRepository();
    await repository.recordPositionsRefreshFailure({
      provider: 'provider',
      providerAccountId: 'account',
      failedAt: '2026-11-07T11:30:00.000Z',
      errorCode: 'BROKER_UNAVAILABLE',
    });

    const result = await createOverview(repository, []).execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({
      availability: 'unavailable',
      reasons: ['positions-unavailable'],
    });
  });

  it('deterministically converts exact market values into the reporting currency', async () => {
    const repository = await repositoryWith([
      position('EUR', '5', '2026-11-07T11:00:00.000Z'),
      position('USD', '20', '2026-11-07T11:00:00.000Z'),
    ]);
    const overview = createOverview(repository, [['USD', '2']]);

    const result = await overview.execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({
      availability: 'available',
      value: ExactDecimal.from('15'),
      warnings: [],
      exchangeRates: [{ rate: ExactDecimal.from('0.5') }],
    });
  });

  it('combines independently synchronized position and cash values', async () => {
    const repository = await repositoryWith([
      position('EUR', '5', '2026-11-07T11:00:00.000Z'),
    ]);
    await repository.reconcileCashBalances({
      provider: 'provider',
      providerAccountId: 'account',
      balances: [
        {
          provider: 'provider',
          providerAccountId: 'account',
          currency: CurrencyCode.from('USD'),
          cash: ExactDecimal.from('20'),
          settledCash: ExactDecimal.from('20'),
          providerObservedAt: '2026-11-07T11:00:00.000Z',
          retrievedAt: '2026-11-07T11:00:00.000Z',
        },
      ],
      synchronizedAt: '2026-11-07T11:00:00.000Z',
      providerObservedAt: '2026-11-07T11:00:00.000Z',
    });

    const result = await createOverview(repository, [['USD', '2']]).execute(
      'user-1',
    );

    expect(result.valuation.cashSubtotal).toMatchObject({
      availability: 'available',
      value: ExactDecimal.from('10'),
    });
    expect(result.valuation.total).toMatchObject({
      availability: 'available',
      value: ExactDecimal.from('15'),
    });
  });

  it('warns when position and cash observations are more than a day apart', async () => {
    const repository = await repositoryWith([
      position('EUR', '5', '2026-11-05T08:00:00.000Z'),
    ]);
    await repository.reconcileCashBalances({
      provider: 'provider',
      providerAccountId: 'account',
      balances: [
        {
          provider: 'provider',
          providerAccountId: 'account',
          currency: CurrencyCode.from('EUR'),
          cash: ExactDecimal.from('20'),
          settledCash: ExactDecimal.from('20'),
          providerObservedAt: '2026-11-07T11:00:00.000Z',
          retrievedAt: '2026-11-07T11:00:00.000Z',
        },
      ],
      synchronizedAt: '2026-11-07T11:00:00.000Z',
      providerObservedAt: '2026-11-07T11:00:00.000Z',
    });

    const result = await createOverview(repository, []).execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({ warnings: [] });
    expect(result.valuation.cashSubtotal).toMatchObject({ warnings: [] });
    expect(result.valuation.total).toMatchObject({
      availability: 'available',
      value: ExactDecimal.from('25'),
      warnings: ['mixed-observation-times'],
      earliestInputAt: '2026-11-05T08:00:00.000Z',
      latestInputAt: '2026-11-07T11:00:00.000Z',
    });
  });

  it('keeps the total unavailable when cash has never synchronized', async () => {
    const repository = await repositoryWith([
      position('EUR', '5', '2026-11-07T11:00:00.000Z'),
    ]);

    const result = await createOverview(repository, []).execute('user-1');

    expect(result.valuation.positionSubtotal.availability).toBe('available');
    expect(result.valuation.total).toMatchObject({
      availability: 'unavailable',
      reasons: ['cash-balances-unavailable'],
    });
  });

  it('does not calculate a subtotal when a required rate is unavailable', async () => {
    const repository = await repositoryWith([
      position('GBP', '20', '2026-11-07T11:00:00.000Z'),
    ]);

    const result = await createOverview(repository, []).execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({
      availability: 'unavailable',
      reasons: ['exchange-rate-unavailable'],
    });
  });

  it('rejects an FX table older than the weekend-safe freshness limit', async () => {
    const repository = await repositoryWith([
      position('USD', '20', '2026-11-07T11:00:00.000Z'),
    ]);

    const result = await createOverview(repository, [['USD', '2']], {
      observedOn: '2026-11-01',
    }).execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({
      availability: 'unavailable',
      reasons: ['exchange-rate-stale'],
    });
  });

  it('discloses stale and mixed-time position inputs without discarding prior values', async () => {
    const repository = await repositoryWith([
      position('EUR', '5', '2026-11-05T08:00:00.000Z'),
      position('EUR', '7', '2026-11-07T11:00:00.000Z', 'instrument-2'),
    ]);
    await repository.recordPositionsRefreshFailure({
      provider: 'provider',
      providerAccountId: 'account',
      failedAt: '2026-11-07T11:30:00.000Z',
      errorCode: 'BROKER_UNAVAILABLE',
    });

    const result = await createOverview(repository, []).execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({
      availability: 'available',
      value: ExactDecimal.from('12'),
      warnings: ['stale-position-data', 'mixed-observation-times'],
      earliestInputAt: '2026-11-05T08:00:00.000Z',
      latestInputAt: '2026-11-07T11:00:00.000Z',
    });
  });

  it('uses a report as-of date before application retrieval time', async () => {
    const reportedPosition = {
      ...position('EUR', '5', '2026-11-07T11:00:00.000Z'),
      providerObservedAt: null,
    };
    const repository = new InMemoryPortfolioRepository();
    await repository.reconcilePositions({
      provider: 'provider',
      providerAccountId: 'account',
      positions: [reportedPosition],
      synchronizedAt: '2026-11-07T11:00:00.000Z',
      providerObservedAt: null,
      asOfDate: '2026-11-05',
    });

    const result = await createOverview(repository, []).execute('user-1');

    expect(result.valuation.positionSubtotal).toMatchObject({
      availability: 'available',
      earliestInputAt: '2026-11-05T23:59:59.999Z',
      latestInputAt: '2026-11-05T23:59:59.999Z',
    });
  });
});

async function repositoryWith(
  positions: readonly PortfolioPosition[],
): Promise<InMemoryPortfolioRepository> {
  const repository = new InMemoryPortfolioRepository();
  await repository.reconcilePositions({
    provider: 'provider',
    providerAccountId: 'account',
    positions,
    synchronizedAt: '2026-11-07T11:00:00.000Z',
    providerObservedAt: null,
    asOfDate: null,
  });
  return repository;
}

function createOverview(
  repository: InMemoryPortfolioRepository,
  rates: readonly (readonly [string, string])[],
  options: { readonly observedOn?: string } = {},
) {
  const ownership: PortfolioAccountOwnership = {
    assign: () => Promise.resolve(),
    listOwnedAccountIds: () => Promise.resolve(['account']),
    listOwnedAccounts: () =>
      Promise.resolve([{ provider: 'provider', providerAccountId: 'account' }]),
  };
  return new GetOwnedPortfolioOverview(
    new GetOwnedPortfolioPositions(repository, ownership),
    new InMemoryPortfolioValuationPreference(),
    {
      getLatest: () =>
        Promise.resolve({
          baseCurrency: CurrencyCode.from('EUR'),
          rates: new Map(
            rates.map(([currency, rate]) => [
              currency,
              ExactDecimal.from(rate),
            ]),
          ),
          observedOn: options.observedOn ?? '2026-11-06',
          retrievedAt: now.toISOString(),
          source: 'ecb-reference-rates' as const,
        }),
    },
    () => now,
  );
}

function position(
  currency: string,
  marketValue: string,
  observedAt: string,
  providerInstrumentId = 'instrument-1',
): PortfolioPosition {
  const unavailable = {
    availability: 'unavailable' as const,
    reason: 'not-reported' as const,
  };
  return {
    provider: 'provider',
    providerAccountId: 'account',
    providerInstrumentId,
    securityType: 'stock',
    currency: CurrencyCode.from(currency),
    quantity: ExactDecimal.from('1'),
    averageCost: unavailable,
    currentPrice: unavailable,
    marketValue: {
      availability: 'available',
      value: ExactDecimal.from(marketValue),
      provenance: 'broker-reported',
    },
    unrealizedPnl: unavailable,
    realizedPnl: unavailable,
    providerObservedAt: observedAt,
    retrievedAt: observedAt,
  };
}
