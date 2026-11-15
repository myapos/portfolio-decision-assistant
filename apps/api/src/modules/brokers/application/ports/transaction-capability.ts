import type { CurrencyCode } from '#shared/domain/currency-code';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export type BrokerTransactionType =
  'trade' | 'dividend' | 'interest' | 'fee' | 'deposit' | 'withdrawal';

export interface BrokerTransactionObservation {
  readonly providerAccountId: string;
  readonly providerTransactionId: string;
  readonly type: BrokerTransactionType;
  readonly effectiveAt: string;
  readonly currency: CurrencyCode;
  /** Signed broker-reported cash amount. */
  readonly amount: ExactDecimal;
  readonly providerObservedAt: string | null;
  readonly retrievedAt: string;
}

export interface TransactionCapability {
  getTransactions(
    providerAccountId: string,
  ): Promise<readonly BrokerTransactionObservation[]>;
}
