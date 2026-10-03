import type { PortfolioValue } from '@/features/portfolio/types/portfolio-types';
import {
  formatPortfolioMoney,
  humanize,
} from '@/features/portfolio/utils/portfolio-formatters';

export function PortfolioValueCell({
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

  const negative = signed && value.value.startsWith('-');
  return (
    <td className="table-cell text-right tabular-nums">
      <span className={negative ? 'text-danger' : undefined}>
        {formatPortfolioMoney(value.value, currency)}{' '}
        <span className="text-xs text-muted-foreground">{currency}</span>
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {humanize(value.provenance)}
      </span>
    </td>
  );
}
