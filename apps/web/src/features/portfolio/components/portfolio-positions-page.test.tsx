import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  ErrorState,
  LoadingState,
  PositionsContent,
} from '@/features/portfolio/components/portfolio-positions-page';

const available = {
  availability: 'available' as const,
  value: '1250.50',
  provenance: 'broker-reported' as const,
};

const position = {
  provider: 'mock',
  providerAccountId: 'MOCK-ACCOUNT-001',
  providerInstrumentId: 'instrument-1',
  symbol: 'ACME',
  securityType: 'stock' as const,
  currency: 'USD',
  quantity: '10.25',
  averageCost: available,
  currentPrice: available,
  marketValue: available,
  unrealizedPnl: {
    availability: 'unavailable' as const,
    reason: 'not-reported' as const,
  },
  realizedPnl: available,
  providerObservedAt: '2026-08-22T11:59:55.000Z',
  retrievedAt: '2026-08-22T12:01:00.000Z',
};

describe('portfolio positions states', () => {
  it('should announce loading', () => {
    render(<LoadingState />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading portfolio positions',
    );
  });

  it('should explain a request failure and allow retry', () => {
    const retry = vi.fn();
    render(<ErrorState onRetry={retry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('should distinguish unavailable values from zero', () => {
    render(
      <PositionsContent
        data={{
          positions: [position],
          freshness: {
            status: 'current',
            lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
            providerObservedAt: '2026-08-22T11:59:55.000Z',
          },
        }}
      />,
    );

    expect(screen.getByRole('table')).toHaveTextContent('ACME');
    expect(
      screen.getByLabelText('Unavailable: not reported'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Current');
  });

  it('should warn when refresh failed while retaining prior data', () => {
    render(
      <PositionsContent
        data={{
          positions: [position],
          freshness: {
            status: 'failed',
            lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
            providerObservedAt: '2026-08-22T11:59:55.000Z',
            lastFailedAt: '2026-08-22T12:10:00.000Z',
            errorCode: 'broker-unavailable',
          },
        }}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Refresh failed');
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('should explain the empty never-synchronized state', () => {
    render(
      <PositionsContent
        data={{ positions: [], freshness: { status: 'never-synchronized' } }}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'never been synchronized',
    );
    expect(
      screen.getByRole('heading', { name: 'No positions yet' }),
    ).toBeInTheDocument();
  });
});
