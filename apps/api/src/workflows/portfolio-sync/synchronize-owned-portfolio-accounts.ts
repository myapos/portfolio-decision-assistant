import type {
  AlpacaPaperCredentialVault,
  AlpacaPaperCredentials,
  BrokerAccountObservation,
  BrokerAdapter,
  BrokerConnectionProbe,
  CashBalanceCapability,
  TransactionCapability,
  BrokerErrorCode,
} from '#modules/brokers/public';
import { BrokerIntegrationError } from '#modules/brokers/public';
import type {
  PortfolioAccountOwnership,
  PortfolioHistoryRepository,
  PortfolioRepository,
} from '#modules/portfolio/public';
import { SynchronizePortfolioPositions } from '#modules/portfolio/public';
import { SynchronizePortfolioCashBalances } from '#modules/portfolio/public';
import { SynchronizePortfolioTransactions } from '#modules/portfolio/public';

const alpacaProvider = 'alpaca-paper';
const ibkrCpgwProvider = 'ibkr-cpgw';

export type PortfolioSynchronizationResult =
  | {
      readonly provider: string;
      readonly providerAccountId: string;
      readonly status: 'synchronized';
      readonly positionCount: number;
    }
  | {
      readonly provider: string;
      readonly providerAccountId?: string;
      readonly status: 'failed';
      readonly errorCode: string;
    }
  | {
      readonly provider: string;
      readonly status: 'skipped';
      readonly reason: string;
    };

export interface SynchronizeOwnedPortfolioAccountsDependencies {
  readonly alpacaCredentialVault: Pick<AlpacaPaperCredentialVault, 'load'>;
  readonly createAlpacaBroker: (
    credentials: AlpacaPaperCredentials,
  ) => BrokerAdapter;
  readonly ibkrCpgwConnectionProbe: BrokerConnectionProbe;
  readonly createIbkrCpgwBroker: () => BrokerAdapter;
  readonly portfolioRepository: PortfolioRepository;
  readonly portfolioHistory?: PortfolioHistoryRepository;
  readonly portfolioAccountOwnership: PortfolioAccountOwnership;
  readonly maxAttempts?: number;
  readonly retryDelayMs?: number;
  readonly wait?: (milliseconds: number) => Promise<void>;
}

export class SynchronizeOwnedPortfolioAccounts {
  readonly #maxAttempts: number;
  readonly #retryDelayMs: number;
  readonly #wait: (milliseconds: number) => Promise<void>;

  constructor(
    private readonly dependencies: SynchronizeOwnedPortfolioAccountsDependencies,
  ) {
    this.#maxAttempts = dependencies.maxAttempts ?? 2;
    this.#retryDelayMs = dependencies.retryDelayMs ?? 1_000;
    this.#wait = dependencies.wait ?? wait;
    if (
      !Number.isInteger(this.#maxAttempts) ||
      this.#maxAttempts < 1 ||
      this.#maxAttempts > 3
    ) {
      throw new TypeError('Portfolio synchronization attempts must be 1 to 3.');
    }
    if (!Number.isInteger(this.#retryDelayMs) || this.#retryDelayMs < 0) {
      throw new TypeError('Portfolio synchronization retry delay is invalid.');
    }
  }

  async execute(
    userId: string,
  ): Promise<readonly PortfolioSynchronizationResult[]> {
    const results = await Promise.all([
      this.#isolateProvider(userId, alpacaProvider, () =>
        this.#synchronizeAlpaca(userId),
      ),
      this.#isolateProvider(userId, ibkrCpgwProvider, () =>
        this.#synchronizeIbkrCpgw(userId),
      ),
    ]);
    return results.flat();
  }

