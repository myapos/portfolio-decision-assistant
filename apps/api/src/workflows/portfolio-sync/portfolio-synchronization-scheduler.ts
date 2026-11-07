import type { PortfolioSynchronizationAudience } from '#modules/portfolio/public';
import type { PortfolioSynchronizationCoordinator } from '#workflows/portfolio-sync/portfolio-synchronization-coordinator';

export interface PortfolioSynchronizationSchedulerLogger {
  info(ownerCount: number): void;
  error(): void;
}

export class PortfolioSynchronizationScheduler {
  #timer: NodeJS.Timeout | undefined;
  #activeRun: Promise<void> | undefined;

  constructor(
    private readonly audience: PortfolioSynchronizationAudience,
    private readonly coordinator: Pick<
      PortfolioSynchronizationCoordinator,
      'request'
    >,
    private readonly intervalMs: number,
    private readonly logger: PortfolioSynchronizationSchedulerLogger,
  ) {
    if (!Number.isInteger(intervalMs) || intervalMs < 5 * 60 * 1_000) {
      throw new TypeError(
        'Portfolio synchronization interval must be at least 5 minutes.',
      );
    }
  }

  start(): void {
    if (this.#timer !== undefined) return;
    void this.runNow();
    this.#timer = setInterval(() => void this.runNow(), this.intervalMs);
    this.#timer.unref();
  }

  async stop(): Promise<void> {
    if (this.#timer !== undefined) clearInterval(this.#timer);
    this.#timer = undefined;
    await this.#activeRun;
  }

  runNow(): Promise<void> {
    if (this.#activeRun !== undefined) return this.#activeRun;
    const run = Promise.resolve().then(() => this.#execute());
    this.#activeRun = run;
    return run;
  }

  async #execute(): Promise<void> {
    try {
      const userIds = await this.audience.listOwnerUserIds();
      for (const userId of userIds) this.coordinator.request(userId);
      this.logger.info(userIds.length);
    } catch {
      this.logger.error();
    } finally {
      this.#activeRun = undefined;
    }
  }
}

export function parsePortfolioSyncInterval(
  value: string | undefined,
):
  | { readonly enabled: false }
  | { readonly enabled: true; readonly intervalMs: number } {
  if (value === undefined || value.length === 0) return { enabled: false };
  if (!/^\d+$/u.test(value)) {
    throw new TypeError('PORTFOLIO_SYNC_INTERVAL_MINUTES must be an integer.');
  }
  const minutes = Number(value);
  if (!Number.isSafeInteger(minutes) || minutes < 5) {
    throw new TypeError('PORTFOLIO_SYNC_INTERVAL_MINUTES must be at least 5.');
  }
  return { enabled: true, intervalMs: minutes * 60 * 1_000 };
}
