import type { GetPortfolioAllocation } from '#modules/portfolio/application/get-portfolio-allocation';
import type { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const driftThreshold = ExactDecimal.from('5');
const zero = ExactDecimal.from('0');

export interface PortfolioInsight {
  readonly id: string;
  readonly kind:
    | 'allocation-drift'
    | 'concentration'
    | 'stale-data'
    | 'synchronization-failure';
  readonly severity: 'information' | 'warning';
  readonly title: string;
  readonly explanation: string;
  readonly evidence: readonly string[];
}

export interface PortfolioInsights {
  readonly evaluatedAt: string;
  readonly insights: readonly PortfolioInsight[];
  readonly limitations: readonly string[];
}

/** Evaluates deterministic, read-only insights from current portfolio state. */
export class GetPortfolioInsights {
  constructor(
    private readonly getAllocation: GetPortfolioAllocation,
    private readonly getPositions: GetOwnedPortfolioPositions,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string): Promise<PortfolioInsights> {
    const [allocation, accounts] = await Promise.all([
      this.getAllocation.execute(userId),
      this.getPositions.execute(userId),
    ]);
    const insights: PortfolioInsight[] = [];

    for (const account of accounts) {
      const failedResources = [
        account.freshness.status === 'failed' ? 'positions' : null,
        account.cashFreshness.status === 'failed' ? 'cash balances' : null,
      ].filter((value): value is string => value !== null);
      if (failedResources.length > 0) {
        insights.push({
          id: `synchronization-failure:${account.provider}:${account.providerAccountId}`,
          kind: 'synchronization-failure',
          severity: 'warning',
          title: 'Account synchronization needs attention',
          explanation:
            'The latest synchronization failed for part of this account. Previously valid data is preserved when available.',
          evidence: [
            `Account ${account.providerAccountId} at ${account.provider}`,
            `Failed resources: ${failedResources.join(', ')}`,
          ],
        });
      }
    }

    if (allocation.status === 'available') {
      for (const category of allocation.categories) {
        if (magnitudeAtLeast(category.driftPercentage, driftThreshold)) {
          insights.push({
            id: `allocation-drift:${category.assetClass}`,
            kind: 'allocation-drift',
            severity: 'warning',
            title: `${category.assetClass} allocation is outside its target range`,
            explanation:
              'Current allocation differs from the configured target by at least 5 percentage points.',
            evidence: [
              `Current: ${category.currentPercentage.toString()}%`,
              `Target: ${category.targetPercentage.toString()}%`,
              `Drift: ${category.driftPercentage.toString()} percentage points`,
              'Threshold: 5 percentage points',
            ],
          });
        }
        if (category.concentrated) {
          insights.push({
            id: `concentration:${category.assetClass}`,
            kind: 'concentration',
            severity: 'information',
            title: `${category.assetClass} is a concentrated allocation`,
            explanation:
              'This asset class represents at least half of the current portfolio value.',
            evidence: [
              `Current: ${category.currentPercentage.toString()}%`,
              'Threshold: 50%',
            ],
          });
        }
      }
      if (allocation.warnings.includes('stale-valuation')) {
        insights.push({
          id: 'stale-data:portfolio-valuation',
          kind: 'stale-data',
          severity: 'warning',
          title: 'Portfolio valuation uses stale data',
          explanation:
            'At least one position or cash input is older than the current valuation freshness policy.',
          evidence: [
            `Valuation calculated at ${allocation.valuationCalculatedAt}`,
          ],
        });
      }
    }

    return {
      evaluatedAt: this.now().toISOString(),
      insights: insights.sort((left, right) => left.id.localeCompare(right.id)),
      limitations: [
        'Rules use current normalized portfolio state and configured allocation targets.',
        'Insights are informational and do not place or prepare broker orders.',
        'No notification delivery or acknowledgement state is recorded.',
      ],
    };
  }
}

function magnitudeAtLeast(value: ExactDecimal, threshold: ExactDecimal) {
  return value.isNegative()
    ? zero.subtract(value).isGreaterThanOrEqualTo(threshold)
    : value.isGreaterThanOrEqualTo(threshold);
}
