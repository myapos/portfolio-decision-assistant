import { useEffect, useRef } from 'react';

import { IbkrConnectionStatus } from '@/features/broker-connections/components/ibkr-connection-status';
import { getBrokerConnectionErrorKind } from '@/features/broker-connections/queries/broker-connection-request-error';
import { useIbkrConnectionStatus } from '@/features/broker-connections/queries/use-ibkr-connection-status';
import { PortfolioEmptyState } from '@/features/portfolio/components/portfolio-empty-state';
import { PortfolioCashBalances } from '@/features/portfolio/components/portfolio-cash-balances';
import { PortfolioErrorState } from '@/features/portfolio/components/portfolio-error-state';
import { PortfolioFreshnessNotice } from '@/features/portfolio/components/portfolio-freshness-notice';
import { PortfolioLoadingState } from '@/features/portfolio/components/portfolio-loading-state';
import { PortfolioPositionsTable } from '@/features/portfolio/components/portfolio-positions-table';
import { PortfolioSynchronizationNotice } from '@/features/portfolio/components/portfolio-synchronization-notice';
import { PortfolioValuationSummary } from '@/features/portfolio/components/portfolio-valuation-summary';
import { PortfolioAllocationPanel } from '@/features/portfolio/components/portfolio-allocation';
import { PortfolioContributionRecommendation } from '@/features/portfolio/components/portfolio-contribution-recommendation';
import { PortfolioRebalancingGuidance } from '@/features/portfolio/components/portfolio-rebalancing-guidance';
import { PortfolioPerformance } from '@/features/portfolio/components/portfolio-performance';
import { PortfolioInsights } from '@/features/portfolio/components/portfolio-insights';
import { portfolioRefreshButtonLabel } from '@/features/portfolio/content/portfolio-synchronization-content';
import { useOwnedPortfolioPositions } from '@/features/portfolio/queries/use-owned-portfolio-positions';
import { usePortfolioSynchronization } from '@/features/portfolio/queries/use-portfolio-synchronization';
import { usePortfolioValuation } from '@/features/portfolio/queries/use-portfolio-valuation';
import { usePortfolioAllocation } from '@/features/portfolio/queries/use-portfolio-allocation';
import { useSetPortfolioReportingCurrency } from '@/features/portfolio/queries/use-set-portfolio-reporting-currency';
import { RenderWhen } from '@/shared/components/render-when';

