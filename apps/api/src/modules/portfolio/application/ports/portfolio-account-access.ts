export interface PortfolioAccountAccess {
  canRead(
    userId: string,
    provider: string,
    providerAccountId: string,
  ): Promise<boolean>;
}
