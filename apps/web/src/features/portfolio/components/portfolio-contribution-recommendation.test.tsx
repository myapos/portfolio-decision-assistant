import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PortfolioContributionRecommendation } from '@/features/portfolio/components/portfolio-contribution-recommendation';

const { mutation, reset } = vi.hoisted(() => ({
  mutation: vi.fn(),
  reset: vi.fn(),
}));

const mutationState: {
  data?: unknown;
  isError: boolean;
  isPending: boolean;
} = {
  isError: false,
  isPending: false,
};

vi.mock(
  '@/features/portfolio/queries/use-recommend-portfolio-contribution',
  () => ({
    useRecommendPortfolioContribution: () => ({
      ...mutationState,
      mutate: mutation,
      reset,
    }),
  }),
);

describe('PortfolioContributionRecommendation', () => {
  beforeEach(() => {
    mutation.mockReset();
    reset.mockReset();
    mutationState.data = undefined;
    mutationState.isError = false;
    mutationState.isPending = false;
  });

  it('validates the supported contribution precision before requesting advice', () => {
    render(
      <PortfolioContributionRecommendation
        allocationRevision="revision-1"
        currency="EUR"
      />,
    );

    fireEvent.change(screen.getByLabelText(/contribution amount/i), {
      target: { value: '0.001' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Calculate recommendation' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent('at least 0.01 EUR');
    expect(mutation).not.toHaveBeenCalled();
  });

  it('requests and explains a hypothetical asset-class recommendation', () => {
    mutationState.data = {
      status: 'available',
      currency: 'EUR',
      contributionAmount: '100',
      portfolioValueBefore: '1000',
      portfolioValueAfter: '1100',
      valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
      method: 'proportional-shortfall',
      recommendations: [
        {
          assetClass: 'stock',
          currentPercentage: '40',
          targetPercentage: '60',
          recommendedContribution: '100',
          estimatedPercentage: '45.4545',
          estimatedDriftPercentage: '-14.5455',
        },
      ],
      warnings: [],
      limitations: [
        'asset-class-only',
        'reporting-currency-only',
        'fees-and-taxes-excluded',
        'no-order-execution',
      ],
    };
    render(
      <PortfolioContributionRecommendation
        allocationRevision="revision-1"
        currency="EUR"
      />,
    );

    expect(
      screen.getByRole('columnheader', { name: 'Suggested amount' }),
    ).toBeInTheDocument();
    expect(screen.getByText('100.00')).toBeInTheDocument();
    expect(screen.getByText('-14.5455%')).toBeInTheDocument();
    expect(screen.getByText(/never places orders/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/contribution amount/i), {
      target: { value: '250.50' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Calculate recommendation' }),
    );
    expect(mutation).toHaveBeenCalledWith('250.50');
  });

  it('accepts a contribution below one with one decimal place', () => {
    render(
      <PortfolioContributionRecommendation
        allocationRevision="revision-1"
        currency="EUR"
      />,
    );

    fireEvent.change(screen.getByLabelText(/contribution amount/i), {
      target: { value: '0.1' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Calculate recommendation' }),
    );

    expect(mutation).toHaveBeenCalledWith('0.1');
  });

  it('clears a result when its allocation inputs change', () => {
    const { rerender } = render(
      <PortfolioContributionRecommendation
        allocationRevision="revision-1"
        currency="EUR"
      />,
    );

    rerender(
      <PortfolioContributionRecommendation
        allocationRevision="revision-2"
        currency="EUR"
      />,
    );

    expect(reset).toHaveBeenCalledOnce();
  });

  it('explains the precise reason when a recommendation is unavailable', () => {
    mutationState.data = {
      status: 'unavailable',
      reasons: ['cash-balances-unavailable'],
    };
    render(
      <PortfolioContributionRecommendation
        allocationRevision="revision-1"
        currency="EUR"
      />,
    );

    expect(
      screen.getByText('Cash balances have not synchronized successfully.'),
    ).toBeInTheDocument();
  });
});
