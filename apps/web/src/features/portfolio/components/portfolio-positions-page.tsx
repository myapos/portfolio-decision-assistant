import { IbkrConnectionStatus } from '@/features/broker-connections/components/ibkr-connection-status';
import { getBrokerConnectionErrorKind } from '@/features/broker-connections/queries/broker-connection-request-error';
import { useIbkrConnectionStatus } from '@/features/broker-connections/queries/use-ibkr-connection-status';
import { PortfolioErrorState } from '@/features/portfolio/components/portfolio-error-state';
import { PortfolioLoadingState } from '@/features/portfolio/components/portfolio-loading-state';
import { PortfolioPositionsContent } from '@/features/portfolio/components/portfolio-positions-content';
import { usePortfolioPositions } from '@/features/portfolio/queries/use-portfolio-positions';
import { humanize } from '@/features/portfolio/utils/portfolio-formatters';
import { RenderWhen } from '@/shared/components/render-when';

interface PortfolioPositionsPageProps {
  readonly connectionProvider?: 'ibkr';
  readonly provider: string;
  readonly providerAccountId: string;
}

export function PortfolioPositionsPage({
  connectionProvider,
  provider,
  providerAccountId,
}: PortfolioPositionsPageProps) {
  const query = usePortfolioPositions(provider, providerAccountId);
  const hasIbkrConnection = connectionProvider === 'ibkr';
  const connectionQuery = useIbkrConnectionStatus(
    provider,
    providerAccountId,
    hasIbkrConnection,
  );

  return (
    <section aria-labelledby="positions-title" className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-muted-foreground">
            {humanize(provider)} broker · {providerAccountId}
          </p>
          <h1
            id="positions-title"
            className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            Portfolio positions
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Broker-normalized holdings with explicit freshness and data
            provenance.
          </p>
        </div>
        <button
          className="button-secondary self-start sm:self-auto"
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
            if (hasIbkrConnection) void connectionQuery.refetch();
          }}
          type="button"
        >
          {query.isFetching && !query.isPending ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <RenderWhen condition={query.isPending}>
        {() => <PortfolioLoadingState />}
      </RenderWhen>
      <RenderWhen condition={hasIbkrConnection}>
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
      <RenderWhen condition={query.isSuccess && query.data}>
        {(data) => <PortfolioPositionsContent data={data} />}
      </RenderWhen>
    </section>
  );
}
