import { describe, expect, it } from 'vitest';
import { portfolioSynchronizationToastModel } from '@/features/portfolio/utils/portfolio-synchronization-toast-model';

const idleInput = {
  error: null,
  isRequesting: false,
  queuedRetrySeconds: undefined,
  status: undefined,
} as const;

describe('portfolioSynchronizationToastModel', () => {
  it('does not create feedback for an idle synchronization', () => {
    expect(portfolioSynchronizationToastModel(idleInput)).toBeUndefined();
  });

  it('represents active broker work as busy', () => {
    expect(
      portfolioSynchronizationToastModel({
        ...idleInput,
        status: {
          state: 'running',
          startedAt: '2026-11-21T10:00:00.000Z',
        },
      }),
    ).toMatchObject({
      isBusy: true,
      message: 'Refreshing connected broker accounts in the background…',
      tone: 'neutral',
    });
  });

  it('keeps queued refresh identity stable while its countdown changes', () => {
    const atFortyTwo = portfolioSynchronizationToastModel({
      ...idleInput,
      queuedRetrySeconds: 42,
    });
    const atFortyOne = portfolioSynchronizationToastModel({
      ...idleInput,
      queuedRetrySeconds: 41,
    });

    expect(atFortyTwo?.key).toBe('queued');
    expect(atFortyOne?.key).toBe(atFortyTwo?.key);
    expect(atFortyOne?.message).toContain('41 seconds');
  });

  it('keeps partial completion visible longer and marks it as a warning', () => {
    expect(
      portfolioSynchronizationToastModel({
        ...idleInput,
        status: {
          state: 'completed',
          startedAt: '2026-11-21T10:00:00.000Z',
          completedAt: '2026-11-21T10:00:01.000Z',
          results: [
            {
              provider: 'ibkr-cpgw',
              status: 'skipped',
              reason: 'authentication-required',
            },
          ],
        },
      }),
    ).toMatchObject({
      dismissAfterMs: 8_000,
      message:
        'Portfolio refresh finished with issues. Review the details below.',
      tone: 'warning',
    });
  });
});
