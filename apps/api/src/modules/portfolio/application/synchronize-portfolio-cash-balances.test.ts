import { describe, expect, it } from 'vitest';

import { SynchronizePortfolioCashBalances } from '#modules/portfolio/application/synchronize-portfolio-cash-balances';
import { BrokerIntegrationError } from '#modules/brokers/public';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('SynchronizePortfolioCashBalances', () => {
  it('does not interpret an empty provider resource as zero cash', async () => {
    const repository = new InMemoryPortfolioRepository();
    const synchronize = new SynchronizePortfolioCashBalances(
      { getCashBalances: () => Promise.resolve([]) },
      repository,
    );

    await expect(synchronize.execute('provider', 'account')).resolves.toEqual({
      status: 'failed',
      errorCode: 'INVALID_BROKER_DATA',
    });
    await expect(
      repository.getCashBalancesState('provider', 'account'),
    ).resolves.toMatchObject({
      balances: [],
      freshness: { status: 'failed', lastSuccessfulAt: null },
    });
  });

  it('retains the last valid cash state when a later refresh fails', async () => {
    const repository = new InMemoryPortfolioRepository();
    const successful = new SynchronizePortfolioCashBalances(
      {
        getCashBalances: () =>
          Promise.resolve([
            {
              providerAccountId: 'account',
              currency: CurrencyCode.from('EUR'),
              cash: ExactDecimal.from('12.34'),
              settledCash: null,
              providerObservedAt: null,
              retrievedAt: '2026-11-09T10:00:00.000Z',
            },
          ]),
      },
      repository,
      () => new Date('2026-11-09T10:00:01.000Z'),
    );
    await successful.execute('provider', 'account');

    const failed = new SynchronizePortfolioCashBalances(
      {
        getCashBalances: () =>
          Promise.reject(
            new BrokerIntegrationError('BROKER_UNAVAILABLE', 'Unavailable', {
              retryable: true,
            }),
          ),
      },
      repository,
      () => new Date('2026-11-09T10:01:00.000Z'),
    );
    await failed.execute('provider', 'account');

    const state = await repository.getCashBalancesState('provider', 'account');
    expect(state.balances[0]?.cash.toString()).toBe('12.34');
    expect(state.freshness).toMatchObject({
      status: 'failed',
      lastSuccessfulAt: '2026-11-09T10:00:01.000Z',
      errorCode: 'BROKER_UNAVAILABLE',
    });
  });

  it('does not delete a valid currency solely because one response omits it', async () => {
    const repository = new InMemoryPortfolioRepository();
    let balances = [cashBalance('EUR', '12.34'), cashBalance('USD', '5')];
    const synchronize = new SynchronizePortfolioCashBalances(
      { getCashBalances: () => Promise.resolve(balances) },
      repository,
      () => new Date('2026-11-09T10:00:01.000Z'),
    );

    await synchronize.execute('provider', 'account');
    balances = [cashBalance('EUR', '13')];
    await synchronize.execute('provider', 'account');

    const state = await repository.getCashBalancesState('provider', 'account');
    expect(
      state.balances.map(({ currency, cash }) => [
        currency.toString(),
        cash.toString(),
      ]),
    ).toEqual([
      ['EUR', '13'],
      ['USD', '5'],
    ]);
  });
});

function cashBalance(currency: string, cash: string) {
  return {
    providerAccountId: 'account',
    currency: CurrencyCode.from(currency),
    cash: ExactDecimal.from(cash),
    settledCash: null,
    providerObservedAt: null,
    retrievedAt: '2026-11-09T10:00:00.000Z',
  };
}
