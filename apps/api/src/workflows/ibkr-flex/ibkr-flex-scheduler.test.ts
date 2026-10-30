import { describe, expect, it, vi } from 'vitest';

import {
  IbkrFlexScheduler,
  parseIbkrFlexSyncInterval,
} from '#workflows/ibkr-flex/ibkr-flex-scheduler';

describe('IbkrFlexScheduler', () => {
  it('prevents overlapping synchronization runs', async () => {
    let finish: (() => void) | undefined;
    const synchronize = vi.fn(
      () =>
        new Promise<{
          ownerCount: number;
          synchronizedAccountCount: number;
          failedOwnerCount: number;
        }>((resolve) => {
          finish = () =>
            resolve({
              ownerCount: 1,
              synchronizedAccountCount: 1,
              failedOwnerCount: 0,
            });
        }),
    );
    const scheduler = new IbkrFlexScheduler(synchronize, 900_000, {
      info: vi.fn(),
      error: vi.fn(),
    });

    const first = scheduler.runNow();
    await scheduler.runNow();
    expect(synchronize).toHaveBeenCalledOnce();
    finish?.();
    await first;
  });

  it('parses an opt-in interval with a safe minimum', () => {
    expect(parseIbkrFlexSyncInterval(undefined)).toEqual({ enabled: false });
    expect(parseIbkrFlexSyncInterval('60')).toEqual({
      enabled: true,
      intervalMs: 3_600_000,
    });
    expect(() => parseIbkrFlexSyncInterval('14')).toThrow('at least 15');
  });
});
