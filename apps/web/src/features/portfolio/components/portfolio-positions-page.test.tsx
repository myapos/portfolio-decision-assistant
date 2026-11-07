import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PortfolioLoadingState } from '@/features/portfolio/components/portfolio-loading-state';
import { PortfolioErrorState } from '@/features/portfolio/components/portfolio-error-state';
import { PortfolioPositionsContent } from '@/features/portfolio/components/portfolio-positions-content';
import { PortfolioRequestError } from '@/features/portfolio/queries/portfolio-request-error';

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
    render(<PortfolioLoadingState />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading portfolio positions',
    );
  });

  it('should explain a request failure and allow retry', () => {
    const retry = vi.fn();
    render(
      <PortfolioErrorState
        error={new PortfolioRequestError('network')}
        onRetry={retry}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'problem may be temporary',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Verify that the API is running',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('should explain an account authorization failure accurately', () => {
    render(
      <PortfolioErrorState
        error={new PortfolioRequestError('authorization')}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Access denied');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'not been granted access',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(
      'Connection problem',
    );
  });

  it('should distinguish unavailable values from zero', () => {
    render(
      <PortfolioPositionsContent
        data={{
          positions: [position],
          freshness: {
            status: 'current',
            lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
            providerObservedAt: '2026-08-22T11:59:55.000Z',
            asOfDate: null,
          },
        }}
      />,
    );

    expect(screen.getByRole('table')).toHaveTextContent('ACME');
    expect(screen.getByRole('table')).toHaveTextContent('1,250.50 USD');
    expect(
      screen.getByLabelText('Unavailable: not reported'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Current');
  });

  it('should warn when refresh failed while retaining prior data', () => {
    render(
      <PortfolioPositionsContent
        data={{
          positions: [position],
          freshness: {
            status: 'failed',
            lastSuccessfulAt: '2026-08-22T12:01:00.000Z',
            providerObservedAt: '2026-08-22T11:59:55.000Z',
            asOfDate: null,
            lastFailedAt: '2026-08-22T12:10:00.000Z',
            errorCode: 'broker-unavailable',
          },
        }}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Synchronization failed',
    );
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('should explain the empty never-synchronized state', () => {
    render(
      <PortfolioPositionsContent
        data={{ positions: [], freshness: { status: 'never-synchronized' } }}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'never been synchronized',
    );
    expect(
      screen.getByRole('heading', {
        name: 'Waiting for the first synchronization',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('should confirm a successfully synchronized empty portfolio', () => {
    render(
      <PortfolioPositionsContent
        data={{
          positions: [],
          freshness: {
            status: 'current',
            lastSuccessfulAt: '2026-09-12T12:01:00.000Z',
            providerObservedAt: null,
            asOfDate: null,
          },
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'No open positions' }),
    ).toBeInTheDocument();
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Imported');
    expect(status).toHaveClass('status-current');
    expect(
      screen.getByText(/latest imported broker report/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('should show the report date separately from the import time', () => {
    render(
      <PortfolioPositionsContent
        data={{
          positions: [position],
          freshness: {
            status: 'current',
            lastSuccessfulAt: '2026-09-19T06:54:00.000Z',
            providerObservedAt: null,
            asOfDate: '2026-09-18',
          },
        }}
      />,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Imported');
    expect(status).toHaveTextContent('report as of');
    expect(
      status.querySelector('time[datetime="2026-09-18"]'),
    ).toBeInTheDocument();
    expect(
      status.querySelector('time[datetime="2026-09-19T06:54:00.000Z"]'),
    ).toBeInTheDocument();
  });

  it('should distinguish an empty failed refresh from a valid empty report', () => {
    render(
      <PortfolioPositionsContent
        data={{
          positions: [],
          freshness: {
            status: 'failed',
            lastSuccessfulAt: null,
            providerObservedAt: null,
            asOfDate: null,
            lastFailedAt: '2026-09-12T12:10:00.000Z',
            errorCode: 'broker-unavailable',
          },
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'No positions to display' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/latest synchronization failed/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'No open positions' }),
    ).not.toBeInTheDocument();
  });
});
