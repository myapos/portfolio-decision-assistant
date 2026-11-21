import { PortfolioCashBalances } from '@/features/portfolio/components/portfolio-cash-balances';
import { PortfolioEmptyState } from '@/features/portfolio/components/portfolio-empty-state';
import { PortfolioFreshnessNotice } from '@/features/portfolio/components/portfolio-freshness-notice';
import { PortfolioPositionsTable } from '@/features/portfolio/components/portfolio-positions-table';
import type { OwnedPortfolioPositionsAccount } from '@/features/portfolio/types/portfolio-types';
import { portfolioProviderLabel } from '@/features/portfolio/utils/portfolio-provider-label';
import { portfolioSourceLabel } from '@/features/portfolio/utils/portfolio-source-label';

export function PortfolioAccountDetails({
  account,
}: {
  readonly account: OwnedPortfolioPositionsAccount;
}) {
  const headingId = `account-${account.provider}-${account.providerAccountId}`;
  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold" id={headingId}>
          {portfolioProviderLabel(account.provider)}
        </h2>
        <p className="text-sm text-muted-foreground">
          Account {account.providerAccountId}
          {account.provider.startsWith('ibkr-')
            ? ` · positions from ${portfolioSourceLabel(account.provider)}`
            : ''}
        </p>
      </div>
      <PortfolioFreshnessNotice freshness={account.freshness} />
      {account.positions.length === 0 ? (
        <PortfolioEmptyState freshness={account.freshness} />
      ) : (
        <PortfolioPositionsTable positions={account.positions} />
      )}
      <div className="space-y-3 pt-2">
        <div>
          <h3 className="text-lg font-semibold">Cash balances</h3>
          <p className="text-sm text-muted-foreground">
            From {portfolioSourceLabel(account.cashProvider)}
          </p>
        </div>
        <PortfolioFreshnessNotice freshness={account.cashFreshness} />
        <PortfolioCashBalances balances={account.cashBalances} />
      </div>
    </section>
  );
}
