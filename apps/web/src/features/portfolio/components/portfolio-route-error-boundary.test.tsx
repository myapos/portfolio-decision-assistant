import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PortfolioRouteErrorBoundary } from '@/features/portfolio/components/portfolio-route-error-boundary';

function BrokenSection(): never {
  throw new Error('Chunk download failed');
}

describe('PortfolioRouteErrorBoundary', () => {
  it('presents an actionable error without exposing implementation details', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(
      <PortfolioRouteErrorBoundary resetKey="/portfolio/performance">
        <BrokenSection />
      </PortfolioRouteErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This portfolio section could not be loaded',
    );
    expect(
      screen.getByRole('button', { name: 'Reload page' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Chunk download failed')).not.toBeInTheDocument();

    vi.restoreAllMocks();
  });
});
