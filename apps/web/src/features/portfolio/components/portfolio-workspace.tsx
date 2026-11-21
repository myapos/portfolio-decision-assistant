import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useIbkrConnectionStatus } from '@/features/broker-connections/queries/use-ibkr-connection-status';
import { PortfolioErrorState } from '@/features/portfolio/components/portfolio-error-state';
import { PortfolioLoadingState } from '@/features/portfolio/components/portfolio-loading-state';
import { PortfolioNavigation } from '@/features/portfolio/components/portfolio-navigation';
import { PortfolioRouteLoadingState } from '@/features/portfolio/components/portfolio-route-loading-state';
import { PortfolioRouteErrorBoundary } from '@/features/portfolio/components/portfolio-route-error-boundary';
import { PortfolioStatus } from '@/features/portfolio/components/portfolio-status';
import { PortfolioSynchronizationNotice } from '@/features/portfolio/components/portfolio-synchronization-notice';
import { PortfolioSynchronizationToast } from '@/features/portfolio/components/portfolio-synchronization-toast';
import { portfolioRefreshButtonLabel } from '@/features/portfolio/content/portfolio-synchronization-content';
import { useOwnedPortfolioPositions } from '@/features/portfolio/queries/use-owned-portfolio-positions';
import { usePortfolioAllocation } from '@/features/portfolio/queries/use-portfolio-allocation';
import { usePortfolioSynchronization } from '@/features/portfolio/queries/use-portfolio-synchronization';
import { usePortfolioValuation } from '@/features/portfolio/queries/use-portfolio-valuation';
import { useSetPortfolioReportingCurrency } from '@/features/portfolio/queries/use-set-portfolio-reporting-currency';
import { RenderWhen } from '@/shared/components/render-when';
import { LoadingSpinner } from '@/shared/components/loading-spinner';

const PortfolioOverviewPage = lazy(() =>
  import('@/features/portfolio/pages/portfolio-overview-page').then(
    ({ PortfolioOverviewPage: Component }) => ({ default: Component }),
  ),
);
const PortfolioPerformance = lazy(() =>
  import('@/features/portfolio/components/portfolio-performance').then(
    ({ PortfolioPerformance: Component }) => ({ default: Component }),
  ),
);
const PortfolioAllocationPage = lazy(() =>
  import('@/features/portfolio/pages/portfolio-allocation-page').then(
    ({ PortfolioAllocationPage: Component }) => ({ default: Component }),
  ),
);
const PortfolioGuidancePage = lazy(() =>
  import('@/features/portfolio/pages/portfolio-guidance-page').then(
    ({ PortfolioGuidancePage: Component }) => ({ default: Component }),
  ),
);
const PortfolioInsights = lazy(() =>
  import('@/features/portfolio/components/portfolio-insights').then(
    ({ PortfolioInsights: Component }) => ({ default: Component }),
  ),
);
const PortfolioAccountsPage = lazy(() =>
  import('@/features/portfolio/pages/portfolio-accounts-page').then(
    ({ PortfolioAccountsPage: Component }) => ({ default: Component }),
  ),
);

