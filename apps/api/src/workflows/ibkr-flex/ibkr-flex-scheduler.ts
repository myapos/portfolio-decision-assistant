import type { OwnedIbkrFlexSynchronizationSummary } from '#workflows/ibkr-flex/synchronize-owned-ibkr-flex-portfolios';

export interface IbkrFlexSchedulerLogger {
  info(summary: OwnedIbkrFlexSynchronizationSummary): void;
  error(): void;
}

export class IbkrFlexScheduler {
  #timer: NodeJS.Timeout | undefined;
  #running = false;
  #activeRun: Promise<void> | undefined;

  constructor(
    private readonly synchronize: () => Promise<OwnedIbkrFlexSynchronizationSummary>,
    private readonly intervalMs: number,
    private readonly logger: IbkrFlexSchedulerLogger,
  ) {
    if (!Number.isInteger(intervalMs) || intervalMs < 15 * 60 * 1_000) {
      throw new TypeError(
        'IBKR Flex synchronization interval must be at least 15 minutes.',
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
    if (this.#running) return Promise.resolve();
    this.#running = true;
    const run = this.#execute();
    this.#activeRun = run;
    return run;
  }

  async #execute(): Promise<void> {
    try {
      this.logger.info(await this.synchronize());
    } catch {
      this.logger.error();
    } finally {
      this.#running = false;
      this.#activeRun = undefined;
    }
  }
}

export function parseIbkrFlexSyncInterval(
  value: string | undefined,
):
  | { readonly enabled: false }
  | { readonly enabled: true; readonly intervalMs: number } {
  if (value === undefined || value.length === 0) return { enabled: false };
  if (!/^\d+$/u.test(value)) {
    throw new TypeError('IBKR_FLEX_SYNC_INTERVAL_MINUTES must be an integer.');
  }
  const minutes = Number(value);
  if (!Number.isSafeInteger(minutes) || minutes < 15) {
    throw new TypeError('IBKR_FLEX_SYNC_INTERVAL_MINUTES must be at least 15.');
  }
  return { enabled: true, intervalMs: minutes * 60 * 1_000 };
}
