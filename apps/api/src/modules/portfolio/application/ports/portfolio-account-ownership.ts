export interface PortfolioAccountOwnership {
  assign(
    userId: string,
    provider: string,
    providerAccountId: string,
  ): Promise<void>;
  listOwnedAccountIds(
    userId: string,
    provider: string,
  ): Promise<readonly string[]>;
  listOwnedAccounts(userId: string): Promise<readonly OwnedPortfolioAccount[]>;
}

export interface OwnedPortfolioAccount {
  readonly provider: string;
  readonly providerAccountId: string;
}

export class PortfolioAccountOwnershipConflictError extends Error {
  constructor() {
    super('Portfolio account is already owned by another user.');
    this.name = 'PortfolioAccountOwnershipConflictError';
  }
}
