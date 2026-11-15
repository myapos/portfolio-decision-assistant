import { fileURLToPath } from 'node:url';

import { config as loadEnvironment } from 'dotenv';

import { GetPortfolioPerformance } from '#modules/portfolio/public';
import { PrismaPortfolioHistoryRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-history-repository';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

loadEnvironment({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});

const provider = 'mock';
const providerAccountId = 'MOCK-ACCOUNT-001';
const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl === undefined) throw new Error('DATABASE_URL is required.');
assertLocalDatabase(databaseUrl);

const prisma = createPrismaClient(databaseUrl);
try {
  const ownerships = await prisma.portfolioAccountOwnership.findMany({
    where: { provider, providerAccountId },
    select: { userId: true },
  });
  if (ownerships.length !== 1) {
    throw new Error(
      'Exactly one local owner must be granted access to the mock account before seeding Step 18 acceptance data.',
    );
  }
  const userId = ownerships[0]!.userId;
  const ownedAccounts = await prisma.portfolioAccountOwnership.findMany({
    where: { userId },
    select: { provider: true, providerAccountId: true },
  });
  if (
    ownedAccounts.length !== 1 ||
    ownedAccounts[0]?.provider !== provider ||
    ownedAccounts[0]?.providerAccountId !== providerAccountId
  ) {
    throw new Error(
      'The local mock owner must own only the mock account; aggregate performance cannot assume missing transaction history for other providers is zero.',
    );
  }
  const history = new PrismaPortfolioHistoryRepository(prisma);
  const currency = CurrencyCode.from('EUR');

  await history.reconcileTransactions(
    [
      {
        provider,
        providerAccountId,
        providerTransactionId: 'STEP18-ACCEPTANCE-DEPOSIT-001',
        type: 'deposit',
        effectiveAt: '2026-08-15T12:00:00.000Z',
        currency,
        amount: ExactDecimal.from('100'),
        providerObservedAt: '2026-08-15T12:00:00.000Z',
        retrievedAt: '2026-08-15T12:01:00.000Z',
      },
    ],
    '2026-08-15T12:01:00.000Z',
  );
  await history.recordTransactionsSynchronized(
    provider,
    providerAccountId,
    '2026-08-20T12:00:00.000Z',
  );
  await history.appendSnapshot({
    userId,
    capturedAt: '2026-08-10T12:00:00.000Z',
    valuationAt: '2026-08-10T12:00:00.000Z',
    value: ExactDecimal.from('1000'),
    currency,
    earliestInputAt: '2026-08-10T11:59:55.000Z',
    latestInputAt: '2026-08-10T12:00:00.000Z',
    exchangeRates: [],
    inputFingerprint: 'step18-acceptance-before-v1',
  });
  await history.appendSnapshot({
    userId,
    capturedAt: '2026-08-20T12:00:00.000Z',
    valuationAt: '2026-08-20T12:00:00.000Z',
    value: ExactDecimal.from('1200'),
    currency,
    earliestInputAt: '2026-08-20T11:59:55.000Z',
    latestInputAt: '2026-08-20T12:00:00.000Z',
    exchangeRates: [],
    inputFingerprint: 'step18-acceptance-after-v1',
  });

  const result = await new GetPortfolioPerformance(history).execute(userId);
  if (
    result.status !== 'available' ||
    result.returnRate.toString() !== '0.095238095238095238' ||
    result.netExternalCashFlow.toString() !== '100' ||
    result.externalFlowCount !== 1
  ) {
    throw new Error(
      `Step 18 acceptance data did not produce the expected performance result: ${describeResult(result)}`,
    );
  }
  console.log(
    'Seeded Step 18 acceptance data: EUR 1000 -> EUR 1200 with one EUR 100 midpoint deposit; expected Modified Dietz return 9.52%.',
  );
} finally {
  await prisma.$disconnect();
}

function describeResult(
  result: Awaited<ReturnType<GetPortfolioPerformance['execute']>>,
): string {
  return result.status === 'unavailable'
    ? `unavailable (${result.reasons.join(', ')})`
    : `available return=${result.returnRate} netFlow=${result.netExternalCashFlow} flowCount=${result.externalFlowCount}`;
}

function assertLocalDatabase(value: string): void {
  const { hostname } = new URL(value);
  if (!loopbackHostnames.includes(hostname)) {
    throw new Error(
      'Step 18 acceptance data can only be seeded in a local database.',
    );
  }
}
