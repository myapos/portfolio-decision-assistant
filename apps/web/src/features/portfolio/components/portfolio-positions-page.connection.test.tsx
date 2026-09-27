import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  connectionRefetch: vi.fn(),
  portfolioRefetch: vi.fn(),
  useConnection: vi.fn(),
  usePortfolio: vi.fn(),
}));

vi.mock(
  '@/features/broker-connections/queries/use-ibkr-connection-status',
  () => ({
    useIbkrConnectionStatus: mocks.useConnection,
  }),
);
vi.mock('@/features/portfolio/queries/use-portfolio-positions', () => ({
  usePortfolioPositions: mocks.usePortfolio,
}));

import { PortfolioPositionsPage } from '@/features/portfolio/components/portfolio-positions-page';

beforeEach(() => {
  mocks.connectionRefetch.mockReset();
  mocks.portfolioRefetch.mockReset();
  mocks.useConnection.mockReturnValue({
    data: { state: 'ready' },
    error: null,
    isError: false,
    isFetching: false,
    isPending: false,
    refetch: mocks.connectionRefetch,
  });
  mocks.usePortfolio.mockReturnValue({
    error: null,
    isError: false,
    isFetching: false,
    isPending: true,
    isSuccess: false,
    refetch: mocks.portfolioRefetch,
  });
});

describe('portfolio positions broker connection capability', () => {
  it('should render IBKR status only when explicitly configured', () => {
    const { rerender } = render(
      <PortfolioPositionsPage provider="ibkr-flex" providerAccountId="PAPER" />,
    );
    expect(
      screen.queryByText('IBKR Gateway connected'),
    ).not.toBeInTheDocument();

    rerender(
      <PortfolioPositionsPage
        connectionProvider="ibkr"
        provider="custom-import"
        providerAccountId="PAPER"
      />,
    );
    expect(screen.getByText('IBKR Gateway connected')).toBeInTheDocument();
    expect(mocks.useConnection).toHaveBeenLastCalledWith(
      'custom-import',
      'PAPER',
      true,
    );
  });

  it('should refresh both portfolio data and the configured connection', () => {
    render(
      <PortfolioPositionsPage
        connectionProvider="ibkr"
        provider="ibkr-flex"
        providerAccountId="PAPER"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(mocks.portfolioRefetch).toHaveBeenCalledOnce();
    expect(mocks.connectionRefetch).toHaveBeenCalledOnce();
  });
});
