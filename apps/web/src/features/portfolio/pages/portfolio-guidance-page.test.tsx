import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PortfolioGuidancePage } from '@/features/portfolio/pages/portfolio-guidance-page';
import type { usePortfolioAllocation } from '@/features/portfolio/queries/use-portfolio-allocation';

vi.mock(
  '@/features/portfolio/components/portfolio-contribution-recommendation',
  () => ({
    PortfolioContributionRecommendation: () => <div>Contribution</div>,
  }),
);
vi.mock(
  '@/features/portfolio/components/portfolio-rebalancing-guidance',
  () => ({ PortfolioRebalancingGuidance: () => <div>Rebalancing</div> }),
);

describe('PortfolioGuidancePage', () => {
  it('does not present loading allocation as missing configuration', () => {
    render(
      <PortfolioGuidancePage
        allocation={allocationQuery({ isPending: true })}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Calculating current allocation',
    );
    expect(
      screen.queryByText(/complete allocation and target plan/i),
    ).not.toBeInTheDocument();
  });

  it('distinguishes an allocation request failure', () => {
    render(
      <PortfolioGuidancePage allocation={allocationQuery({ isError: true })} />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'portfolio allocation could not be loaded',
    );
  });
});

function allocationQuery({
  isError = false,
  isPending = false,
}: {
  readonly isError?: boolean;
  readonly isPending?: boolean;
}): ReturnType<typeof usePortfolioAllocation> {
  return {
    data: undefined,
    isError,
    isPending,
    isSuccess: false,
  } as unknown as ReturnType<typeof usePortfolioAllocation>;
}
