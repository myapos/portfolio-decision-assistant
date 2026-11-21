import type { OwnedPortfolioPositionsAccount } from '@/features/portfolio/types/portfolio-types';
import {
  formatPortfolioDate,
  formatPortfolioMoney,
} from '@/features/portfolio/utils/portfolio-formatters';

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
    <>
      <ul
        className="grid gap-3 md:hidden"
        aria-label="Cash balances by currency"
      >
        {balances.map((balance) => (
          <li className="panel p-4" key={balance.currency}>
            <div className="flex items-start justify-between gap-4">
              <p className="font-semibold">{balance.currency}</p>
              <p className="text-right text-lg font-semibold tabular-nums">
                {formatPortfolioMoney(balance.cash, balance.currency)}
              </p>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Settled cash</dt>
                <dd className="mt-1 font-medium tabular-nums">
                  {balance.settledCash === null
                    ? 'Unavailable'
                    : formatPortfolioMoney(
                        balance.settledCash,
                        balance.currency,
                      )}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Retrieved</dt>
                <dd className="mt-1 font-medium">
                  {formatPortfolioDate(balance.retrievedAt)}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <div
        aria-label="Cash balances table"
        className="panel hidden overflow-x-auto md:block"
        role="region"
        tabIndex={0}
      >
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
              <th className="px-5 py-3 text-right" scope="col">
                Retrieved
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
                    : formatPortfolioMoney(
                        balance.settledCash,
                        balance.currency,
                      )}
                </td>
                <td className="px-5 py-4 text-right text-muted-foreground">
                  {formatPortfolioDate(balance.retrievedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
