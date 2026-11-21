import type { PortfolioValuation } from '@/features/portfolio/types/portfolio-types';
import { formatPortfolioMoney } from '@/features/portfolio/utils/portfolio-formatters';

export function PortfolioValuationBreakdown({
  label,
  amount,
}: {
  readonly label: string;
  readonly amount: PortfolioValuation['positionSubtotal'];
}) {
  return (
    <div className="rounded-md border border-border p-3">
      <p className="text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold tabular-nums">
        {amount.availability === 'available'
          ? `${formatPortfolioMoney(amount.value, amount.currency)} ${amount.currency}`
          : 'Unavailable'}
      </p>
    </div>
  );
}
