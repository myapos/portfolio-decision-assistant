import type { OwnedPortfolioPositionsAccount } from '@/features/portfolio/types/portfolio-types';
import { formatPortfolioMoney } from '@/features/portfolio/utils/portfolio-formatters';

export function PortfolioCashBalances({
  balances,
}: {
  readonly balances: OwnedPortfolioPositionsAccount['cashBalances'];
}) {
  if (balances.length === 0) {
    return (
      <div className="panel p-5 text-sm text-muted-foreground" role="status">
        No cash balances are available for this account.
      </div>
    );
  }
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Cash balances by currency</caption>
        <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-5 py-3" scope="col">
              Currency
            </th>
            <th className="px-5 py-3 text-right" scope="col">
              Cash balance
            </th>
            <th className="px-5 py-3 text-right" scope="col">
              Settled cash
            </th>
          </tr>
        </thead>
        <tbody>
          {balances.map((balance) => (
            <tr className="border-t border-border" key={balance.currency}>
              <th className="px-5 py-4 font-semibold" scope="row">
                {balance.currency}
              </th>
              <td className="px-5 py-4 text-right tabular-nums">
                {formatPortfolioMoney(balance.cash, balance.currency)}
              </td>
              <td className="px-5 py-4 text-right tabular-nums text-muted-foreground">
                {balance.settledCash === null
                  ? 'Unavailable'
                  : formatPortfolioMoney(balance.settledCash, balance.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
