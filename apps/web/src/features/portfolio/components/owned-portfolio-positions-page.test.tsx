import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OwnedPortfolioPositionsPage } from '@/features/portfolio/components/owned-portfolio-positions-page';

const { connectionRefetch, portfolioQueryState, synchronizationRequest } =
  vi.hoisted(() => ({
    connectionRefetch: vi.fn(),
    portfolioQueryState: {
      accounts: [] as ReturnType<typeof portfolioAccounts>,
    },
    synchronizationRequest: vi.fn(),
  }));

vi.mock('@/features/portfolio/queries/use-owned-portfolio-positions', () => ({
  useOwnedPortfolioPositions: () => ({
    data: {
      accounts: portfolioQueryState.accounts,
    },
    isError: false,
    isFetching: false,
    isPending: false,
    isSuccess: true,
    refetch: vi.fn(),
  }),
}));

vi.mock(
  '@/features/broker-connections/queries/use-ibkr-connection-status',
  () => ({
    useIbkrConnectionStatus: () => ({
      isError: false,
      isFetching: false,
      isPending: false,
      refetch: connectionRefetch,
    }),
  }),
);

vi.mock('@/features/portfolio/queries/use-portfolio-synchronization', () => ({
  usePortfolioSynchronization: () => ({
    error: null,
    isRequesting: false,
    queuedRetrySeconds: undefined,
    request: synchronizationRequest,
    status: { state: 'idle' },
  }),
}));

vi.mock('@/features/portfolio/queries/use-portfolio-valuation', () => ({
  usePortfolioValuation: () => ({
    data: {
      reportingCurrency: 'EUR',
      positionSubtotal: {
        availability: 'available',
        value: '20',
        currency: 'EUR',
        provenance: 'derived',
        calculatedAt: '2026-10-31T12:00:00.000Z',
        earliestInputAt: '2026-10-31T11:00:00.000Z',
        latestInputAt: '2026-10-31T12:00:00.000Z',
        warnings: [],
        exchangeRates: [
          {
            fromCurrency: 'USD',
            toCurrency: 'EUR',
            rate: '0.9',
            observedOn: '2026-10-30',
            source: 'ecb-reference-rates',
          },
        ],
      },
    },
    isError: false,
    isPending: false,
    isSuccess: true,
  }),
}));

vi.mock(
  '@/features/portfolio/queries/use-set-portfolio-reporting-currency',
  () => ({
    useSetPortfolioReportingCurrency: () => ({
      isError: false,
      isPending: false,
      mutate: vi.fn(),
    }),
  }),
);

describe('OwnedPortfolioPositionsPage', () => {
  beforeEach(() => {
    portfolioQueryState.accounts = portfolioAccounts();
  });

  it('shows accounts separately and labels the valuation as position-only', () => {
    render(<OwnedPortfolioPositionsPage />);

    expect(screen.getByRole('heading', { name: 'Alpaca' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'IBKR' })).toBeInTheDocument();
    expect(screen.getByText(/positions from Flex/i)).toBeInTheDocument();
    expect(screen.getByText('BTC/USD')).toBeInTheDocument();
    expect(screen.getByText('VUAA')).toBeInTheDocument();
    expect(
      screen.getByText('Estimated value of all positions'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /combined market value of positions across all connected brokers/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/cash and account balances are not included/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/portfolio total/i)).not.toBeInTheDocument();
  });

  it('requests broker synchronization from the refresh action', () => {
    connectionRefetch.mockReset();
    synchronizationRequest.mockReset();
    render(<OwnedPortfolioPositionsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(synchronizationRequest).toHaveBeenCalledOnce();
    expect(connectionRefetch).toHaveBeenCalledOnce();
  });

  it('does not present a zero valuation when there are no accounts', () => {
    portfolioQueryState.accounts = [];

    render(<OwnedPortfolioPositionsPage />);

    expect(
      screen.getByText('No connected portfolio accounts are available.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Estimated value of all positions'),
    ).not.toBeInTheDocument();
  });
});

function portfolioAccounts() {
  return [
    {
      provider: 'alpaca-paper',
      providerAccountId: 'paper-account',
      positions: [position('BTC/USD', 'crypto', 'USD')],
      freshness: {
        status: 'current' as const,
        lastSuccessfulAt: '2026-10-31T12:00:00.000Z',
        providerObservedAt: null,
        asOfDate: null,
      },
    },
    {
      provider: 'ibkr-flex',
      providerAccountId: 'ibkr-account',
      positions: [position('VUAA', 'stock', 'EUR')],
      freshness: {
        status: 'current' as const,
        lastSuccessfulAt: '2026-10-31T11:00:00.000Z',
        providerObservedAt: null,
        asOfDate: '2026-10-30',
      },
    },
  ];
}

function position(
  symbol: string,
  securityType: 'crypto' | 'stock',
  currency: string,
) {
  const available = {
    availability: 'available' as const,
    value: '10',
    provenance: 'broker-reported' as const,
  };
  return {
    provider: securityType === 'crypto' ? 'alpaca-paper' : 'ibkr-flex',
    providerAccountId: `${securityType}-account`,
    providerInstrumentId: `${securityType}-instrument`,
    symbol,
    securityType,
    currency,
    quantity: '1',
    averageCost: available,
    currentPrice: available,
    marketValue: available,
    unrealizedPnl: available,
    realizedPnl: {
      availability: 'unavailable' as const,
      reason: 'not-reported' as const,
    },
    providerObservedAt: null,
    retrievedAt: '2026-10-31T12:00:00.000Z',
  };
}
