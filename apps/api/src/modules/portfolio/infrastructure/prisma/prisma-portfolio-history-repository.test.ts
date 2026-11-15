import { describe, expect, it } from 'vitest';

import { PrismaPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-history-repository';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

describe('PrismaPortfolioHistoryRepository transaction completeness', () => {
  it('accepts history from an equivalent provider for the same account', async () => {
    const repository = new PrismaPortfolioHistoryRepository(
      prismaWithHistory(
        [
          { provider: 'ibkr-cpgw', providerAccountId: 'U1' },
          { provider: 'ibkr-flex', providerAccountId: 'U1' },
          { provider: 'alpaca-paper', providerAccountId: 'A1' },
        ],
        [
          { provider: 'ibkr-flex', providerAccountId: 'U1' },
          { provider: 'alpaca-paper', providerAccountId: 'A1' },
        ],
      ),
      { historyProviderByOwnedProvider: { 'ibkr-cpgw': 'ibkr-flex' } },
    );

    await expect(
      repository.hasCompleteTransactionHistory(
        'user-1',
        '2026-11-15T12:00:00.000Z',
      ),
    ).resolves.toBe(true);
  });

  it('does not borrow history from an equivalent provider with another account ID', async () => {
    const repository = new PrismaPortfolioHistoryRepository(
      prismaWithHistory(
        [
          { provider: 'ibkr-cpgw', providerAccountId: 'U1' },
          { provider: 'ibkr-flex', providerAccountId: 'U2' },
        ],
        [{ provider: 'ibkr-flex', providerAccountId: 'U2' }],
      ),
      { historyProviderByOwnedProvider: { 'ibkr-cpgw': 'ibkr-flex' } },
    );

    await expect(
      repository.hasCompleteTransactionHistory(
        'user-1',
        '2026-11-15T12:00:00.000Z',
      ),
    ).resolves.toBe(false);
  });

  it('does not let a non-authoritative provider satisfy the history authority', async () => {
    const repository = new PrismaPortfolioHistoryRepository(
      prismaWithHistory(
        [{ provider: 'ibkr-flex', providerAccountId: 'U1' }],
        [{ provider: 'ibkr-cpgw', providerAccountId: 'U1' }],
      ),
      { historyProviderByOwnedProvider: { 'ibkr-cpgw': 'ibkr-flex' } },
    );

    await expect(
      repository.hasCompleteTransactionHistory(
        'user-1',
        '2026-11-15T12:00:00.000Z',
      ),
    ).resolves.toBe(false);
  });

  it('does not require history for a provider hidden by runtime policy', async () => {
    const repository = new PrismaPortfolioHistoryRepository(
      prismaWithHistory(
        [
          { provider: 'alpaca-paper', providerAccountId: 'A1' },
          { provider: 'mock', providerAccountId: 'mock-1' },
        ],
        [{ provider: 'alpaca-paper', providerAccountId: 'A1' }],
      ),
      { isProviderVisible: (provider) => provider !== 'mock' },
    );

    await expect(
      repository.hasCompleteTransactionHistory(
        'user-1',
        '2026-11-15T12:00:00.000Z',
      ),
    ).resolves.toBe(true);
  });
});

function prismaWithHistory(
  ownerships: readonly { provider: string; providerAccountId: string }[],
  freshness: readonly { provider: string; providerAccountId: string }[],
): PrismaClient {
  return {
    portfolioAccountOwnership: {
      findMany: () => Promise.resolve(ownerships),
    },
    transactionsFreshness: {
      findMany: () => Promise.resolve(freshness),
    },
  } as unknown as PrismaClient;
}
