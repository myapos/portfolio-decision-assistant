import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { MockBrokerAdapter } from '#modules/brokers/public';
import { SynchronizePortfolioCashBalances } from '#modules/portfolio/application/synchronize-portfolio-cash-balances';
import { SynchronizePortfolioPositions } from '#modules/portfolio/application/synchronize-portfolio-positions';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';
import { PrismaPortfolioAllocationPlanRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-allocation-plan-repository';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('PrismaPortfolioRepository', () => {
  const prisma = createPrismaClient(databaseUrl ?? 'not-used');
  const repository = new PrismaPortfolioRepository(prisma);
  const allocationPlans = new PrismaPortfolioAllocationPlanRepository(prisma);

  beforeEach(async () => {
    await prisma.positionsFreshness.deleteMany();
    await prisma.portfolioPosition.deleteMany();
    await prisma.cashBalancesFreshness.deleteMany();
    await prisma.portfolioCashBalance.deleteMany();
    await prisma.portfolioInstrumentClassificationOverride.deleteMany({
      where: { userId: 'allocation-test-user' },
    });
    await prisma.portfolioAllocationTarget.deleteMany({
      where: { userId: 'allocation-test-user' },
    });
    await prisma.user.deleteMany({ where: { id: 'allocation-test-user' } });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should atomically persist an idempotent exact-decimal positions refresh', async () => {
    const synchronize = new SynchronizePortfolioPositions({
      broker: new MockBrokerAdapter(),
      portfolioRepository: repository,
      now: () => new Date('2026-08-22T12:01:00.000Z'),
    });

    await synchronize.execute('mock', 'MOCK-ACCOUNT-001');
    await synchronize.execute('mock', 'MOCK-ACCOUNT-001');

    const state = await repository.getPositionsState(
      'mock',
      'MOCK-ACCOUNT-001',
    );
    const { positions } = state;
    expect(positions).toHaveLength(2);
    expect(positions[1]?.marketValue).toMatchObject({
      availability: 'available',
      provenance: 'derived',
    });
    if (positions[1]?.marketValue.availability === 'available') {
      expect(positions[1].marketValue.value.toString()).toBe(
        '1614.651673539094',
      );
    }
    expect(state.freshness).toEqual({
      status: 'current',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
      asOfDate: null,
    });
  });

  it('atomically upserts an idempotent cash-balance resource', async () => {
    const broker = new MockBrokerAdapter();
    const synchronize = new SynchronizePortfolioCashBalances(
      broker,
      repository,
      () => new Date('2026-08-22T12:01:00.000Z'),
    );

    await synchronize.execute('mock', 'MOCK-ACCOUNT-001');
    await synchronize.execute('mock', 'MOCK-ACCOUNT-001');

    const state = await repository.getCashBalancesState(
      'mock',
      'MOCK-ACCOUNT-001',
    );
    expect(state.balances).toHaveLength(1);
    expect(state.balances[0]?.cash.toString()).toBe('250.75');
    expect(state.freshness).toMatchObject({
      status: 'current',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
    });
  });

  it('atomically replaces an application-owned allocation plan', async () => {
    await prisma.user.create({ data: { id: 'allocation-test-user' } });

    await allocationPlans.replace('allocation-test-user', {
      targets: [
        { assetClass: 'fund', targetPercentage: ExactDecimal.from('80') },
        { assetClass: 'cash', targetPercentage: ExactDecimal.from('20') },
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
    await allocationPlans.replace('allocation-test-user', {
      targets: [
        { assetClass: 'stock', targetPercentage: ExactDecimal.from('100') },
      ],
      overrides: [],
    });

    await expect(allocationPlans.get('allocation-test-user')).resolves.toEqual({
      targets: [
        { assetClass: 'stock', targetPercentage: ExactDecimal.from('100') },
      ],
      overrides: [],
    });
  });
});
