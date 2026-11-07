import type { CurrencyCode } from '#shared/domain/currency-code';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export type PortfolioValuationWarning =
  'stale-position-data' | 'mixed-observation-times';

export type PortfolioValuationUnavailableReason =
  | 'positions-unavailable'
  | 'market-value-unavailable'
  | 'exchange-rate-unavailable'
  | 'exchange-rate-stale'
  | 'exchange-rate-source-unavailable';

export interface AppliedExchangeRate {
  readonly fromCurrency: CurrencyCode;
  readonly toCurrency: CurrencyCode;
  readonly rate: ExactDecimal;
  readonly observedOn: string;
  readonly source: 'ecb-reference-rates';
}

export type PositionSubtotal =
  | {
      readonly availability: 'available';
      readonly value: ExactDecimal;
      readonly currency: CurrencyCode;
      readonly provenance: 'derived';
      readonly calculatedAt: string;
      readonly earliestInputAt: string | null;
      readonly latestInputAt: string | null;
      readonly warnings: readonly PortfolioValuationWarning[];
      readonly exchangeRates: readonly AppliedExchangeRate[];
    }
  | {
      readonly availability: 'unavailable';
      readonly currency: CurrencyCode;
      readonly calculatedAt: string;
      readonly reasons: readonly PortfolioValuationUnavailableReason[];
    };

export interface PortfolioValuation {
  readonly reportingCurrency: CurrencyCode;
  readonly positionSubtotal: PositionSubtotal;
}
