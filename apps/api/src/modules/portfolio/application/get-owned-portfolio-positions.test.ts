import { describe, expect, it } from 'vitest';

import { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import type { PortfolioAccountOwnership } from '#modules/portfolio/application/ports/portfolio-account-ownership';
import { InMemoryPortfolioRepository } from '#modules/portfolio/infrastructure/in-memory/in-memory-portfolio-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('GetOwnedPortfolioPositions', () => {
  it('returns only accounts owned by the authenticated user', async () => {
    const ownership: PortfolioAccountOwnership = {
      assign: () => Promise.resolve(),
      listOwnedAccountIds: () => Promise.resolve([]),
      listOwnedAccounts: (userId) =>
        Promise.resolve(
          userId === 'owner'
            ? [
                { provider: 'alpaca-paper', providerAccountId: 'alpaca-1' },
                { provider: 'ibkr-flex', providerAccountId: 'ibkr-1' },
              ]
            : [],
        ),
    };
    const useCase = new GetOwnedPortfolioPositions(
      new InMemoryPortfolioRepository(),
      ownership,
    );

    await expect(useCase.execute('owner')).resolves.toEqual([
      {
        provider: 'alpaca-paper',
        providerAccountId: 'alpaca-1',
        positions: [],
        freshness: { status: 'never-synchronized' },
        cashBalances: [],
        cashFreshness: { status: 'never-synchronized' },
        cashProvider: 'alpaca-paper',
      },
      {
        provider: 'ibkr-flex',
        providerAccountId: 'ibkr-1',
        positions: [],
        freshness: { status: 'never-synchronized' },
        cashBalances: [],
        cashFreshness: { status: 'never-synchronized' },
        cashProvider: 'ibkr-flex',
      },
    ]);
    await expect(useCase.execute('other')).resolves.toEqual([]);
  });

  it('excludes providers hidden by the runtime visibility policy', async () => {
    const ownership: PortfolioAccountOwnership = {
      assign: () => Promise.resolve(),
      listOwnedAccountIds: () => Promise.resolve([]),
      listOwnedAccounts: () =>
        Promise.resolve([
          { provider: 'alpaca-paper', providerAccountId: 'alpaca-1' },
          { provider: 'mock', providerAccountId: 'mock-1' },
        ]),
    };
    const useCase = new GetOwnedPortfolioPositions(
      new InMemoryPortfolioRepository(),
      ownership,
      { isProviderVisible: (provider) => provider !== 'mock' },
    );

    await expect(useCase.execute('owner')).resolves.toMatchObject([
      { provider: 'alpaca-paper', providerAccountId: 'alpaca-1' },
    ]);
  });

  it('selects one equivalent source by observation freshness and precedence', async () => {
    const repository = new InMemoryPortfolioRepository();
    const ownership: PortfolioAccountOwnership = {
      assign: () => Promise.resolve(),
      listOwnedAccountIds: () => Promise.resolve([]),
      listOwnedAccounts: () =>
        Promise.resolve([
          { provider: 'ibkr-cpgw', providerAccountId: 'ibkr-1' },
          { provider: 'ibkr-flex', providerAccountId: 'ibkr-1' },
        ]),
    };
    const useCase = new GetOwnedPortfolioPositions(repository, ownership, {
      equivalentProviderPrecedence: [['ibkr-cpgw', 'ibkr-flex']],
    });
    await repository.reconcilePositions({
      provider: 'ibkr-flex',
      providerAccountId: 'ibkr-1',
      positions: [],
      synchronizedAt: '2026-10-31T10:00:00.000Z',
      providerObservedAt: null,
      asOfDate: '2026-10-30',
    });

    await repository.reconcilePositions({
      provider: 'ibkr-cpgw',
      providerAccountId: 'ibkr-1',
      positions: [],
      synchronizedAt: '2026-10-31T11:00:00.000Z',
      providerObservedAt: '2026-10-29T11:00:00.000Z',
      asOfDate: null,
    });
    await repository.reconcileCashBalances({
      provider: 'ibkr-cpgw',
      providerAccountId: 'ibkr-1',
      balances: [
        {
          provider: 'ibkr-cpgw',
          providerAccountId: 'ibkr-1',
          currency: CurrencyCode.from('EUR'),
          cash: ExactDecimal.from('10'),
          settledCash: ExactDecimal.from('10'),
          providerObservedAt: '2026-10-31T11:00:00.000Z',
          retrievedAt: '2026-10-31T11:00:00.000Z',
        },
      ],
      synchronizedAt: '2026-10-31T11:00:00.000Z',
      providerObservedAt: '2026-10-31T11:00:00.000Z',
    });

    await expect(useCase.execute('owner')).resolves.toMatchObject([
      {
        provider: 'ibkr-flex',
        providerAccountId: 'ibkr-1',
        cashProvider: 'ibkr-cpgw',
        cashBalances: [{ cash: ExactDecimal.from('10') }],
      },
    ]);

    await repository.reconcilePositions({
      provider: 'ibkr-cpgw',
      providerAccountId: 'ibkr-1',
      positions: [],
      synchronizedAt: '2026-10-31T12:00:00.000Z',
      providerObservedAt: '2026-10-31T12:00:00.000Z',
      asOfDate: null,
    });
    await expect(useCase.execute('owner')).resolves.toMatchObject([
      { provider: 'ibkr-cpgw', providerAccountId: 'ibkr-1' },
    ]);
  });
});
