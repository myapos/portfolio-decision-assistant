import type { TransactionCapability } from '#modules/brokers/public';
import { BrokerIntegrationError } from '#modules/brokers/public';
import type { PortfolioHistoryRepository } from '#modules/portfolio/application/ports/portfolio-history-repository';

export class SynchronizePortfolioTransactions {
  constructor(
    private readonly broker: TransactionCapability,
    private readonly history: PortfolioHistoryRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(provider: string, providerAccountId: string) {
    let observations: Awaited<
      ReturnType<TransactionCapability['getTransactions']>
    >;
    try {
      observations = await this.broker.getTransactions(providerAccountId);
    } catch (error) {
      return {
        status: 'failed' as const,
        errorCode:
          error instanceof BrokerIntegrationError
            ? error.code
            : 'BROKER_UNAVAILABLE',
      };
    }
    const identities = observations.map(({ providerTransactionId }) =>
      providerTransactionId.trim(),
    );
    if (
      identities.some((identity) => identity.length === 0) ||
      new Set(identities).size !== identities.length ||
      observations.some(
        (item) =>
          item.providerAccountId !== providerAccountId ||
          !isTimestamp(item.effectiveAt) ||
          !isTimestamp(item.retrievedAt) ||
          (item.providerObservedAt !== null &&
            !isTimestamp(item.providerObservedAt)),
      )
    ) {
      return { status: 'failed' as const, errorCode: 'INVALID_BROKER_DATA' };
    }
    const synchronizedAt = this.now().toISOString();
    await this.history.reconcileTransactions(
      observations.map((item) => ({
        provider,
        providerAccountId,
        providerTransactionId: item.providerTransactionId,
        type: item.type,
        effectiveAt: item.effectiveAt,
        currency: item.currency,
        amount: item.amount,
        providerObservedAt: item.providerObservedAt,
        retrievedAt: item.retrievedAt,
      })),
      synchronizedAt,
    );
    await this.history.recordTransactionsSynchronized(
      provider,
      providerAccountId,
      synchronizedAt,
    );
    return {
      status: 'synchronized' as const,
      transactionCount: observations.length,
    };
  }
}

function isTimestamp(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}
