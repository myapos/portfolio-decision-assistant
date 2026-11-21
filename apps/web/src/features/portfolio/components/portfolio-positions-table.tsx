import { PortfolioPositionRow } from '@/features/portfolio/components/portfolio-position-row';
import { PortfolioPositionDetail } from '@/features/portfolio/components/portfolio-position-detail';
import type { PortfolioPositions } from '@/features/portfolio/types/portfolio-types';
import {
  formatPortfolioDate,
  formatPortfolioMoney,
  humanize,
} from '@/features/portfolio/utils/portfolio-formatters';

export function PortfolioPositionsTable({
  positions,
}: {
  readonly positions: PortfolioPositions['positions'];
}) {
  return (
    <>
      <ul className="grid gap-3 md:hidden" aria-label="Current positions">
        {positions.map((position) => {
          const label =
            position.symbol ??
            position.localSymbol ??
            position.providerInstrumentId;
          return (
            <li className="panel p-4" key={position.providerInstrumentId}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-semibold">{label}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {humanize(position.securityType)} · {position.currency}
                  </p>
                </div>
                <p className="text-right font-semibold tabular-nums">
                  {position.marketValue.availability === 'available'
                    ? `${formatPortfolioMoney(position.marketValue.value, position.currency)} ${position.currency}`
                    : 'Value unavailable'}
                </p>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <PortfolioPositionDetail
                  label="Quantity"
                  value={position.quantity}
                />
                <PortfolioPositionDetail
                  label="Current price"
                  value={positionValue(
                    position.currentPrice,
                    position.currency,
                  )}
                />
              </dl>
              <details className="animated-disclosure mt-4 border-t border-border pt-3 text-sm">
                <summary className="min-h-11 cursor-pointer py-2 font-medium">
                  Position details
                </summary>
                <dl className="mt-2 grid gap-3 sm:grid-cols-2">
                  <PortfolioPositionDetail
                    label="Unrealized P&L"
                    value={positionValue(
                      position.unrealizedPnl,
                      position.currency,
                    )}
                  />
                  <PortfolioPositionDetail
                    label="Average cost"
                    value={positionValue(
                      position.averageCost,
                      position.currency,
                    )}
                  />
                  <PortfolioPositionDetail
                    label="Instrument ID"
                    value={position.providerInstrumentId}
                  />
                  <PortfolioPositionDetail
                    label="Retrieved"
                    value={formatPortfolioDate(position.retrievedAt)}
                  />
                </dl>
              </details>
            </li>
          );
        })}
      </ul>
      <div className="panel hidden overflow-hidden md:block">
        <div
          className="overflow-x-auto"
          role="region"
          aria-label="Current positions table"
          tabIndex={0}
        >
          <table className="w-full min-w-260 border-collapse text-left">
            <caption className="sr-only">
              Current positions for the selected broker account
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
                <th className="table-cell text-right" scope="col">
                  Average cost
                </th>
                <th className="table-cell text-right" scope="col">
                  Retrieved
                </th>
              </tr>
            </thead>
            <tbody>
              {positions.map((position) => (
                <PortfolioPositionRow
                  key={position.providerInstrumentId}
                  position={position}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function positionValue(
  value: PortfolioPositions['positions'][number]['marketValue'],
  currency: string,
): string {
  return value.availability === 'available'
    ? `${formatPortfolioMoney(value.value, currency)} ${currency}`
    : `Unavailable: ${humanize(value.reason)}`;
}
