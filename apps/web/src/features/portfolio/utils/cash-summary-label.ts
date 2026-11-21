import { formatPortfolioMoney } from '@/features/portfolio/utils/portfolio-formatters';

export function cashSummaryLabel(
  cashSubtotal:
    | {
        readonly availability: 'available';
        readonly value: string;
        readonly currency: string;
      }
    | { readonly availability: 'unavailable' },
): string {
  return cashSubtotal.availability === 'available'
    ? `${formatPortfolioMoney(cashSubtotal.value, cashSubtotal.currency)} ${cashSubtotal.currency} cash`
    : 'Cash unavailable';
}