  async #isolateProvider(
    userId: string,
    provider: string,
    synchronize: () => Promise<readonly PortfolioSynchronizationResult[]>,
  ): Promise<readonly PortfolioSynchronizationResult[]> {
    try {
      return await synchronize();
    } catch (error) {
      const errorCode = brokerErrorCode(error);
      const accountIds =
        await this.dependencies.portfolioAccountOwnership.listOwnedAccountIds(
          userId,
          provider,
        );
      const failedAt = new Date().toISOString();
      await Promise.all(
        accountIds.map((providerAccountId) =>
          this.#recordAccountFailure(
            provider,
            providerAccountId,
            failedAt,
            errorCode,
          ),
        ),
      );
      return accountIds.length === 0
        ? [{ provider, status: 'failed', errorCode }]
        : accountIds.map((providerAccountId) => ({
            provider,
            providerAccountId,
            status: 'failed' as const,
            errorCode,
          }));
    }
  }

  async #synchronizeAlpaca(
    userId: string,
  ): Promise<readonly PortfolioSynchronizationResult[]> {
    const credentials =
      await this.dependencies.alpacaCredentialVault.load(userId);
    if (credentials === null) {
      return [
        {
          provider: alpacaProvider,
          status: 'skipped',
          reason: 'not-connected',
        },
      ];
    }
    return this.#synchronizeBroker(
      userId,
      alpacaProvider,
      this.dependencies.createAlpacaBroker(credentials),
    );
  }

  async #synchronizeIbkrCpgw(
    userId: string,
  ): Promise<readonly PortfolioSynchronizationResult[]> {
    const [cpgwAccountIds, flexAccountIds] = await Promise.all([
      this.dependencies.portfolioAccountOwnership.listOwnedAccountIds(
        userId,
        ibkrCpgwProvider,
      ),
      this.dependencies.portfolioAccountOwnership.listOwnedAccountIds(
        userId,
        'ibkr-flex',
      ),
    ]);
    if (cpgwAccountIds.length === 0 && flexAccountIds.length === 0) {
      return [
        {
          provider: ibkrCpgwProvider,
          status: 'skipped',
          reason: 'not-connected',
        },
      ];
    }
    const connection = await this.dependencies.ibkrCpgwConnectionProbe.check();
    if (connection.state !== 'ready') {
      const failedAt = new Date().toISOString();
      const errorCode = connectionErrorCode(connection.state);
      await Promise.all(
        cpgwAccountIds.map((providerAccountId) =>
          this.#recordAccountFailure(
            ibkrCpgwProvider,
            providerAccountId,
            failedAt,
            errorCode,
          ),
        ),
      );
      return [
        {
          provider: ibkrCpgwProvider,
          status: 'skipped',
          reason: connection.state,
        },
      ];
    }
    return this.#synchronizeBroker(
      userId,
      ibkrCpgwProvider,
      this.dependencies.createIbkrCpgwBroker(),
    );
  }

  async #synchronizeBroker(
    userId: string,
    provider: string,
    broker: BrokerAdapter,
  ): Promise<readonly PortfolioSynchronizationResult[]> {
    let accounts: readonly BrokerAccountObservation[];
    try {
      accounts = await this.#withRetry(() => broker.getAccounts());
    } catch (error) {
      const errorCode = brokerErrorCode(error);
      const knownAccountIds =
        await this.dependencies.portfolioAccountOwnership.listOwnedAccountIds(
          userId,
          provider,
        );
      const failedAt = new Date().toISOString();
      await Promise.all(
        knownAccountIds.map((providerAccountId) =>
          this.#recordAccountFailure(
            provider,
            providerAccountId,
            failedAt,
            errorCode,
          ),
        ),
      );
      return knownAccountIds.length === 0
        ? [{ provider, status: 'failed', errorCode }]
        : knownAccountIds.map((providerAccountId) => ({
            provider,
            providerAccountId,
            status: 'failed' as const,
            errorCode,
          }));
    }

    const accountIds = accounts.map(
      ({ providerAccountId }) => providerAccountId,
    );
    if (
      accounts.length === 0 ||
      new Set(accountIds).size !== accountIds.length
    ) {
      throw new BrokerIntegrationError(
        'INVALID_BROKER_DATA',
        'Broker returned an invalid account set.',
        { retryable: false },
      );
    }

    const results: PortfolioSynchronizationResult[] = [];
    const retryingBroker: BrokerAdapter = {
      getAccounts: () => Promise.resolve(accounts),
      getPositions: (providerAccountId) =>
        this.#withRetry(() => broker.getPositions(providerAccountId)),
      ...(hasCashBalanceCapability(broker)
        ? {
            getCashBalances: (providerAccountId: string) =>
              this.#withRetry(() => broker.getCashBalances(providerAccountId)),
          }
        : {}),
      ...(hasTransactionCapability(broker)
        ? {
            getTransactions: (providerAccountId: string) =>
              this.#withRetry(() => broker.getTransactions(providerAccountId)),
          }
        : {}),
    };
    for (const account of accounts) {
      await this.dependencies.portfolioAccountOwnership.assign(
        userId,
        provider,
        account.providerAccountId,
      );
      const outcome = await new SynchronizePortfolioPositions({
        broker: retryingBroker,
        portfolioRepository: this.dependencies.portfolioRepository,
      }).execute(provider, account.providerAccountId);
      const cashOutcome = hasCashBalanceCapability(retryingBroker)
        ? await new SynchronizePortfolioCashBalances(
            retryingBroker,
            this.dependencies.portfolioRepository,
          ).execute(provider, account.providerAccountId)
        : undefined;
      const transactionOutcome =
        hasTransactionCapability(retryingBroker) &&
        this.dependencies.portfolioHistory !== undefined
          ? await new SynchronizePortfolioTransactions(
              retryingBroker,
              this.dependencies.portfolioHistory,
            ).execute(provider, account.providerAccountId)
          : undefined;
      if (outcome.status === 'failed') {
        results.push({
          provider,
          providerAccountId: account.providerAccountId,
          status: 'failed',
          errorCode: outcome.errorCode,
        });
        continue;
      }
      if (cashOutcome?.status === 'failed') {
        results.push({
          provider,
          providerAccountId: account.providerAccountId,
          status: 'failed',
          errorCode: cashOutcome.errorCode,
        });
        continue;
      }
      if (transactionOutcome?.status === 'failed') {
        results.push({
          provider,
          providerAccountId: account.providerAccountId,
          status: 'failed',
          errorCode: transactionOutcome.errorCode,
        });
        continue;
      }
      results.push({
        provider,
        providerAccountId: account.providerAccountId,
        status: 'synchronized',
        positionCount: outcome.positionCount,
      });
    }
    return results;
  }

  async #withRetry<T>(operation: () => Promise<T>): Promise<T> {
    for (let attempt = 1; attempt <= this.#maxAttempts; attempt += 1) {
      try {
        return await operation();
      } catch (error) {
        if (
          !(error instanceof BrokerIntegrationError) ||
          !error.retryable ||
          attempt === this.#maxAttempts
        ) {
          throw error;
        }
        await this.#wait(this.#retryDelayMs);
      }
    }
    throw new Error('Portfolio synchronization retry loop was exhausted.');
  }

  async #recordAccountFailure(
    provider: string,
    providerAccountId: string,
    failedAt: string,
    errorCode: string,
  ): Promise<void> {
    await Promise.all([
      this.dependencies.portfolioRepository.recordPositionsRefreshFailure({
        provider,
        providerAccountId,
        failedAt,
        errorCode,
      }),
      this.dependencies.portfolioRepository.recordCashBalancesRefreshFailure({
        provider,
        providerAccountId,
        failedAt,
        errorCode,
      }),
    ]);
  }
}

function hasCashBalanceCapability(
  broker: BrokerAdapter,
): broker is BrokerAdapter & CashBalanceCapability {
  return (
    'getCashBalances' in broker && typeof broker.getCashBalances === 'function'
  );
}

function hasTransactionCapability(
  broker: BrokerAdapter,
): broker is BrokerAdapter & TransactionCapability {
  return (
    'getTransactions' in broker && typeof broker.getTransactions === 'function'
  );
}

function brokerErrorCode(error: unknown): BrokerErrorCode {
  return error instanceof BrokerIntegrationError
    ? error.code
    : 'BROKER_UNAVAILABLE';
}

function connectionErrorCode(
  state: Exclude<
    Awaited<ReturnType<BrokerConnectionProbe['check']>>['state'],
    'ready'
  >,
): BrokerErrorCode {
  return state === 'authentication-required' ||
    state === 'reauthentication-required'
    ? 'AUTHENTICATION'
    : 'BROKER_UNAVAILABLE';
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
