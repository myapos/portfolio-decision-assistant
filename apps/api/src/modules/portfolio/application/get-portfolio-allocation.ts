import type { GetOwnedPortfolioOverview } from '#modules/portfolio/application/get-owned-portfolio-overview';
import type { PortfolioAllocationPlanRepository } from '#modules/portfolio/application/ports/portfolio-allocation-plan-repository';
import { portfolioInstrumentKey } from '#modules/portfolio/application/portfolio-instrument-key';
import type {
  EffectiveAllocationAssetClass,
  InstrumentAllocationAssetClass,
  PortfolioAllocationTarget,
} from '#modules/portfolio/domain/portfolio-allocation';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type {
  AppliedExchangeRate,
  PortfolioValuationUnavailableReason,
} from '#modules/portfolio/domain/portfolio-valuation';
import { ExactDecimal } from '#shared/domain/exact-decimal';

const percentageScale = 4;
const percentageMultiplier = ExactDecimal.from('100');
const concentrationThreshold = ExactDecimal.from('50');

export interface InstrumentAllocationClassification {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly providerInstrumentId: string;
  readonly symbol?: string;
  readonly canonicalAssetClass: InstrumentAllocationAssetClass | null;
  readonly effectiveAssetClass: EffectiveAllocationAssetClass;
  readonly source: 'canonical' | 'user-override' | 'unclassified';
}

export type PortfolioAllocation =
  | {
      readonly status: 'unconfigured';
      readonly classifications: readonly InstrumentAllocationClassification[];
    }
  | {
      readonly status: 'unavailable';
      readonly targets: readonly PortfolioAllocationTarget[];
      readonly classifications: readonly InstrumentAllocationClassification[];
      readonly reasons: readonly (
        PortfolioValuationUnavailableReason | 'non-positive-total'
      )[];
    }
  | {
      readonly status: 'available';
      readonly currency: string;
      readonly totalValue: ExactDecimal;
      readonly valuationCalculatedAt: string;
      readonly categories: readonly {
        readonly assetClass: EffectiveAllocationAssetClass;
        readonly currentValue: ExactDecimal;
        readonly currentPercentage: ExactDecimal;
        readonly targetPercentage: ExactDecimal;
        readonly driftPercentage: ExactDecimal;
        readonly concentrated: boolean;
      }[];
      readonly classifications: readonly InstrumentAllocationClassification[];
      readonly warnings: readonly (
        | 'missing-classification'
        | 'stale-valuation'
        | 'mixed-observation-times'
        | 'concentration'
      )[];
    };

export class GetPortfolioAllocation {
  constructor(
    private readonly getOverview: GetOwnedPortfolioOverview,
    private readonly plans: PortfolioAllocationPlanRepository,
  ) {}

