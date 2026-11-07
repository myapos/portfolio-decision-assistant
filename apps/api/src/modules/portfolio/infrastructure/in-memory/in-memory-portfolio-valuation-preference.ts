import type { PortfolioValuationPreference } from '#modules/portfolio/application/ports/portfolio-valuation-preference';
import { CurrencyCode } from '#shared/domain/currency-code';

export class InMemoryPortfolioValuationPreference implements PortfolioValuationPreference {
  readonly #currencies = new Map<string, CurrencyCode>();

  constructor(private readonly defaultCurrency = CurrencyCode.from('EUR')) {}

  getReportingCurrency(userId: string): Promise<CurrencyCode> {
    return Promise.resolve(
      this.#currencies.get(userId) ?? this.defaultCurrency,
    );
  }

  setReportingCurrency(userId: string, currency: CurrencyCode): Promise<void> {
    this.#currencies.set(userId, currency);
    return Promise.resolve();
  }
}
