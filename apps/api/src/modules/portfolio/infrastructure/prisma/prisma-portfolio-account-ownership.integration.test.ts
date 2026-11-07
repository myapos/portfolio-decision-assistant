import { afterAll, describe, expect, it } from 'vitest';

import { PortfolioAccountOwnershipConflictError } from '#modules/portfolio/public';
import { PrismaPortfolioAccountOwnership } from '#modules/portfolio/infrastructure/prisma/prisma-portfolio-account-ownership';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('PrismaPortfolioAccountOwnership', () => {
  const prisma = createPrismaClient(databaseUrl ?? 'not-used');
  const ownership = new PrismaPortfolioAccountOwnership(prisma);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('is idempotent for one owner and rejects silent ownership transfer', async () => {
    const firstUser = await prisma.user.create({ data: {} });
    const secondUser = await prisma.user.create({ data: {} });
    const provider = 'ownership-test';
    const providerAccountId = 'account-1';
    try {
      await ownership.assign(firstUser.id, provider, providerAccountId);
      await ownership.assign(firstUser.id, provider, providerAccountId);
      await expect(
        ownership.listOwnedAccountIds(firstUser.id, provider),
      ).resolves.toEqual([providerAccountId]);
      await expect(ownership.listOwnerUserIds()).resolves.toContain(
        firstUser.id,
      );

      await expect(
        ownership.assign(secondUser.id, provider, providerAccountId),
      ).rejects.toBeInstanceOf(PortfolioAccountOwnershipConflictError);
      await expect(
        prisma.portfolioAccountOwnership.findUniqueOrThrow({
          where: {
            provider_providerAccountId: { provider, providerAccountId },
          },
          select: { userId: true },
        }),
      ).resolves.toEqual({ userId: firstUser.id });
    } finally {
      await prisma.portfolioAccountOwnership.deleteMany({
        where: { provider, providerAccountId },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [firstUser.id, secondUser.id] } },
      });
    }
  });
});
