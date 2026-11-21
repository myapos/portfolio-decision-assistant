import type { OwnedPortfolioPositionsAccount } from '@/features/portfolio/types/portfolio-types';

export type PortfolioAccountFilter = 'all' | 'ibkr' | 'alpaca';

export function portfolioAccountFilter(
  pathname: string,
): PortfolioAccountFilter {
  if (pathname.endsWith('/ibkr')) return 'ibkr';
  if (pathname.endsWith('/alpaca')) return 'alpaca';
  return 'all';
}

export function filterPortfolioAccounts(
  accounts: readonly OwnedPortfolioPositionsAccount[],
  filter: PortfolioAccountFilter,
): readonly OwnedPortfolioPositionsAccount[] {
  if (filter === 'all') return accounts;
  if (filter === 'ibkr') {
    return accounts.filter((account) => account.provider.startsWith('ibkr-'));
  }
  return accounts.filter((account) => account.provider === 'alpaca-paper');
}
