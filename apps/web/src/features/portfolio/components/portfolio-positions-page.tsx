import type { z } from 'zod';

import { usePortfolioPositions } from '@/features/portfolio/queries/use-portfolio-positions';
import { GetPortfolioPositionsResponse } from '@/generated/api/portfolio-schemas.zod';

interface PortfolioPositionsPageProps {
  readonly provider: string;
  readonly providerAccountId: string;
}

type PortfolioPositions = z.output<typeof GetPortfolioPositionsResponse>;
type Position = PortfolioPositions['positions'][number];
type PortfolioValue = Position['marketValue'];

export function PortfolioPositionsPage({
  provider,
  providerAccountId,
}: PortfolioPositionsPageProps) {
  const query = usePortfolioPositions(provider, providerAccountId);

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
          onClick={() => void query.refetch()}
          type="button"
        >
          {query.isFetching && !query.isPending ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {query.isPending ? <LoadingState /> : null}
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : null}
      {query.isSuccess ? <PositionsContent data={query.data} /> : null}
    </section>
  );
}

export function PositionsContent({
  data,
}: {
  readonly data: PortfolioPositions;
}) {
  return (
    <div className="space-y-5">
      <FreshnessNotice freshness={data.freshness} />
      {data.positions.length === 0 ? (
        <div className="panel py-14 text-center">
          <h2 className="text-lg font-semibold">No positions yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Synchronize this broker account to populate its current positions.
          </p>
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <caption className="sr-only">
                Current positions for the selected mock broker account
              </caption>
              <thead className="bg-subtle text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="table-cell" scope="col">
                    Instrument
                  </th>
                  <th className="table-cell text-right" scope="col">
                    Quantity
                  </th>
                  <th className="table-cell text-right" scope="col">
                    Price
                  </th>
                  <th className="table-cell text-right" scope="col">
                    Market value
                  </th>
                  <th className="table-cell text-right" scope="col">
                    Unrealized P&amp;L
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.positions.map((position) => (
                  <PositionRow
                    key={position.providerInstrumentId}
                    position={position}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PositionRow({ position }: { readonly position: Position }) {
  const label =
    position.symbol ?? position.localSymbol ?? position.providerInstrumentId;

  return (
    <tr className="border-t border-border first:border-t-0">
      <th className="table-cell font-normal" scope="row">
        <span className="block font-semibold">{label}</span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {position.securityType} · {position.currency}
        </span>
      </th>
      <td className="table-cell text-right tabular-nums">
        {position.quantity}
      </td>
      <ValueCell currency={position.currency} value={position.currentPrice} />
      <ValueCell currency={position.currency} value={position.marketValue} />
      <ValueCell
        currency={position.currency}
        value={position.unrealizedPnl}
        signed
      />
    </tr>
  );
}

function ValueCell({
  currency,
  signed = false,
  value,
}: {
  readonly currency: string;
  readonly signed?: boolean;
  readonly value: PortfolioValue;
}) {
  if (value.availability === 'unavailable') {
    return (
      <td className="table-cell text-right text-muted-foreground">
        <span aria-label={`Unavailable: ${humanize(value.reason)}`}>—</span>
        <span className="mt-1 block text-xs">{humanize(value.reason)}</span>
      </td>
    );
  }

  const sign =
    signed && value.value.startsWith('-')
      ? 'negative'
      : signed
        ? 'non-negative'
        : undefined;

  return (
    <td className="table-cell text-right tabular-nums">
      <span className={sign === 'negative' ? 'text-danger' : undefined}>
        {value.value}{' '}
        <span className="text-xs text-muted-foreground">{currency}</span>
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {humanize(value.provenance)}
      </span>
    </td>
  );
}

function FreshnessNotice({
  freshness,
}: {
  readonly freshness: PortfolioPositions['freshness'];
}) {
  if (freshness.status === 'current') {
    return (
      <div className="status status-current" role="status">
        <span aria-hidden="true">✓</span>
        Current · last synchronized{' '}
        <time dateTime={freshness.lastSuccessfulAt}>
          {formatDate(freshness.lastSuccessfulAt)}
        </time>
      </div>
    );
  }

  if (freshness.status === 'failed') {
    return (
      <div className="status status-warning" role="status">
        <span aria-hidden="true">!</span>
        Refresh failed
        {freshness.lastSuccessfulAt
          ? `; showing data from ${formatDate(freshness.lastSuccessfulAt)}`
          : '; no successful data is available'}
        .
      </div>
    );
  }

  return (
    <div className="status status-neutral" role="status">
      <span aria-hidden="true">○</span>
      This account has never been synchronized.
    </div>
  );
}

export function LoadingState() {
  return (
    <div className="panel py-14 text-center" role="status">
      Loading portfolio positions…
    </div>
  );
}

export function ErrorState({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div className="panel border-danger/40 py-12 text-center" role="alert">
      <h2 className="text-lg font-semibold">Positions could not be loaded</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Check that the local API is running, then try again.
      </p>
      <button className="button-primary mt-5" onClick={onRetry} type="button">
        Try again
      </button>
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function humanize(value: string) {
  return value.replaceAll('-', ' ');
}
