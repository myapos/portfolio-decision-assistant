import type { PortfolioAccountOwnership } from '#modules/portfolio/application/ports/portfolio-account-ownership';
import type { PortfolioRepository } from '#modules/portfolio/application/ports/portfolio-repository';
import type { PortfolioPosition } from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';
import type { PortfolioCashBalance } from '#modules/portfolio/domain/portfolio-cash-balance';

export interface OwnedPortfolioPositionsAccount {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly positions: readonly PortfolioPosition[];
  readonly freshness: PositionsFreshness;
  readonly cashBalances: readonly PortfolioCashBalance[];
  readonly cashFreshness: PositionsFreshness;
  readonly cashProvider: string;
}

export interface GetOwnedPortfolioPositionsOptions {
  readonly isProviderVisible?: (provider: string) => boolean;
  readonly equivalentProviderPrecedence?: readonly (readonly string[])[];
}

const minimumEquivalentAccountsToCollapse = 2;

export class GetOwnedPortfolioPositions {
  readonly #isProviderVisible: (provider: string) => boolean;
  readonly #equivalentProviderPrecedence: readonly (readonly string[])[];

  constructor(
    private readonly portfolioRepository: PortfolioRepository,
    private readonly portfolioAccountOwnership: PortfolioAccountOwnership,
    options: GetOwnedPortfolioPositionsOptions = {},
  ) {
    this.#isProviderVisible = options.isProviderVisible ?? (() => true);
    this.#equivalentProviderPrecedence =
      options.equivalentProviderPrecedence ?? [];
  }

  async execute(
    userId: string,
  ): Promise<readonly OwnedPortfolioPositionsAccount[]> {
    const accounts = (
      await this.portfolioAccountOwnership.listOwnedAccounts(userId)
    ).filter(({ provider }) => this.#isProviderVisible(provider));
    const states = await Promise.all(
      accounts.map(async ({ provider, providerAccountId }) => {
        const [positions, cash] = await Promise.all([
          this.portfolioRepository.getPositionsState(
            provider,
            providerAccountId,
          ),
          this.portfolioRepository.getCashBalancesState(
            provider,
            providerAccountId,
          ),
        ]);
        return {
          provider,
          providerAccountId,
          ...positions,
          cashBalances: cash.balances,
          cashFreshness: cash.freshness,
          cashProvider: provider,
        };
      }),
    );
    return collapseEquivalentAccounts(
      states,
      this.#equivalentProviderPrecedence,
    );
  }
}

function collapseEquivalentAccounts(
  accounts: readonly OwnedPortfolioPositionsAccount[],
  precedenceGroups: readonly (readonly string[])[],
): readonly OwnedPortfolioPositionsAccount[] {
  let result = [...accounts];
  for (const precedence of precedenceGroups) {
    const providerSet = new Set(precedence);
    const accountIds = new Set(
      result
        .filter(({ provider }) => providerSet.has(provider))
        .map(({ providerAccountId }) => providerAccountId),
    );
    for (const providerAccountId of accountIds) {
      const candidates = precedence.flatMap((provider) =>
        result.filter(
          (account) =>
            account.provider === provider &&
            account.providerAccountId === providerAccountId,
        ),
      );
      if (candidates.length < minimumEquivalentAccountsToCollapse) continue;

      const selected = selectPreferredAccount(candidates);
      const insertionIndex = Math.min(
        ...candidates.map((candidate) => result.indexOf(candidate)),
      );
      result = result.filter((account) => !candidates.includes(account));
      result.splice(insertionIndex, 0, selected);
    }
  }
  return result;
}

function selectPreferredAccount(
  candidates: readonly OwnedPortfolioPositionsAccount[],
): OwnedPortfolioPositionsAccount {
  const selected = selectByFreshness(candidates, ({ freshness }) => freshness);
  const cashSource = selectByFreshness(
    candidates,
    ({ cashFreshness }) => cashFreshness,
  );
  return {
    ...selected,
    cashBalances: cashSource.cashBalances,
    cashFreshness: cashSource.cashFreshness,
    cashProvider: cashSource.cashProvider,
  };
}

function selectByFreshness(
  candidates: readonly OwnedPortfolioPositionsAccount[],
  freshnessOf: (account: OwnedPortfolioPositionsAccount) => PositionsFreshness,
): OwnedPortfolioPositionsAccount {
  const current = candidates.filter(
    (account) => freshnessOf(account).status === 'current',
  );
  if (current.length > 0) return mostRecentlyObserved(current, freshnessOf);

  const previouslySuccessful = candidates.filter((account) => {
    const freshness = freshnessOf(account);
    return freshness.status === 'failed' && freshness.lastSuccessfulAt !== null;
  });
  if (previouslySuccessful.length > 0) {
    return mostRecentlyObserved(previouslySuccessful, freshnessOf);
  }
  return candidates[0]!;
}

function mostRecentlyObserved(
  candidates: readonly OwnedPortfolioPositionsAccount[],
  freshnessOf: (account: OwnedPortfolioPositionsAccount) => PositionsFreshness,
): OwnedPortfolioPositionsAccount {
  return candidates
    .slice(1)
    .reduce(
      (selected, candidate) =>
        effectiveTimestamp(freshnessOf(candidate)) >
        effectiveTimestamp(freshnessOf(selected))
          ? candidate
          : selected,
      candidates[0]!,
    );
}

function effectiveTimestamp(freshness: PositionsFreshness): number {
  if (freshness.status === 'never-synchronized')
    return Number.NEGATIVE_INFINITY;
  if (freshness.providerObservedAt !== null) {
    return Date.parse(freshness.providerObservedAt);
  }
  if (freshness.asOfDate !== null) return Date.parse(freshness.asOfDate);
  return freshness.lastSuccessfulAt === null
    ? Number.NEGATIVE_INFINITY
    : Date.parse(freshness.lastSuccessfulAt);
}
