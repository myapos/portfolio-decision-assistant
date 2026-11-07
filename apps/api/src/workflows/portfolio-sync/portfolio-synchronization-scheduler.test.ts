import { describe, expect, it, vi } from 'vitest';

import {
  parsePortfolioSyncInterval,
  PortfolioSynchronizationScheduler,
} from '#workflows/portfolio-sync/portfolio-synchronization-scheduler';

describe('PortfolioSynchronizationScheduler', () => {
  it('requests synchronization for each portfolio owner', async () => {
    const request = vi.fn(() => ({
      disposition: 'started' as const,
      status: { state: 'idle' as const },
    }));
    const info = vi.fn();
    const scheduler = new PortfolioSynchronizationScheduler(
      { listOwnerUserIds: () => Promise.resolve(['user-1', 'user-2']) },
      { request },
      5 * 60 * 1_000,
      { info, error: vi.fn() },
    );

    await scheduler.runNow();

    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenNthCalledWith(1, 'user-1');
    expect(request).toHaveBeenNthCalledWith(2, 'user-2');
    expect(info).toHaveBeenCalledWith(2);
  });

  it('validates opt-in interval configuration', () => {
    expect(parsePortfolioSyncInterval(undefined)).toEqual({ enabled: false });
    expect(parsePortfolioSyncInterval('5')).toEqual({
      enabled: true,
      intervalMs: 300_000,
    });
    expect(() => parsePortfolioSyncInterval('4')).toThrow(/at least 5/u);
  });

  it('clears the active run after a synchronous audience failure', async () => {
    const listOwnerUserIds = vi.fn(() => {
      throw new Error('synchronous failure');
    });
    const scheduler = new PortfolioSynchronizationScheduler(
      { listOwnerUserIds },
      { request: vi.fn() },
      5 * 60 * 1_000,
      { info: vi.fn(), error: vi.fn() },
    );

    await scheduler.runNow();
    await scheduler.runNow();

    expect(listOwnerUserIds).toHaveBeenCalledTimes(2);
  });
});
