import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PortfolioSynchronizationNotice } from '@/features/portfolio/components/portfolio-synchronization-notice';

describe('PortfolioSynchronizationNotice', () => {
  it('reports partial failure without hiding retained data', () => {
    render(
      <PortfolioSynchronizationNotice
        status={{
          state: 'completed',
          startedAt: '2026-11-07T10:00:00.000Z',
          completedAt: '2026-11-07T10:00:01.000Z',
          results: [
            {
              provider: 'alpaca-paper',
              providerAccountId: 'paper-account',
              status: 'synchronized',
              positionCount: 1,
            },
            {
              provider: 'ibkr-cpgw',
              status: 'skipped',
              reason: 'authentication-required',
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Some connected broker data could not be refreshed',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'IBKR: broker login is required',
    );
  });

  it('does not insert active progress into the page flow', () => {
    render(
      <PortfolioSynchronizationNotice
        status={{
          state: 'running',
          startedAt: '2026-11-07T10:00:00.000Z',
        }}
      />,
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
