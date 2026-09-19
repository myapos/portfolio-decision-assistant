import type { ObservedValue } from '#modules/brokers/domain/observed-value';
import type { CurrencyCode } from '#shared/domain/currency-code';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export type SecurityType =
  | 'stock'
  | 'fund'
  | 'bond'
  | 'option'
  | 'future'
  | 'forex'
  | 'crypto'
  | 'cash'
  | 'unknown';

export interface BrokerAccountObservation {
  readonly providerAccountId: string;
  readonly displayName?: string;
  readonly alias?: string;
  readonly baseCurrency: ObservedValue<CurrencyCode>;
  readonly providerObservedAt: string | null;
  readonly retrievedAt: string;
}

export interface BrokerPositionObservation {
  readonly providerAccountId: string;
  readonly providerInstrumentId: string;
  readonly symbol?: string;
  readonly localSymbol?: string;
  readonly securityType: SecurityType;
  readonly listingExchange?: string;
  readonly currency: CurrencyCode;
  readonly quantity: ExactDecimal;
  readonly averageCost: ObservedValue<ExactDecimal>;
  readonly currentPrice: ObservedValue<ExactDecimal>;
  readonly marketValue: ObservedValue<ExactDecimal>;
  readonly unrealizedPnl: ObservedValue<ExactDecimal>;
  readonly realizedPnl: ObservedValue<ExactDecimal>;
  readonly providerObservedAt: string | null;
  readonly asOfDate?: string;
  readonly retrievedAt: string;
}
