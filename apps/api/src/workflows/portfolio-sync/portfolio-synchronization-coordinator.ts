import type { PortfolioSynchronizationResult } from '#workflows/portfolio-sync/synchronize-owned-portfolio-accounts';

export type PortfolioSynchronizationStatus =
  | { readonly state: 'idle' }
  | {
      readonly state: 'running';
      readonly startedAt: string;
    }
  | {
      readonly state: 'completed';
      readonly startedAt: string;
      readonly completedAt: string;
      readonly results: PortfolioSynchronizationResult[];
    };

export type PortfolioSynchronizationRequest =
  | {
      readonly disposition: 'started';
      readonly status: PortfolioSynchronizationStatus;
    }
  | {
      readonly disposition: 'already-running';
      readonly status: PortfolioSynchronizationStatus;
    }
  | {
      readonly disposition: 'not-due';
      readonly retryAfterSeconds: number;
      readonly status: PortfolioSynchronizationStatus;
    };

export interface PortfolioSynchronizationCoordinatorOptions {
  readonly minimumIntervalMs?: number;
  readonly now?: () => Date;
}

export interface PortfolioSynchronizationRequestOptions {
  readonly bypassMinimumInterval?: boolean;
}

export class PortfolioSynchronizationCoordinator {
  readonly #minimumIntervalMs: number;
  readonly #now: () => Date;
  readonly #statuses = new Map<string, PortfolioSynchronizationStatus>();
  readonly #lastStartedAt = new Map<string, number>();
  readonly #activeRuns = new Map<string, Promise<void>>();

  constructor(
    private readonly synchronize: (
      userId: string,
    ) => Promise<readonly PortfolioSynchronizationResult[]>,
    options: PortfolioSynchronizationCoordinatorOptions = {},
  ) {
    this.#minimumIntervalMs = options.minimumIntervalMs ?? 60_000;
    this.#now = options.now ?? (() => new Date());
    if (
      !Number.isInteger(this.#minimumIntervalMs) ||
      this.#minimumIntervalMs < 0
    ) {
      throw new TypeError('Portfolio synchronization interval is invalid.');
    }
  }

  request(
    userId: string,
    options: PortfolioSynchronizationRequestOptions = {},
  ): PortfolioSynchronizationRequest {
    const currentStatus = this.status(userId);
    if (this.#activeRuns.has(userId)) {
      return { disposition: 'already-running', status: currentStatus };
    }

    const requestedAt = this.#now();
    const lastStartedAt = this.#lastStartedAt.get(userId);
    const elapsedSinceLastStartMs =
      lastStartedAt === undefined
        ? undefined
        : requestedAt.getTime() - lastStartedAt;
    const isAutomaticRefreshInCooldown =
      options.bypassMinimumInterval !== true &&
      elapsedSinceLastStartMs !== undefined &&
      elapsedSinceLastStartMs < this.#minimumIntervalMs;
    if (isAutomaticRefreshInCooldown) {
      return {
        disposition: 'not-due',
        retryAfterSeconds: Math.ceil(
          (this.#minimumIntervalMs - elapsedSinceLastStartMs) / 1_000,
        ),
        status: currentStatus,
      };
    }

    const startedAt = requestedAt.toISOString();
    const runningStatus = { state: 'running' as const, startedAt };
    this.#statuses.set(userId, runningStatus);
    this.#lastStartedAt.set(userId, requestedAt.getTime());
    const activeRun = Promise.resolve().then(() =>
      this.#execute(userId, startedAt),
    );
    this.#activeRuns.set(userId, activeRun);
    return { disposition: 'started', status: runningStatus };
  }

  status(userId: string): PortfolioSynchronizationStatus {
    return this.#statuses.get(userId) ?? { state: 'idle' };
  }

  async stop(): Promise<void> {
    await Promise.all(this.#activeRuns.values());
  }

  async #execute(userId: string, startedAt: string): Promise<void> {
    let results: PortfolioSynchronizationResult[];
    try {
      results = [...(await this.synchronize(userId))];
    } catch {
      results = [
        {
          provider: 'portfolio',
          status: 'failed',
          errorCode: 'BROKER_UNAVAILABLE',
        },
      ];
    }
    this.#statuses.set(userId, {
      state: 'completed',
      startedAt,
      completedAt: this.#now().toISOString(),
      results,
    });
    this.#activeRuns.delete(userId);
  }
}
