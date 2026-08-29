import type { PortfolioAccountAccess } from '#modules/portfolio/application/ports/portfolio-account-access';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

export class PrismaPortfolioAccountAccess implements PortfolioAccountAccess {
  constructor(private readonly prisma: PrismaClient) {}

  async canRead(userId: string, provider: string, providerAccountId: string) {
    const ownership = await this.prisma.portfolioAccountOwnership.findUnique({
      where: {
        provider_providerAccountId: { provider, providerAccountId },
      },
      select: { userId: true },
    });

    return ownership?.userId === userId;
  }
}
