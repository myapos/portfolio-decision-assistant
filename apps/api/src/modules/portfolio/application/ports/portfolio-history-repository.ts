import type {
  PortfolioSnapshot,
  PortfolioTransaction,
} from '#modules/portfolio/domain/portfolio-history';

export interface PortfolioHistoryRepository {
  reconcileTransactions(
    transactions: readonly Omit<
      PortfolioTransaction,
      'revision' | 'correctedAt'
    >[],
    synchronizedAt: string,
  ): Promise<void>;
  recordTransactionsSynchronized(
    provider: string,
    providerAccountId: string,
    synchronizedAt: string,
  ): Promise<void>;
  hasCompleteTransactionHistory(
    userId: string,
    synchronizedThrough: string,
  ): Promise<boolean>;
  getTransactions(
    userId: string,
    from: string,
    to: string,
  ): Promise<readonly PortfolioTransaction[]>;
  appendSnapshot(
    snapshot: Omit<PortfolioSnapshot, 'id'>,
  ): Promise<PortfolioSnapshot>;
  listSnapshots(userId: string): Promise<readonly PortfolioSnapshot[]>;
}