export function OwnedPortfolioPositionsPage() {
  const query = useOwnedPortfolioPositions();
  const synchronization = usePortfolioSynchronization();
  const valuation = usePortfolioValuation();
  const allocation = usePortfolioAllocation();
  const reportingCurrency = useSetPortfolioReportingCurrency();
  const lastConnectionRefresh = useRef<string | undefined>(undefined);
  const ibkrAccount = query.data?.accounts.find((account) =>
    account.provider.startsWith('ibkr-'),
  );
  const hasAccounts = (query.data?.accounts.length ?? 0) > 0;
  const connectionQuery = useIbkrConnectionStatus(
    ibkrAccount?.provider ?? '',
    ibkrAccount?.providerAccountId ?? '',
    ibkrAccount !== undefined,
  );
  const availableAllocation =
    allocation.isSuccess && allocation.data.status === 'available'
      ? allocation.data
      : undefined;
  const canRecommendPortfolioContribution =
    query.isSuccess && hasAccounts && availableAllocation !== undefined;

  useEffect(() => {
    if (
      synchronization.status?.state !== 'completed' ||
      lastConnectionRefresh.current === synchronization.status.completedAt
    ) {
      return;
    }
    lastConnectionRefresh.current = synchronization.status.completedAt;
    if (ibkrAccount !== undefined) void connectionQuery.refetch();
  }, [connectionQuery, ibkrAccount, synchronization.status]);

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
            provenance.
          </p>
        </div>
        <button
          className="button-secondary self-start sm:self-auto"
          disabled={
            synchronization.isRequesting ||
            synchronization.status?.state === 'running'
          }
          onClick={() => {
            synchronization.request();
            if (ibkrAccount !== undefined) void connectionQuery.refetch();
          }}
          type="button"
        >
          {portfolioRefreshButtonLabel({
            isRequesting: synchronization.isRequesting,
            isRunning: synchronization.status?.state === 'running',
            queuedRetrySeconds: synchronization.queuedRetrySeconds,
          })}
        </button>
      </div>

      <PortfolioSynchronizationNotice
        error={synchronization.error}
        isRequesting={synchronization.isRequesting}
        queuedRetrySeconds={synchronization.queuedRetrySeconds}
        status={synchronization.status}
      />

      <RenderWhen condition={query.isPending}>
        {() => <PortfolioLoadingState />}
      </RenderWhen>
      <RenderWhen condition={ibkrAccount}>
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

      <RenderWhen condition={query.isError && query.error}>
        {(error) => (
          <PortfolioErrorState
            error={error}
            onRetry={() => void query.refetch()}
          />
        )}
      </RenderWhen>
      <RenderWhen
        condition={query.isSuccess && query.data.accounts.length === 0}
      >
        {() => (
          <div className="panel p-6 text-muted-foreground" role="status">
            No connected portfolio accounts are available.
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={query.isSuccess && hasAccounts && valuation.isPending}
      >
        {() => (
          <div className="panel p-5 text-muted-foreground" role="status">
            Calculating the estimated portfolio value…
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={query.isSuccess && hasAccounts && valuation.isError}
      >
        {() => (
          <div className="panel p-5 text-warning" role="status">
            Portfolio valuation is temporarily unavailable. Existing account
            data is still shown below.
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={
          query.isSuccess &&
          hasAccounts &&
          valuation.isSuccess && {
            accounts: query.data.accounts,
            valuation: valuation.data,
          }
        }
      >
        {({ accounts, valuation: availableValuation }) => (
          <PortfolioValuationSummary
            accounts={accounts}
            isUpdatingCurrency={reportingCurrency.isPending}
            reportingCurrencyError={reportingCurrency.isError}
            valuation={availableValuation}
            onReportingCurrencyChange={(currency) =>
              reportingCurrency.mutate(currency)
            }
          />
        )}
      </RenderWhen>
      <RenderWhen
        condition={query.isSuccess && hasAccounts && allocation.isPending}
      >
        {() => (
          <div className="panel p-5 text-muted-foreground" role="status">
            Calculating current allocation…
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={query.isSuccess && hasAccounts && allocation.isError}
      >
        {() => (
          <div className="panel p-5 text-warning" role="status">
            Portfolio allocation is temporarily unavailable. Position and cash
            data are still shown below.
          </div>
        )}
      </RenderWhen>
      <RenderWhen
        condition={
          query.isSuccess &&
          hasAccounts &&
          allocation.isSuccess &&
          allocation.data
        }
      >
        {(availablePortfolioAllocation) => (
          <PortfolioAllocationPanel allocation={availablePortfolioAllocation} />
        )}
      </RenderWhen>
      <RenderWhen
        condition={canRecommendPortfolioContribution && availableAllocation}
      >
        {(recommendationAllocation) => (
          <>
            <PortfolioContributionRecommendation
              allocationRevision={contributionRecommendationRevision(
                recommendationAllocation,
              )}
              currency={recommendationAllocation.currency}
            />
            <PortfolioRebalancingGuidance />
          </>
        )}
      </RenderWhen>
      <RenderWhen condition={query.isSuccess && hasAccounts}>
        {() => (
          <>
            <PortfolioInsights />
            <PortfolioPerformance />
          </>
        )}
      </RenderWhen>
      <RenderWhen condition={query.isSuccess && query.data.accounts}>
        {(accounts) =>
          accounts.map((account) => {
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
                <div className="space-y-3 pt-2">
                  <div>
                    <h3 className="text-lg font-semibold">Cash balances</h3>
                    <p className="text-sm text-muted-foreground">
                      From {sourceLabel(account.cashProvider)}
                    </p>
                  </div>
                  <PortfolioFreshnessNotice freshness={account.cashFreshness} />
                  <PortfolioCashBalances balances={account.cashBalances} />
                </div>
              </section>
            );
          })
        }
      </RenderWhen>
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

function contributionRecommendationRevision(allocation: {
  readonly currency: string;
  readonly totalValue: string;
  readonly categories: readonly {
    readonly assetClass: string;
    readonly currentValue: string;
    readonly targetPercentage: string;
  }[];
  readonly warnings: readonly string[];
}): string {
  return JSON.stringify([
    allocation.currency,
    allocation.totalValue,
    allocation.categories.map((category) => [
      category.assetClass,
      category.currentValue,
      category.targetPercentage,
    ]),
    allocation.warnings,
  ]);
}
