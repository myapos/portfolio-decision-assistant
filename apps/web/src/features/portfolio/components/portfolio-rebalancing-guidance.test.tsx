import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PortfolioRebalancingGuidance } from '@/features/portfolio/components/portfolio-rebalancing-guidance';

const { queryState } = vi.hoisted(() => ({
  queryState: {
    data: undefined as unknown,
    isError: false,
    isPending: false,
  },
}));

vi.mock(
  '@/features/portfolio/queries/use-portfolio-rebalancing-guidance',
  () => ({ usePortfolioRebalancingGuidance: () => queryState }),
);

describe('PortfolioRebalancingGuidance', () => {
  beforeEach(() => {
    queryState.data = availableGuidance();
    queryState.isError = false;
    queryState.isPending = false;
  });

  it('shows asset-class increases and decreases with limitations', () => {
    render(<PortfolioRebalancingGuidance />);

    expect(
      screen.getByRole('heading', { name: 'Read-only rebalancing guidance' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Increase' })).toBeInTheDocument();
    expect(
      screen.getByRole('cell', { name: 'Reallocate' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/never places or prepares orders/i),
    ).toHaveLength(2);
  });

  it('explains why guidance is unavailable', () => {
    queryState.data = {
      status: 'unavailable',
      reasons: ['unclassified-holdings'],
    };

    render(<PortfolioRebalancingGuidance />);

    expect(screen.getByText(/classify every holding/i)).toBeInTheDocument();
  });

  it('shows loading and request failure states', () => {
    queryState.data = undefined;
    queryState.isPending = true;
    const { rerender } = render(<PortfolioRebalancingGuidance />);
    expect(
      screen.getByText(/calculating rebalancing guidance/i),
    ).toBeInTheDocument();

    queryState.isPending = false;
    queryState.isError = true;
    rerender(<PortfolioRebalancingGuidance />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      /temporarily unavailable/i,
    );
  });
});

function availableGuidance() {
  return {
    status: 'available' as const,
    currency: 'EUR',
    portfolioValue: '1000',
    valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
    method: 'full-target-rebalance' as const,
    recommendations: [
      {
        assetClass: 'stock' as const,
        action: 'increase' as const,
        amount: '300',
        currentValue: '500',
        targetValue: '800',
        currentPercentage: '50',
        targetPercentage: '80',
      },
      {
        assetClass: 'cash' as const,
        action: 'decrease' as const,
        amount: '300',
        currentValue: '500',
        targetValue: '200',
        currentPercentage: '50',
        targetPercentage: '20',
      },
    ],
    warnings: ['concentration' as const],
    limitations: [
      'asset-class-only' as const,
      'instrument-and-account-selection-unavailable' as const,
      'fees-taxes-lots-and-liquidity-unavailable' as const,
      'no-order-execution' as const,
    ],
  };
}
