import type {
  BrokerAdapter,
  TransactionCapability,
} from '#modules/brokers/public';
import { BrokerIntegrationError } from '#modules/brokers/public';
import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import type { IbkrFlexBrokerFactory } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-broker-factory';
import type {
  PortfolioAccountOwnership,
  PortfolioHistoryRepository,
  PortfolioRepository,
} from '#modules/portfolio/public';
import {
  SynchronizePortfolioPositions,
  SynchronizePortfolioTransactions,
} from '#modules/portfolio/public';

const provider = 'ibkr-flex';

export interface OwnedIbkrFlexSynchronizationSummary {
  readonly ownerCount: number;
  readonly synchronizedAccountCount: number;
  readonly failedOwnerCount: number;
}

export interface SynchronizeOwnedIbkrFlexPortfoliosDependencies {
  readonly credentialVault: IbkrFlexCredentialVault;
  readonly brokerFactory: Pick<IbkrFlexBrokerFactory, 'forUser'>;
  readonly portfolioRepository: PortfolioRepository;
  readonly portfolioHistory: PortfolioHistoryRepository;
  readonly portfolioAccountOwnership: PortfolioAccountOwnership;
  readonly maxAttempts?: number;
  readonly retryDelayMs?: number;
  readonly wait?: (milliseconds: number) => Promise<void>;
}

export class SynchronizeOwnedIbkrFlexPortfolios {
  readonly #dependencies: Required<
    Omit<
      SynchronizeOwnedIbkrFlexPortfoliosDependencies,
      | 'credentialVault'
      | 'brokerFactory'
      | 'portfolioRepository'
      | 'portfolioHistory'
      | 'portfolioAccountOwnership'
    >
  > &
    Pick<
      SynchronizeOwnedIbkrFlexPortfoliosDependencies,
      | 'credentialVault'
      | 'brokerFactory'
      | 'portfolioRepository'
      | 'portfolioHistory'
      | 'portfolioAccountOwnership'
    >;

  constructor(dependencies: SynchronizeOwnedIbkrFlexPortfoliosDependencies) {
    const maxAttempts = dependencies.maxAttempts ?? 3;
    const retryDelayMs = dependencies.retryDelayMs ?? 30_000;
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) {
      throw new TypeError('Flex synchronization max attempts must be 1 to 5.');
    }
    if (!Number.isInteger(retryDelayMs) || retryDelayMs < 0) {
      throw new TypeError('Flex synchronization retry delay is invalid.');
    }
    this.#dependencies = {
      ...dependencies,
      maxAttempts,
      retryDelayMs,
      wait: dependencies.wait ?? wait,
    };
  }

  async execute(): Promise<OwnedIbkrFlexSynchronizationSummary> {
    const userIds = await this.#dependencies.credentialVault.listOwnerUserIds();
    let synchronizedAccountCount = 0;
    let failedOwnerCount = 0;

    for (const userId of userIds) {
      const outcome = await this.#synchronizeOwner(userId);
      synchronizedAccountCount += outcome.synchronizedAccountCount;
      if (!outcome.succeeded) failedOwnerCount += 1;
    }

    return {
      ownerCount: userIds.length,
      synchronizedAccountCount,
      failedOwnerCount,
    };
  }

  async #synchronizeOwner(userId: string): Promise<{
    readonly succeeded: boolean;
    readonly synchronizedAccountCount: number;
  }> {
    for (
      let attempt = 1;
      attempt <= this.#dependencies.maxAttempts;
      attempt += 1
    ) {
      try {
        return await this.#attemptOwner(userId);
      } catch (error) {
        if (
          error instanceof BrokerIntegrationError &&
          error.code === 'AUTHENTICATION'
        ) {
          await this.#dependencies.credentialVault.recordAuthenticationFailure(
            userId,
          );
        }
        if (
          !(error instanceof BrokerIntegrationError) ||
          !error.retryable ||
          attempt === this.#dependencies.maxAttempts
        ) {
          if (error instanceof BrokerIntegrationError) {
            await this.#recordOwnerRefreshFailure(userId, error.code);
          }
          return { succeeded: false, synchronizedAccountCount: 0 };
        }
        await this.#dependencies.wait(this.#dependencies.retryDelayMs);
      }
    }
    return { succeeded: false, synchronizedAccountCount: 0 };
  }

  async #recordOwnerRefreshFailure(
    userId: string,
    errorCode: string,
  ): Promise<void> {
    const accountIds =
      await this.#dependencies.portfolioAccountOwnership.listOwnedAccountIds(
        userId,
        provider,
      );
    const failedAt = new Date().toISOString();
    for (const providerAccountId of accountIds) {
      await this.#dependencies.portfolioRepository.recordPositionsRefreshFailure(
        { provider, providerAccountId, failedAt, errorCode },
      );
    }
  }

  async #attemptOwner(userId: string): Promise<{
    readonly succeeded: boolean;
    readonly synchronizedAccountCount: number;
  }> {
    const broker = await this.#dependencies.brokerFactory.forUser(userId);
    const accounts = await broker.getAccounts();
    if (accounts.length === 0) {
      throw new BrokerIntegrationError(
        'INVALID_BROKER_DATA',
        'IBKR Flex returned no accounts.',
        { retryable: false },
      );
    }

    let synchronizedAccountCount = 0;
    for (const account of accounts) {
      const outcome = await this.#synchronizePositions(
        broker,
        account.providerAccountId,
      );
      if (outcome === false) {
        return { succeeded: false, synchronizedAccountCount };
      }
      if (!hasTransactionCapability(broker)) {
        return { succeeded: false, synchronizedAccountCount };
      }
      const transactionOutcome = await new SynchronizePortfolioTransactions(
        broker,
        this.#dependencies.portfolioHistory,
      ).execute(provider, account.providerAccountId);
      if (transactionOutcome.status === 'failed') {
        return { succeeded: false, synchronizedAccountCount };
      }
      await this.#dependencies.portfolioAccountOwnership.assign(
        userId,
        provider,
        account.providerAccountId,
      );
      synchronizedAccountCount += 1;
    }
    return { succeeded: true, synchronizedAccountCount };
  }

  async #synchronizePositions(
    broker: BrokerAdapter,
    providerAccountId: string,
  ): Promise<boolean> {
    const outcome = await new SynchronizePortfolioPositions({
      broker,
      portfolioRepository: this.#dependencies.portfolioRepository,
    }).execute(provider, providerAccountId);
    return outcome.status === 'synchronized';
  }
}

function hasTransactionCapability(
  broker: BrokerAdapter,
): broker is BrokerAdapter & TransactionCapability {
  return (
    'getTransactions' in broker && typeof broker.getTransactions === 'function'
  );
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
