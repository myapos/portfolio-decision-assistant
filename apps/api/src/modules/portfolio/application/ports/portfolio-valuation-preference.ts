import type { CurrencyCode } from '#shared/domain/currency-code';

export interface PortfolioValuationPreference {
  getReportingCurrency(userId: string): Promise<CurrencyCode>;
  setReportingCurrency(userId: string, currency: CurrencyCode): Promise<void>;
}
