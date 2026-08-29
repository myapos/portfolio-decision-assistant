import type { PortfolioAccountAccess } from '#modules/portfolio/application/ports/portfolio-account-access';

export class InMemoryPortfolioAccountAccess implements PortfolioAccountAccess {
  readonly #accountOwners = new Map<string, string>();

  grant(userId: string, provider: string, providerAccountId: string): void {
    this.#accountOwners.set(accountKey(provider, providerAccountId), userId);
  }

  canRead(userId: string, provider: string, providerAccountId: string) {
    return Promise.resolve(
      this.#accountOwners.get(accountKey(provider, providerAccountId)) ===
        userId,
    );
  }
}

function accountKey(provider: string, providerAccountId: string): string {
  return `${provider}:${providerAccountId}`;
}
