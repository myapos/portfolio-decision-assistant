import type { CurrencyCode } from '#shared/domain/currency-code';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export interface BrokerCashBalanceObservation {
  readonly providerAccountId: string;
  readonly currency: CurrencyCode;
  readonly cash: ExactDecimal;
  readonly settledCash: ExactDecimal | null;
  readonly providerObservedAt: string | null;
  readonly retrievedAt: string;
}

export interface CashBalanceCapability {
  getCashBalances(
    providerAccountId: string,
  ): Promise<readonly BrokerCashBalanceObservation[]>;
}
