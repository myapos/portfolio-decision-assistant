export interface PortfolioSynchronizationAudience {
  listOwnerUserIds(): Promise<readonly string[]>;
}
