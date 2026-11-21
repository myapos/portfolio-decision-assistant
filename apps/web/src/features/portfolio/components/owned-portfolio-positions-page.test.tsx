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
      cashSubtotal: {
        availability: 'available',
        value: '100',
        currency: 'EUR',
        provenance: 'derived',
        calculatedAt: '2026-10-31T12:00:00.000Z',
        earliestInputAt: '2026-10-31T12:00:00.000Z',
        latestInputAt: '2026-10-31T12:00:00.000Z',
        warnings: [],
        exchangeRates: [],
      },
      total: {
        availability: 'available',
        value: '120',
        currency: 'EUR',
        provenance: 'derived',
        calculatedAt: '2026-10-31T12:00:00.000Z',
        earliestInputAt: '2026-10-31T11:00:00.000Z',
        latestInputAt: '2026-10-31T12:00:00.000Z',
        warnings: [],
        exchangeRates: [],
      },
    },
    isError: false,
    isPending: false,
    isSuccess: true,
  }),
}));

vi.mock('@/features/portfolio/queries/use-portfolio-allocation', () => ({
  usePortfolioAllocation: () => ({
    data: { status: 'unconfigured', classifications: [] },
    isError: false,
    isPending: false,
    isSuccess: true,
  }),
}));

vi.mock(
  '@/features/portfolio/queries/use-set-portfolio-allocation-plan',
  () => ({
    useSetPortfolioAllocationPlan: () => ({
      isError: false,
      isPending: false,
      isSuccess: false,
      mutate: vi.fn(),
      reset: vi.fn(),
    }),
  }),
);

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

vi.mock('@/features/portfolio/components/portfolio-performance', () => ({
  PortfolioPerformance: () => <div>Portfolio performance</div>,
}));

vi.mock('@/features/portfolio/components/portfolio-insights', () => ({
  PortfolioInsights: () => <div>Portfolio insights</div>,
}));

vi.mock('@/features/portfolio/queries/use-portfolio-performance', () => ({
  usePortfolioPerformance: () => ({
    data: { status: 'unavailable', reasons: ['insufficient-snapshots'] },
    isError: false,
    isPending: false,
  }),
}));

vi.mock('@/features/portfolio/queries/use-portfolio-insights', () => ({
  usePortfolioInsights: () => ({
    data: { insights: [], limitations: [] },
    isError: false,
    isPending: false,
    isSuccess: true,
  }),
}));

describe('OwnedPortfolioPositionsPage', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/portfolio');
    portfolioQueryState.accounts = portfolioAccounts();
  });

  it('shows accounts separately with position and cash valuation', async () => {
    render(<OwnedPortfolioPositionsPage />);

    expect(
      await screen.findByText('Estimated portfolio value'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('link', { name: 'Accounts' }).at(0)!);

    expect(
      await screen.findByRole('heading', { name: 'Alpaca' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'IBKR' })).toBeInTheDocument();
    expect(screen.getByText(/positions from Flex/i)).toBeInTheDocument();
    expect(screen.getAllByText('BTC/USD')).toHaveLength(2);
    expect(screen.getAllByText('VUAA')).toHaveLength(2);
    expect(
      screen.getByRole('heading', { name: 'Accounts' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/portfolio total/i)).not.toBeInTheDocument();
  });

  it('requests broker synchronization from the refresh action', () => {
    connectionRefetch.mockReset();
    synchronizationRequest.mockReset();
    render(<OwnedPortfolioPositionsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(synchronizationRequest).toHaveBeenCalledOnce();
    expect(connectionRefetch).not.toHaveBeenCalled();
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
      cashBalances: [cashBalance('USD', '100')],
      cashFreshness: currentCashFreshness(),
      cashProvider: 'alpaca-paper',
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
      cashBalances: [cashBalance('EUR', '50')],
      cashFreshness: currentCashFreshness(),
      cashProvider: 'ibkr-flex',
    },
  ];
}

function cashBalance(currency: string, cash: string) {
  return {
    currency,
    cash,
    settledCash: cash,
    providerObservedAt: null,
    retrievedAt: '2026-10-31T12:00:00.000Z',
  };
}

function currentCashFreshness() {
  return {
    status: 'current' as const,
    lastSuccessfulAt: '2026-10-31T12:00:00.000Z',
    providerObservedAt: null,
    asOfDate: null,
  };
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
