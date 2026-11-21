import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PortfolioInsightsSkeleton } from '@/features/portfolio/components/portfolio-insights-skeleton';
import { PortfolioOverviewSkeleton } from '@/features/portfolio/components/portfolio-overview-skeleton';

describe('portfolio loading feedback', () => {
  it('announces overview loading once while reserving the result layout', () => {
    render(<PortfolioOverviewSkeleton />);

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.getByText('Calculating the estimated portfolio value…'),
    ).toBeInTheDocument();
  });

  it('announces insight evaluation while rendering placeholder cards', () => {
    const { container } = render(<PortfolioInsightsSkeleton />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Evaluating portfolio insights…',
    );
    expect(container.querySelectorAll('.skeleton')).toHaveLength(9);
  });
});
