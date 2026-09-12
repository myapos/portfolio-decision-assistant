import { PortfolioPositionRow } from '@/features/portfolio/components/portfolio-position-row';
import type { PortfolioPositions } from '@/features/portfolio/types/portfolio-types';

export function PortfolioPositionsTable({
  positions,
}: {
  readonly positions: PortfolioPositions['positions'];
}) {
  return (
    <div className="panel overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-190 border-collapse text-left">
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
  );
}
