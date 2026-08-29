import type { SecurityType } from '#modules/brokers/public';
import type { CurrencyCode } from '#shared/domain/currency-code';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export type PortfolioValueProvenance =
  'broker-reported' | 'derived' | 'externally-sourced';

export type PortfolioValueUnavailableReason =
  'not-reported' | 'not-applicable' | 'insufficient-data';

export type PortfolioValue<T> =
  | {
      readonly availability: 'available';
      readonly value: T;
      readonly provenance: PortfolioValueProvenance;
    }
  | {
      readonly availability: 'unavailable';
      readonly reason: PortfolioValueUnavailableReason;
    };

export interface PortfolioPosition {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly providerInstrumentId: string;
  readonly symbol?: string;
  readonly localSymbol?: string;
  readonly securityType: SecurityType;
  readonly listingExchange?: string;
  readonly currency: CurrencyCode;
  readonly quantity: ExactDecimal;
  readonly averageCost: PortfolioValue<ExactDecimal>;
  readonly currentPrice: PortfolioValue<ExactDecimal>;
  readonly marketValue: PortfolioValue<ExactDecimal>;
  readonly unrealizedPnl: PortfolioValue<ExactDecimal>;
  readonly realizedPnl: PortfolioValue<ExactDecimal>;
  readonly providerObservedAt: string | null;
  readonly retrievedAt: string;
}
