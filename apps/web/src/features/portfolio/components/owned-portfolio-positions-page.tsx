import { IbkrConnectionStatus } from '@/features/broker-connections/components/ibkr-connection-status';
import { getBrokerConnectionErrorKind } from '@/features/broker-connections/queries/broker-connection-request-error';
import { useIbkrConnectionStatus } from '@/features/broker-connections/queries/use-ibkr-connection-status';
import { PortfolioEmptyState } from '@/features/portfolio/components/portfolio-empty-state';
import { PortfolioErrorState } from '@/features/portfolio/components/portfolio-error-state';
import { PortfolioFreshnessNotice } from '@/features/portfolio/components/portfolio-freshness-notice';
import { PortfolioLoadingState } from '@/features/portfolio/components/portfolio-loading-state';
import { PortfolioPositionsTable } from '@/features/portfolio/components/portfolio-positions-table';
import { useOwnedPortfolioPositions } from '@/features/portfolio/queries/use-owned-portfolio-positions';

export function OwnedPortfolioPositionsPage() {
  const query = useOwnedPortfolioPositions();
  const ibkrAccount = query.data?.accounts.find((account) =>
    account.provider.startsWith('ibkr-'),
  );
  const connectionQuery = useIbkrConnectionStatus(
    ibkrAccount?.provider ?? '',
    ibkrAccount?.providerAccountId ?? '',
    ibkrAccount !== undefined,
  );

  return (
    <section aria-labelledby="positions-title" className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            All connected brokers
          </p>
          <h1
            id="positions-title"
            className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            Portfolio positions
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Broker-normalized holdings with account-level freshness and data
            provenance. Values in different currencies are not combined.
          </p>
        </div>
        <button
          className="button-secondary self-start sm:self-auto"
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
            if (ibkrAccount !== undefined) void connectionQuery.refetch();
          }}
          type="button"
        >
          {query.isFetching && !query.isPending ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {query.isPending ? <PortfolioLoadingState /> : null}
      {ibkrAccount !== undefined ? (
        <IbkrConnectionStatus
          {...(connectionQuery.isError
            ? { errorKind: getBrokerConnectionErrorKind(connectionQuery.error) }
            : {})}
          isFetching={connectionQuery.isFetching}
          isPending={connectionQuery.isPending}
          onRetry={() => void connectionQuery.refetch()}
          {...(connectionQuery.data
            ? { state: connectionQuery.data.state }
            : {})}
        />
      ) : null}

      {query.isError ? (
        <PortfolioErrorState
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : null}
      {query.isSuccess && query.data.accounts.length === 0 ? (
        <div className="panel p-6 text-muted-foreground" role="status">
          No connected portfolio accounts are available.
        </div>
      ) : null}
      {query.isSuccess
        ? query.data.accounts.map((account) => {
            const headingId = `account-${account.provider}-${account.providerAccountId}`;
            return (
              <section
                aria-labelledby={headingId}
                className="space-y-4"
                key={`${account.provider}:${account.providerAccountId}`}
              >
                <div>
                  <h2 className="text-xl font-semibold" id={headingId}>
                    {providerLabel(account.provider)}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Account {account.providerAccountId}
                    {account.provider.startsWith('ibkr-')
                      ? ` · positions from ${sourceLabel(account.provider)}`
                      : ''}
                  </p>
                </div>
                <PortfolioFreshnessNotice freshness={account.freshness} />
                {account.positions.length === 0 ? (
                  <PortfolioEmptyState freshness={account.freshness} />
                ) : (
                  <PortfolioPositionsTable positions={account.positions} />
                )}
              </section>
            );
          })
        : null}
    </section>
  );
}

function providerLabel(provider: string): string {
  if (provider === 'alpaca-paper') return 'Alpaca';
  if (provider.startsWith('ibkr-')) return 'IBKR';
  return provider.replaceAll('-', ' ');
}

function sourceLabel(provider: string): string {
  if (provider === 'ibkr-cpgw') return 'Client Portal Gateway';
  if (provider === 'ibkr-flex') return 'Flex';
  return provider.replaceAll('-', ' ');
}
