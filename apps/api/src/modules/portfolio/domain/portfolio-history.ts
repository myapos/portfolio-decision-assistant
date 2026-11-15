import type { CurrencyCode } from '#shared/domain/currency-code';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export type PortfolioTransactionType =
  'trade' | 'dividend' | 'interest' | 'fee' | 'deposit' | 'withdrawal';

export interface PortfolioTransaction {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly providerTransactionId: string;
  readonly type: PortfolioTransactionType;
  readonly effectiveAt: string;
  readonly currency: CurrencyCode;
  readonly amount: ExactDecimal;
  readonly providerObservedAt: string | null;
  readonly retrievedAt: string;
  readonly revision: number;
  readonly correctedAt: string | null;
}

export interface SnapshotExchangeRate {
  readonly fromCurrency: CurrencyCode;
  readonly toCurrency: CurrencyCode;
  readonly rate: ExactDecimal;
  readonly observedOn: string;
  readonly source: 'ecb-reference-rates';
}

export interface PortfolioSnapshot {
  readonly id: string;
  readonly userId: string;
  readonly capturedAt: string;
  readonly valuationAt: string;
  readonly value: ExactDecimal;
  readonly currency: CurrencyCode;
  readonly earliestInputAt: string | null;
  readonly latestInputAt: string | null;
  readonly exchangeRates: readonly SnapshotExchangeRate[];
  readonly inputFingerprint: string;
}
