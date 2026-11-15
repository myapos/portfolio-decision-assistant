import type { BrokerAdapter } from '#modules/brokers/application/ports/broker-adapter';
import type { TransactionCapability } from '#modules/brokers/application/ports/transaction-capability';
import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import type {
  BrokerAccountObservation,
  BrokerPositionObservation,
} from '#modules/brokers/domain/broker-observation';
import { unavailable } from '#modules/brokers/domain/observed-value';
import type {
  IbkrFlexClient,
  IbkrFlexPositionsReport,
} from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-client';

export class IbkrFlexAdapter implements BrokerAdapter, TransactionCapability {
  readonly #report: Promise<IbkrFlexPositionsReport>;

  constructor(client: IbkrFlexClient) {
    this.#report = client.getPositionsReport();
  }

  async getAccounts(): Promise<readonly BrokerAccountObservation[]> {
    const report = await this.#report;
    return report.providerAccountIds.map((providerAccountId) => ({
      providerAccountId,
      baseCurrency: unavailable('not-reported'),
      providerObservedAt: null,
      retrievedAt: report.retrievedAt,
    }));
  }

  async getPositions(
    providerAccountId: string,
  ): Promise<readonly BrokerPositionObservation[]> {
    const report = await this.#report;
    if (!report.providerAccountIds.includes(providerAccountId)) {
      throw new BrokerIntegrationError(
        'AUTHORIZATION',
        'The IBKR Flex report does not contain the requested account.',
        { retryable: false },
      );
    }
    return report.positions.filter(
      (position) => position.providerAccountId === providerAccountId,
    );
  }

  async getTransactions(providerAccountId: string) {
    const report = await this.#report;
    if (!report.providerAccountIds.includes(providerAccountId)) {
      throw new BrokerIntegrationError(
        'AUTHORIZATION',
        'The IBKR Flex report does not contain the requested account.',
        { retryable: false },
      );
    }
    if (!report.transactionHistoryComplete) {
      throw new BrokerIntegrationError(
        'INVALID_BROKER_DATA',
        'The IBKR Flex report does not contain complete transaction sections.',
        { retryable: false },
      );
    }
    return report.transactions.filter(
      (transaction) => transaction.providerAccountId === providerAccountId,
    );
  }
}
