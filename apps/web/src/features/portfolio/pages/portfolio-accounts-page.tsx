import { useLocation } from 'react-router-dom';
import { IbkrConnectionStatus } from '@/features/broker-connections/components/ibkr-connection-status';
import { getBrokerConnectionErrorKind } from '@/features/broker-connections/queries/broker-connection-request-error';
import { useIbkrConnectionStatus } from '@/features/broker-connections/queries/use-ibkr-connection-status';
import { PortfolioAccountDetails } from '@/features/portfolio/components/portfolio-account-details';
import { PortfolioBrokerLink } from '@/features/portfolio/components/portfolio-broker-link';
import { PortfolioPageIntroduction } from '@/features/portfolio/components/portfolio-page-introduction';
import type { OwnedPortfolioPositionsAccount } from '@/features/portfolio/types/portfolio-types';
import {
  filterPortfolioAccounts,
  portfolioAccountFilter,
} from '@/features/portfolio/utils/portfolio-account-filter';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioAccountsPage({
  accounts,
  connectionQuery,
  hasIbkrAccount,
}: {
  readonly accounts: readonly OwnedPortfolioPositionsAccount[];
  readonly connectionQuery: ReturnType<typeof useIbkrConnectionStatus>;
  readonly hasIbkrAccount: boolean;
}) {
  const providerFilter = portfolioAccountFilter(useLocation().pathname);
  const visibleAccounts = filterPortfolioAccounts(accounts, providerFilter);

  return (
    <div className="space-y-6">
      <PortfolioPageIntroduction
        eyebrow="Broker detail"
        title="Accounts"
        description="Inspect positions, cash, freshness, provenance, and synchronization state by broker."
      />
      <nav aria-label="Broker accounts">
        <ul className="flex flex-wrap gap-2">
          <PortfolioBrokerLink
            end
            label="All accounts"
            to="/portfolio/accounts"
          />
          <PortfolioBrokerLink label="IBKR" to="/portfolio/accounts/ibkr" />
          <PortfolioBrokerLink label="Alpaca" to="/portfolio/accounts/alpaca" />
        </ul>
      </nav>
      <RenderWhen condition={hasIbkrAccount && providerFilter !== 'alpaca'}>
        {() => (
          <IbkrConnectionStatus
            {...(connectionQuery.isError
              ? {
                  errorKind: getBrokerConnectionErrorKind(
                    connectionQuery.error,
                  ),
                }
              : {})}
            isFetching={connectionQuery.isFetching}
            isPending={connectionQuery.isPending}
            onRetry={() => void connectionQuery.refetch()}
            {...(connectionQuery.data
              ? { state: connectionQuery.data.state }
              : {})}
          />
        )}
      </RenderWhen>
      <RenderWhen condition={visibleAccounts.length === 0}>
        {() => (
          <div className="panel p-5 text-muted-foreground" role="status">
            No accounts are available for this broker.
          </div>
        )}
      </RenderWhen>
      {visibleAccounts.map((account) => (
        <PortfolioAccountDetails
          account={account}
          key={`${account.provider}:${account.providerAccountId}`}
        />
      ))}
    </div>
  );
}
