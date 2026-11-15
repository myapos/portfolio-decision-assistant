import type { PortfolioHistoryRepository } from '#modules/portfolio/application/ports/portfolio-history-repository';
import type { PortfolioSnapshot } from '#modules/portfolio/domain/portfolio-history';
import { ExactDecimal } from '#shared/domain/exact-decimal';

export type PortfolioPerformance =
  | { readonly status: 'unavailable'; readonly reasons: readonly string[] }
  | {
      readonly status: 'available';
      readonly methodology: 'modified-dietz';
      readonly from: string;
      readonly to: string;
      readonly currency: string;
      readonly beginningValue: ExactDecimal;
      readonly endingValue: ExactDecimal;
      readonly netExternalCashFlow: ExactDecimal;
      readonly returnRate: ExactDecimal;
      readonly externalFlowCount: number;
      readonly limitations: readonly string[];
    };

/**
 * Calculates a non-annualized Modified Dietz return between the latest two
 * comparable portfolio snapshots.
 *
 * Modified Dietz estimates the return for a period while adjusting for the
 * amount and timing of external cash flows:
 *
 * `return = (ending value - beginning value - net external cash flow) /
 * (beginning value + time-weighted external cash flow)`
 *
 * Deposits are positive external flows and withdrawals are negative. Each flow
 * is weighted by the fraction of the snapshot period remaining after it
 * occurred. Trades, dividends, and fees are internal portfolio effects, so
 * they affect the snapshot values rather than the external-flow adjustment.
 *
 * The result is calculated on demand and is not stored in either snapshot. It
 * is unavailable when the snapshot pair or transaction history cannot support
 * a coherent calculation, including currency mismatches and a zero
 * denominator.
 */
export class GetPortfolioPerformance {
  constructor(private readonly history: PortfolioHistoryRepository) {}

  async execute(userId: string): Promise<PortfolioPerformance> {
    const snapshots = await this.history.listSnapshots(userId);
    if (snapshots.length < 2) {
      return { status: 'unavailable', reasons: ['insufficient-snapshots'] };
    }
    const sorted = [...snapshots].sort(
      (a, b) => Date.parse(a.valuationAt) - Date.parse(b.valuationAt),
    );
    const beginning = sorted.at(-2)!;
    const ending = sorted.at(-1)!;
    if (
      !(await this.history.hasCompleteTransactionHistory(
        userId,
        ending.latestInputAt ?? ending.valuationAt,
      ))
    ) {
      return {
        status: 'unavailable',
        reasons: ['transaction-history-unavailable'],
      };
    }
    if (!beginning.currency.equals(ending.currency)) {
      return { status: 'unavailable', reasons: ['reporting-currency-changed'] };
    }
    const flows = (
      await this.history.getTransactions(
        userId,
        beginning.valuationAt,
        ending.valuationAt,
      )
    ).filter(({ type }) => type === 'deposit' || type === 'withdrawal');
    if (flows.some((flow) => !flow.currency.equals(beginning.currency))) {
      return { status: 'unavailable', reasons: ['historical-fx-unavailable'] };
    }
    const startMs = Date.parse(beginning.valuationAt);
    const endMs = Date.parse(ending.valuationAt);
    const duration = endMs - startMs;
    if (duration <= 0) {
      return { status: 'unavailable', reasons: ['invalid-snapshot-period'] };
    }
    let netFlow = ExactDecimal.from('0');
    let weightedFlow = ExactDecimal.from('0');
    for (const flow of flows) {
      const effectiveMs = Date.parse(flow.effectiveAt);
      const weight = ExactDecimal.from(String(endMs - effectiveMs)).divide(
        ExactDecimal.from(String(duration)),
        18,
      );
      netFlow = netFlow.add(flow.amount);
      weightedFlow = weightedFlow.add(flow.amount.multiply(weight));
    }
    const denominator = beginning.value.add(weightedFlow);
    if (denominator.isZero()) {
      return { status: 'unavailable', reasons: ['zero-denominator'] };
    }
    const returnRate = ending.value
      .subtract(beginning.value)
      .subtract(netFlow)
      .divide(denominator, 18);
    return performance(beginning, ending, netFlow, returnRate, flows.length);
  }
}

function performance(
  beginning: PortfolioSnapshot,
  ending: PortfolioSnapshot,
  netExternalCashFlow: ExactDecimal,
  returnRate: ExactDecimal,
  externalFlowCount: number,
): PortfolioPerformance {
  return {
    status: 'available',
    methodology: 'modified-dietz',
    from: beginning.valuationAt,
    to: ending.valuationAt,
    currency: beginning.currency.toString(),
    beginningValue: beginning.value,
    endingValue: ending.value,
    netExternalCashFlow,
    returnRate,
    externalFlowCount,
    limitations: [
      'Estimated from period-end values and time-weighted external cash flows.',
      'Not annualized and not a time-weighted or internal rate of return.',
      'Trades, dividends, interest, and fees are treated as internal portfolio effects.',
      'Provider activities reported with date-only precision are weighted at midday UTC.',
    ],
  };
}
