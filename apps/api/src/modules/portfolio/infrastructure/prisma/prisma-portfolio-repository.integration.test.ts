import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { MockBrokerAdapter } from '#modules/brokers/public';
import { SynchronizePortfolioPositions } from '#modules/portfolio/application/synchronize-portfolio-positions';
import { createPrismaClient } from '#modules/portfolio/infrastructure/prisma/prisma-client';
import { PrismaPortfolioRepository } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-repository';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('PrismaPortfolioRepository', () => {
  const prisma = createPrismaClient(databaseUrl ?? 'not-used');
  const repository = new PrismaPortfolioRepository(prisma);

  beforeEach(async () => {
    await prisma.positionsFreshness.deleteMany();
    await prisma.portfolioPosition.deleteMany();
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

    await synchronize.execute('MOCK-ACCOUNT-001');
    await synchronize.execute('MOCK-ACCOUNT-001');

    const positions = await repository.getPositions('MOCK-ACCOUNT-001');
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
    await expect(
      repository.getPositionsFreshness('MOCK-ACCOUNT-001'),
    ).resolves.toEqual({
      status: 'current',
      lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
      providerObservedAt: '2026-08-22T11:59:55.000Z',
    });
  });
});
