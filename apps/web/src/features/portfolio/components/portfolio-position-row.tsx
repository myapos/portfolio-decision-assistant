import { PortfolioValueCell } from '@/features/portfolio/components/portfolio-value-cell';
import type { PortfolioPosition } from '@/features/portfolio/types/portfolio-types';
import { formatPortfolioDate } from '@/features/portfolio/utils/portfolio-formatters';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioPositionRow({
  position,
}: {
  readonly position: PortfolioPosition;
}) {
  const label =
    position.symbol ?? position.localSymbol ?? position.providerInstrumentId;

  return (
    <tr className="border-t border-border first:border-t-0">
      <th className="table-cell font-normal" scope="row">
        <span className="block font-semibold">{label}</span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {position.securityType} · {position.currency}
        </span>
        <RenderWhen condition={label !== position.providerInstrumentId}>
          {() => (
            <span className="mt-1 block text-xs text-muted-foreground">
              ID: {position.providerInstrumentId}
            </span>
          )}
        </RenderWhen>
      </th>
      <td className="table-cell text-right tabular-nums">
        {position.quantity}
      </td>
      <PortfolioValueCell
        currency={position.currency}
        value={position.currentPrice}
      />
      <PortfolioValueCell
        currency={position.currency}
        value={position.marketValue}
      />
      <PortfolioValueCell
        currency={position.currency}
        value={position.unrealizedPnl}
        signed
      />
      <PortfolioValueCell
        currency={position.currency}
        value={position.averageCost}
      />
      <td className="table-cell text-right text-sm text-muted-foreground">
        {formatPortfolioDate(position.retrievedAt)}
      </td>
    </tr>
  );
}
