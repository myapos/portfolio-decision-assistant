import type { PortfolioValuationPreference } from '#modules/portfolio/application/ports/portfolio-valuation-preference';
import { CurrencyCode } from '#shared/domain/currency-code';

export class SetPortfolioReportingCurrency {
  constructor(private readonly preference: PortfolioValuationPreference) {}

  async execute(userId: string, currency: string): Promise<void> {
    await this.preference.setReportingCurrency(
      userId,
      CurrencyCode.from(currency),
    );
  }
}
