import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PortfolioOverviewHighlights } from '@/features/portfolio/components/portfolio-overview-highlights';

vi.mock('@/features/portfolio/queries/use-portfolio-performance', () => ({
  usePortfolioPerformance: () => ({
    data: undefined,
    isError: true,
    isPending: false,
  }),
}));
vi.mock('@/features/portfolio/queries/use-portfolio-insights', () => ({
  usePortfolioInsights: () => ({
    data: undefined,
    isError: true,
    isPending: false,
  }),
}));

describe('PortfolioOverviewHighlights', () => {
  it('does not turn failed summary requests into reassuring empty states', () => {
    render(
      <MemoryRouter>
        <PortfolioOverviewHighlights
          allocationError
          allocationPending={false}
          cashSummary="100.00 EUR cash"
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Temporarily unavailable')).toHaveLength(3);
    expect(screen.queryByText('No warnings')).not.toBeInTheDocument();
    expect(screen.queryByText('Set your targets')).not.toBeInTheDocument();
  });
});
