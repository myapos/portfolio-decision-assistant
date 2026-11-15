import { createHash } from 'node:crypto';

import type { GetOwnedPortfolioOverview } from '#modules/portfolio/application/get-owned-portfolio-overview';
import type { PortfolioHistoryRepository } from '#modules/portfolio/application/ports/portfolio-history-repository';

export type CaptureSnapshotResult =
  | { readonly status: 'captured'; readonly snapshotId: string }
  | {
      readonly status: 'skipped';
      readonly reasons: readonly string[];
    };

export class CapturePortfolioSnapshot {
  constructor(
    private readonly overview: GetOwnedPortfolioOverview,
    private readonly history: PortfolioHistoryRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string): Promise<CaptureSnapshotResult> {
    const { valuation } = await this.overview.execute(userId);
    if (valuation.total.availability === 'unavailable') {
      return { status: 'skipped', reasons: valuation.total.reasons };
    }
    if (valuation.total.warnings.length > 0) {
      return { status: 'skipped', reasons: valuation.total.warnings };
    }
    const total = valuation.total;
    if (total.earliestInputAt === null || total.latestInputAt === null) {
      return { status: 'skipped', reasons: ['valuation-inputs-unavailable'] };
    }
    const capturedAt = this.now().toISOString();
    const exchangeRates = [...total.exchangeRates].sort((left, right) =>
      `${left.fromCurrency}:${left.toCurrency}:${left.observedOn}:${left.source}`.localeCompare(
        `${right.fromCurrency}:${right.toCurrency}:${right.observedOn}:${right.source}`,
      ),
    );
    const input = {
      value: total.value.toString(),
      currency: total.currency.toString(),
      earliestInputAt: total.earliestInputAt,
      latestInputAt: total.latestInputAt,
      exchangeRates: exchangeRates.map((rate) => ({
        fromCurrency: rate.fromCurrency.toString(),
        toCurrency: rate.toCurrency.toString(),
        rate: rate.rate.toString(),
        observedOn: rate.observedOn,
        source: rate.source,
      })),
    };
    const snapshot = await this.history.appendSnapshot({
      userId,
      capturedAt,
      valuationAt: total.calculatedAt,
      value: total.value,
      currency: total.currency,
      earliestInputAt: total.earliestInputAt,
      latestInputAt: total.latestInputAt,
      exchangeRates,
      inputFingerprint: createHash('sha256')
        .update(JSON.stringify(input))
        .digest('hex'),
    });
    return { status: 'captured', snapshotId: snapshot.id };
  }
}
