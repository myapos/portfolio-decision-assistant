import type { PortfolioHistoryRepository } from '#modules/portfolio/application/ports/portfolio-history-repository';
import type {
  PortfolioSnapshot,
  PortfolioTransaction,
} from '#modules/portfolio/domain/portfolio-history';

export class InMemoryPortfolioHistoryRepository implements PortfolioHistoryRepository {
  readonly #transactions = new Map<string, PortfolioTransaction>();
  readonly #snapshots: PortfolioSnapshot[] = [];

  recordTransactionsSynchronized(): Promise<void> {
    return Promise.resolve();
  }

  hasCompleteTransactionHistory(): Promise<boolean> {
    return Promise.resolve(true);
  }

  reconcileTransactions(
    transactions: readonly Omit<
      PortfolioTransaction,
      'revision' | 'correctedAt'
    >[],
    synchronizedAt: string,
  ): Promise<void> {
    for (const transaction of transactions) {
      const key = transactionKey(transaction);
      const previous = this.#transactions.get(key);
      const changed =
        previous !== undefined &&
        (previous.type !== transaction.type ||
          previous.effectiveAt !== transaction.effectiveAt ||
          !previous.currency.equals(transaction.currency) ||
          !previous.amount.equals(transaction.amount) ||
          previous.providerObservedAt !== transaction.providerObservedAt);
      this.#transactions.set(key, {
        ...transaction,
        revision: changed ? previous.revision + 1 : (previous?.revision ?? 1),
        correctedAt: changed ? synchronizedAt : (previous?.correctedAt ?? null),
      });
    }
    return Promise.resolve();
  }

  getTransactions(_userId: string, from: string, to: string) {
    return Promise.resolve(
      [...this.#transactions.values()].filter(
        ({ effectiveAt }) => effectiveAt > from && effectiveAt <= to,
      ),
    );
  }

  appendSnapshot(snapshot: Omit<PortfolioSnapshot, 'id'>) {
    const existing = this.#snapshots.find(
      (item) =>
        item.userId === snapshot.userId &&
        item.inputFingerprint === snapshot.inputFingerprint,
    );
    if (existing !== undefined) return Promise.resolve(existing);
    const saved = { ...snapshot, id: `snapshot-${this.#snapshots.length + 1}` };
    this.#snapshots.push(saved);
    return Promise.resolve(saved);
  }

  listSnapshots(userId: string) {
    return Promise.resolve(
      this.#snapshots.filter((snapshot) => snapshot.userId === userId),
    );
  }
}

function transactionKey(
  transaction: Pick<
    PortfolioTransaction,
    'provider' | 'providerAccountId' | 'providerTransactionId'
  >,
): string {
  return `${transaction.provider}:${transaction.providerAccountId}:${transaction.providerTransactionId}`;
}
