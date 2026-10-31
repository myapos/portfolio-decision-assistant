import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { OwnedPortfolioPositionsPage } from '@/features/portfolio/components/owned-portfolio-positions-page';

vi.mock('@/features/portfolio/queries/use-owned-portfolio-positions', () => ({
  useOwnedPortfolioPositions: () => ({
    data: {
      accounts: [
        {
          provider: 'alpaca-paper',
          providerAccountId: 'paper-account',
          positions: [position('BTC/USD', 'crypto', 'USD')],
          freshness: {
            status: 'current',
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
            status: 'current',
            lastSuccessfulAt: '2026-10-31T11:00:00.000Z',
            providerObservedAt: null,
            asOfDate: '2026-10-30',
          },
        },
      ],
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
      refetch: vi.fn(),
    }),
  }),
);

describe('OwnedPortfolioPositionsPage', () => {
  it('shows accounts separately without presenting a combined total', () => {
    render(<OwnedPortfolioPositionsPage />);

    expect(screen.getByRole('heading', { name: 'Alpaca' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'IBKR' })).toBeInTheDocument();
    expect(screen.getByText(/positions from Flex/i)).toBeInTheDocument();
    expect(screen.getByText('BTC/USD')).toBeInTheDocument();
    expect(screen.getByText('VUAA')).toBeInTheDocument();
    expect(
      screen.getByText(/different currencies are not combined/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/portfolio total/i)).not.toBeInTheDocument();
  });
});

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
