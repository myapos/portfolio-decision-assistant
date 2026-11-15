import type { BrokerAdapter } from '#modules/brokers/application/ports/broker-adapter';
import type {
  BrokerCashBalanceObservation,
  CashBalanceCapability,
} from '#modules/brokers/application/ports/cash-balance-capability';
import type {
  BrokerTransactionObservation,
  TransactionCapability,
} from '#modules/brokers/application/ports/transaction-capability';
import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import type {
  BrokerAccountObservation,
  BrokerPositionObservation,
} from '#modules/brokers/domain/broker-observation';
import {
  brokerReported,
  derived,
  unavailable,
} from '#modules/brokers/domain/observed-value';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

export const mockProviderAccountId = 'MOCK-ACCOUNT-001';
const retrievedAt = '2026-08-22T12:00:00.000Z';
const providerObservedAt = '2026-08-22T11:59:55.000Z';
const fractionalQuantity = ExactDecimal.from('12.625934');
const fractionalPrice = ExactDecimal.from('127.883741');

const accounts: readonly BrokerAccountObservation[] = Object.freeze([
  Object.freeze({
    providerAccountId: mockProviderAccountId,
    displayName: 'Synthetic portfolio',
    alias: 'Mock account',
    baseCurrency: brokerReported(CurrencyCode.from('USD')),
    providerObservedAt,
    retrievedAt,
  }),
]);

const positions: readonly BrokerPositionObservation[] = Object.freeze([
  Object.freeze({
    providerAccountId: mockProviderAccountId,
    providerInstrumentId: 'MOCK-US-STOCK-001',
    symbol: 'ACME',
    localSymbol: 'ACME',
    securityType: 'stock',
    listingExchange: 'MOCKEX',
    currency: CurrencyCode.from('USD'),
    quantity: fractionalQuantity,
    averageCost: unavailable('not-reported'),
    currentPrice: brokerReported(fractionalPrice),
    marketValue: derived(fractionalQuantity.multiply(fractionalPrice)),
    unrealizedPnl: unavailable('insufficient-data'),
    realizedPnl: brokerReported(ExactDecimal.from('0')),
    providerObservedAt,
    retrievedAt,
  }),
  Object.freeze({
    providerAccountId: mockProviderAccountId,
    providerInstrumentId: 'MOCK-EU-STOCK-001',
    symbol: 'EXAMPLE',
    securityType: 'stock',
    currency: CurrencyCode.from('EUR'),
    quantity: ExactDecimal.from('0'),
    averageCost: unavailable('not-reported'),
    currentPrice: unavailable('not-reported'),
    marketValue: unavailable('insufficient-data'),
    unrealizedPnl: unavailable('insufficient-data'),
    realizedPnl: brokerReported(ExactDecimal.from('0')),
    providerObservedAt,
    retrievedAt,
  }),
]);

export interface MockBrokerAdapterOptions {
  readonly positionsError?: BrokerIntegrationError;
}

export class MockBrokerAdapter
  implements BrokerAdapter, CashBalanceCapability, TransactionCapability
{
  readonly #positionsError: BrokerIntegrationError | undefined;

  constructor(options: MockBrokerAdapterOptions = {}) {
    this.#positionsError = options.positionsError;
  }

  getAccounts(): Promise<readonly BrokerAccountObservation[]> {
    return Promise.resolve(accounts);
  }

  getPositions(
    requestedProviderAccountId: string,
  ): Promise<readonly BrokerPositionObservation[]> {
    if (this.#positionsError) {
      return Promise.reject(this.#positionsError);
    }

    if (requestedProviderAccountId !== mockProviderAccountId) {
      return Promise.reject(
        new BrokerIntegrationError(
          'INVALID_BROKER_DATA',
          'The requested mock broker account is not configured',
          { retryable: false },
        ),
      );
    }

    return Promise.resolve(positions);
  }

  getCashBalances(
    requestedProviderAccountId: string,
  ): Promise<readonly BrokerCashBalanceObservation[]> {
    if (requestedProviderAccountId !== mockProviderAccountId) {
      return Promise.reject(
        new BrokerIntegrationError(
          'INVALID_BROKER_DATA',
          'The requested mock broker account is not configured',
          { retryable: false },
        ),
      );
    }
    return Promise.resolve([
      {
        providerAccountId: mockProviderAccountId,
        currency: CurrencyCode.from('USD'),
        cash: ExactDecimal.from('250.75'),
        settledCash: ExactDecimal.from('250.75'),
        providerObservedAt,
        retrievedAt,
      },
    ]);
  }

  getTransactions(
    requestedProviderAccountId: string,
  ): Promise<readonly BrokerTransactionObservation[]> {
    if (requestedProviderAccountId !== mockProviderAccountId) {
      return Promise.reject(
        new BrokerIntegrationError(
          'INVALID_BROKER_DATA',
          'The requested mock broker account is not configured',
          { retryable: false },
        ),
      );
    }
    return Promise.resolve([
      {
        providerAccountId: mockProviderAccountId,
        providerTransactionId: 'MOCK-DEPOSIT-001',
        type: 'deposit',
        effectiveAt: '2026-08-01T09:00:00.000Z',
        currency: CurrencyCode.from('USD'),
        amount: ExactDecimal.from('1000'),
        providerObservedAt: '2026-08-01T09:00:00.000Z',
        retrievedAt,
      },
      {
        providerAccountId: mockProviderAccountId,
        providerTransactionId: 'MOCK-DIVIDEND-001',
        type: 'dividend',
        effectiveAt: '2026-08-15T09:00:00.000Z',
        currency: CurrencyCode.from('USD'),
        amount: ExactDecimal.from('12.34'),
        providerObservedAt: '2026-08-15T09:00:00.000Z',
        retrievedAt,
      },
      {
        providerAccountId: mockProviderAccountId,
        providerTransactionId: 'MOCK-FEE-001',
        type: 'fee',
        effectiveAt: '2026-08-15T09:00:01.000Z',
        currency: CurrencyCode.from('USD'),
        amount: ExactDecimal.from('-0.35'),
        providerObservedAt: '2026-08-15T09:00:01.000Z',
        retrievedAt,
      },
    ]);
  }
}
