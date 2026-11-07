import type { PortfolioValuationPreference } from '#modules/portfolio/application/ports/portfolio-valuation-preference';
import { CurrencyCode } from '#shared/domain/currency-code';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

export class PrismaPortfolioValuationPreference implements PortfolioValuationPreference {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly defaultCurrency = CurrencyCode.from('EUR'),
  ) {}

  async getReportingCurrency(userId: string): Promise<CurrencyCode> {
    const preference =
      await this.prisma.portfolioValuationPreference.findUnique({
        where: { userId },
        select: { reportingCurrency: true },
      });
    return preference === null
      ? this.defaultCurrency
      : CurrencyCode.from(preference.reportingCurrency);
  }

  async setReportingCurrency(
    userId: string,
    currency: CurrencyCode,
  ): Promise<void> {
    await this.prisma.portfolioValuationPreference.upsert({
      where: { userId },
      create: { userId, reportingCurrency: currency.toString() },
      update: { reportingCurrency: currency.toString() },
    });
  }
}