  async execute(userId: string): Promise<PortfolioAllocation> {
    const [overview, plan] = await Promise.all([
      this.getOverview.execute(userId),
      this.plans.get(userId),
    ]);
    const overrideByInstrument = new Map(
      plan.overrides.map((override) => [
        portfolioInstrumentKey(override),
        override.assetClass,
      ]),
    );
    const classifications = overview.accounts.flatMap((account) =>
      account.positions.map((position) =>
        classifyPosition(position, overrideByInstrument),
      ),
    );
    const classificationByInstrument = new Map(
      classifications.map((classification) => [
        portfolioInstrumentKey(classification),
        classification,
      ]),
    );
    if (plan.targets.length === 0) {
      return { status: 'unconfigured', classifications };
    }
    if (overview.valuation.total.availability === 'unavailable') {
      return {
        status: 'unavailable',
        targets: plan.targets,
        classifications,
        reasons: overview.valuation.total.reasons,
      };
    }
    if (!overview.valuation.total.value.isPositive()) {
      return {
        status: 'unavailable',
        targets: plan.targets,
        classifications,
        reasons: ['non-positive-total'],
      };
    }

    const total = overview.valuation.total;
    const rates = total.exchangeRates;
    const amounts = new Map<EffectiveAllocationAssetClass, ExactDecimal>();
    for (const account of overview.accounts) {
      for (const position of account.positions) {
        if (position.marketValue.availability === 'unavailable') continue;
        const classification = classificationByInstrument.get(
          portfolioInstrumentKey(position),
        );
        if (classification === undefined) {
          throw new Error('Position classification is unavailable');
        }
        addAmount(
          amounts,
          classification.effectiveAssetClass,
          convert(
            position.marketValue.value,
            position.currency.toString(),
            total.currency.toString(),
            rates,
          ),
        );
      }
      for (const balance of account.cashBalances) {
        addAmount(
          amounts,
          'cash',
          convert(
            balance.cash,
            balance.currency.toString(),
            total.currency.toString(),
            rates,
          ),
        );
      }
    }

    const targetByClass = new Map(
      plan.targets.map((target) => [
        target.assetClass,
        target.targetPercentage,
      ]),
    );
    const classes = new Set<EffectiveAllocationAssetClass>([
      ...amounts.keys(),
      ...plan.targets.map(({ assetClass }) => assetClass),
    ]);
    const categories = [...classes].sort().map((assetClass) => {
      const currentValue = amounts.get(assetClass) ?? ExactDecimal.from('0');
      const currentPercentage = currentValue
        .multiply(percentageMultiplier)
        .divide(total.value, percentageScale);
      const targetPercentage =
        assetClass === 'unclassified'
          ? ExactDecimal.from('0')
          : (targetByClass.get(assetClass) ?? ExactDecimal.from('0'));
      return {
        assetClass,
        currentValue,
        currentPercentage,
        targetPercentage,
        driftPercentage: currentPercentage.subtract(targetPercentage),
        concentrated: currentPercentage.isGreaterThanOrEqualTo(
          concentrationThreshold,
        ),
      };
    });
    const warnings = new Set<
      | 'missing-classification'
      | 'stale-valuation'
      | 'mixed-observation-times'
      | 'concentration'
    >();
    if (classifications.some(({ source }) => source === 'unclassified')) {
      warnings.add('missing-classification');
    }
    if (
      total.warnings.some(
        (warning) =>
          warning === 'stale-position-data' || warning === 'stale-cash-data',
      )
    ) {
      warnings.add('stale-valuation');
    }
    if (total.warnings.includes('mixed-observation-times')) {
      warnings.add('mixed-observation-times');
    }
    if (categories.some(({ concentrated }) => concentrated)) {
      warnings.add('concentration');
    }
    return {
      status: 'available',
      currency: total.currency.toString(),
      totalValue: total.value,
      valuationCalculatedAt: total.calculatedAt,
      categories,
      classifications,
      warnings: [...warnings],
    };
  }
}

function classifyPosition(
  position: PortfolioPosition,
  overrides: ReadonlyMap<string, InstrumentAllocationAssetClass>,
): InstrumentAllocationClassification {
  const canonicalAssetClass = canonicalAssetClassOf(position);
  const override = overrides.get(portfolioInstrumentKey(position));
  return {
    provider: position.provider,
    providerAccountId: position.providerAccountId,
    providerInstrumentId: position.providerInstrumentId,
    ...(position.symbol === undefined ? {} : { symbol: position.symbol }),
    canonicalAssetClass,
    effectiveAssetClass:
      override ?? canonicalAssetClass ?? ('unclassified' as const),
    source:
      override !== undefined
        ? 'user-override'
        : canonicalAssetClass === null
          ? 'unclassified'
          : 'canonical',
  };
}

function canonicalAssetClassOf(
  position: PortfolioPosition,
): InstrumentAllocationAssetClass | null {
  return position.securityType === 'unknown' || position.securityType === 'cash'
    ? null
    : position.securityType;
}

function convert(
  value: ExactDecimal,
  fromCurrency: string,
  toCurrency: string,
  rates: readonly AppliedExchangeRate[],
): ExactDecimal {
  if (fromCurrency === toCurrency) return value;
  const rate = rates.find(
    (candidate) =>
      candidate.fromCurrency.toString() === fromCurrency &&
      candidate.toCurrency.toString() === toCurrency,
  );
  if (rate === undefined) {
    throw new Error('Available valuation is missing an applied exchange rate');
  }
  return value.multiply(rate.rate);
}

function addAmount(
  amounts: Map<EffectiveAllocationAssetClass, ExactDecimal>,
  assetClass: EffectiveAllocationAssetClass,
  value: ExactDecimal,
): void {
  amounts.set(
    assetClass,
    (amounts.get(assetClass) ?? ExactDecimal.from('0')).add(value),
  );
}
