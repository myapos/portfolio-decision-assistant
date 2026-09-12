import { PortfolioValueCell } from '@/features/portfolio/components/portfolio-value-cell';
import type { PortfolioPosition } from '@/features/portfolio/types/portfolio-types';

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
    </tr>
  );
}
