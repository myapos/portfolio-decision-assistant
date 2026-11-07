import { describe, expect, it, vi } from 'vitest';

import { PortfolioSynchronizationCoordinator } from '#workflows/portfolio-sync/portfolio-synchronization-coordinator';

describe('PortfolioSynchronizationCoordinator', () => {
  it('coalesces an active user run and exposes its completion', async () => {
    let complete!: () => void;
    const synchronize = vi.fn(
      () =>
        new Promise<readonly []>((resolve) => {
          complete = () => resolve([]);
        }),
    );
    const times = [
      new Date('2026-11-07T10:00:00.000Z'),
      new Date('2026-11-07T10:00:01.000Z'),
    ];
    const coordinator = new PortfolioSynchronizationCoordinator(synchronize, {
      now: () => times.shift() ?? new Date('2026-11-07T10:00:02.000Z'),
    });

    expect(coordinator.request('user-1').disposition).toBe('started');
    expect(coordinator.request('user-1').disposition).toBe('already-running');
    await Promise.resolve();
    expect(synchronize).toHaveBeenCalledOnce();

    complete();
    await coordinator.stop();

    expect(coordinator.status('user-1')).toMatchObject({
      state: 'completed',
      startedAt: '2026-11-07T10:00:00.000Z',
      completedAt: '2026-11-07T10:00:01.000Z',
    });
  });

  it('enforces the minimum interval independently for each user', async () => {
    let currentTime = new Date('2026-11-07T10:00:00.000Z');
    const coordinator = new PortfolioSynchronizationCoordinator(
      () => Promise.resolve([]),
      { minimumIntervalMs: 60_000, now: () => currentTime },
    );

    coordinator.request('user-1');
    await coordinator.stop();
    currentTime = new Date('2026-11-07T10:00:30.000Z');

    expect(coordinator.request('user-1')).toMatchObject({
      disposition: 'not-due',
      retryAfterSeconds: 30,
    });
    expect(coordinator.request('user-2').disposition).toBe('started');
    await coordinator.stop();
  });

  it('allows an explicit user refresh to bypass the minimum interval', async () => {
    let currentTime = new Date('2026-11-07T10:00:00.000Z');
    const synchronize = vi.fn(() => Promise.resolve([]));
    const coordinator = new PortfolioSynchronizationCoordinator(synchronize, {
      minimumIntervalMs: 60_000,
      now: () => currentTime,
    });

    coordinator.request('user-1');
    await coordinator.stop();
    currentTime = new Date('2026-11-07T10:00:01.000Z');

    expect(
      coordinator.request('user-1', { bypassMinimumInterval: true })
        .disposition,
    ).toBe('started');
    await coordinator.stop();
    expect(synchronize).toHaveBeenCalledTimes(2);
  });

  it('clears the active run after a synchronous synchronization failure', async () => {
    const synchronize = vi.fn(() => {
      throw new Error('synchronous failure');
    });
    const coordinator = new PortfolioSynchronizationCoordinator(synchronize, {
      minimumIntervalMs: 0,
    });

    expect(coordinator.request('user-1').disposition).toBe('started');
    await coordinator.stop();
    expect(coordinator.status('user-1')).toMatchObject({
      state: 'completed',
      results: [
        {
          provider: 'portfolio',
          status: 'failed',
          errorCode: 'BROKER_UNAVAILABLE',
        },
      ],
    });

    expect(coordinator.request('user-1').disposition).toBe('started');
    await coordinator.stop();
    expect(synchronize).toHaveBeenCalledTimes(2);
  });
});
