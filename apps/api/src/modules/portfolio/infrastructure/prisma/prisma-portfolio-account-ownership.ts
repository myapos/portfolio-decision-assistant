import {
  PortfolioAccountOwnershipConflictError,
  type PortfolioAccountOwnership,
} from '#modules/portfolio/application/ports/portfolio-account-ownership';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';
import type { PortfolioSynchronizationAudience } from '#modules/portfolio/application/ports/portfolio-synchronization-audience';

export class PrismaPortfolioAccountOwnership
  implements PortfolioAccountOwnership, PortfolioSynchronizationAudience
{
  constructor(private readonly prisma: PrismaClient) {}

  async assign(
    userId: string,
    provider: string,
    providerAccountId: string,
  ): Promise<void> {
    const ownership = await this.prisma.portfolioAccountOwnership.upsert({
      where: { provider_providerAccountId: { provider, providerAccountId } },
      create: { userId, provider, providerAccountId },
      update: {},
      select: { userId: true },
    });
    if (ownership.userId !== userId) {
      throw new PortfolioAccountOwnershipConflictError();
    }
  }

  async listOwnedAccountIds(
    userId: string,
    provider: string,
  ): Promise<readonly string[]> {
    const ownerships = await this.prisma.portfolioAccountOwnership.findMany({
      where: { userId, provider },
      select: { providerAccountId: true },
      orderBy: { providerAccountId: 'asc' },
    });
    return ownerships.map(({ providerAccountId }) => providerAccountId);
  }

  async listOwnedAccounts(userId: string) {
    return this.prisma.portfolioAccountOwnership.findMany({
      where: { userId },
      select: { provider: true, providerAccountId: true },
      orderBy: [{ provider: 'asc' }, { providerAccountId: 'asc' }],
    });
  }

  async listOwnerUserIds(): Promise<readonly string[]> {
    const ownerships = await this.prisma.portfolioAccountOwnership.findMany({
      distinct: ['userId'],
      select: { userId: true },
      orderBy: { userId: 'asc' },
    });
    return ownerships.map(({ userId }) => userId);
  }
}
