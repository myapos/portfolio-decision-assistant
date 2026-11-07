import type { CurrencyCode } from '#shared/domain/currency-code';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export interface ReferenceExchangeRateTable {
  readonly baseCurrency: CurrencyCode;
  readonly rates: ReadonlyMap<string, ExactDecimal>;
  readonly observedOn: string;
  readonly retrievedAt: string;
  readonly source: 'ecb-reference-rates';
}

export interface ReferenceExchangeRates {
  getLatest(): Promise<ReferenceExchangeRateTable>;
}