export function PortfolioWorkspace() {
  const location = useLocation();
  const query = useOwnedPortfolioPositions();
  const synchronization = usePortfolioSynchronization();
  const valuation = usePortfolioValuation();
  const allocation = usePortfolioAllocation();
  const reportingCurrency = useSetPortfolioReportingCurrency();
  const lastConnectionRefresh = useRef<string | undefined>(undefined);
  const accounts = query.data?.accounts ?? [];
  const ibkrAccount = accounts.find((account) =>
    account.provider.startsWith('ibkr-'),
  );
  const connectionQuery = useIbkrConnectionStatus(
    ibkrAccount?.provider ?? '',
    ibkrAccount?.providerAccountId ?? '',
    ibkrAccount !== undefined,
  );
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
    <section aria-labelledby="portfolio-title" className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            All connected brokers
          </p>
          <h1
            className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl"
            id="portfolio-title"
          >
            Your portfolio
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Monitor value, performance, allocation, guidance, and broker data
            from one read-only workspace.
          </p>
        </div>
        <button
          className="button-secondary flex min-h-11 min-w-28 items-center justify-center gap-2 self-start sm:self-auto"
          disabled={
            synchronization.isRequesting ||
            synchronization.status?.state === 'running'
          }
          onClick={() => {
            synchronization.request();
          }}
          type="button"
        >
          <RenderWhen
            condition={
              synchronization.isRequesting ||
              synchronization.status?.state === 'running'
            }
          >
            {() => <LoadingSpinner />}
          </RenderWhen>
          {portfolioRefreshButtonLabel({
            isRequesting: synchronization.isRequesting,
            isRunning: synchronization.status?.state === 'running',
            queuedRetrySeconds: synchronization.queuedRetrySeconds,
          })}
        </button>
      </div>

      <PortfolioStatus
        accounts={accounts}
        isPortfolioError={query.isError || valuation.isError}
        isSynchronizing={
          synchronization.isRequesting ||
          synchronization.status?.state === 'running'
        }
        {...(valuation.isSuccess ? { valuation: valuation.data } : {})}
      />
      <PortfolioNavigation />
      <PortfolioSynchronizationNotice status={synchronization.status} />
      <PortfolioSynchronizationToast
        error={synchronization.error}
        isRequesting={synchronization.isRequesting}
        queuedRetrySeconds={synchronization.queuedRetrySeconds}
        status={synchronization.status}
      />

      <RenderWhen condition={query.isPending}>
        {() => <PortfolioLoadingState />}
      </RenderWhen>
      <RenderWhen condition={query.isError && query.error}>
        {(error) => (
          <PortfolioErrorState
            error={error}
            onRetry={() => void query.refetch()}
          />
        )}
      </RenderWhen>
      <RenderWhen condition={query.isSuccess && accounts.length === 0}>
        {() => (
          <div className="panel p-6 text-muted-foreground" role="status">
            No connected portfolio accounts are available.
          </div>
        )}
      </RenderWhen>
      <RenderWhen condition={query.isSuccess && accounts.length > 0}>
        {() => (
          <PortfolioRouteErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PortfolioRouteLoadingState />}>
              <Routes>
                <Route
                  path="/"
                  element={<Navigate replace to="/portfolio" />}
                />
                <Route
                  path="/portfolio"
                  element={
                    <PortfolioOverviewPage
                      accounts={accounts}
                      {...(allocation.data
                        ? { allocation: allocation.data }
                        : {})}
                      allocationError={allocation.isError}
                      allocationPending={allocation.isPending}
                      reportingCurrencyError={reportingCurrency.isError}
                      reportingCurrencyPending={reportingCurrency.isPending}
                      setReportingCurrency={(currency) =>
                        reportingCurrency.mutate(currency)
                      }
                      valuation={valuation}
                    />
                  }
                />
                <Route
                  path="/portfolio/performance"
                  element={<PortfolioPerformance />}
                />
                <Route
                  path="/portfolio/allocation"
                  element={<PortfolioAllocationPage allocation={allocation} />}
                />
                <Route
                  path="/portfolio/guidance"
                  element={<PortfolioGuidancePage allocation={allocation} />}
                />
                <Route
                  path="/portfolio/insights"
                  element={<PortfolioInsights />}
                />
                <Route
                  path="/portfolio/accounts/*"
                  element={
                    <PortfolioAccountsPage
                      accounts={accounts}
                      connectionQuery={connectionQuery}
                      hasIbkrAccount={ibkrAccount !== undefined}
                    />
                  }
                />
                <Route
                  path="*"
                  element={<Navigate replace to="/portfolio" />}
                />
              </Routes>
            </Suspense>
          </PortfolioRouteErrorBoundary>
        )}
      </RenderWhen>
    </section>
  );
}
