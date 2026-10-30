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
}

export class PortfolioAccountOwnershipConflictError extends Error {
  constructor() {
    super('Portfolio account is already owned by another user.');
    this.name = 'PortfolioAccountOwnershipConflictError';
  }
}
