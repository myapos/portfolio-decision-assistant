import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PortfolioAllocationPanel } from '@/features/portfolio/components/portfolio-allocation';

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

describe('PortfolioAllocationPanel', () => {
  it('explains signed drift and concentration without relying on color', () => {
    render(
      <PortfolioAllocationPanel
        allocation={{
          status: 'available',
          currency: 'EUR',
          totalValue: '100',
          valuationCalculatedAt: '2026-11-14T12:00:00.000Z',
          categories: [
            {
              assetClass: 'fund',
              currentValue: '60',
              currentPercentage: '60',
              targetPercentage: '50',
              driftPercentage: '10',
              concentrated: true,
            },
            {
              assetClass: 'cash',
              currentValue: '40',
              currentPercentage: '40',
              targetPercentage: '50',
              driftPercentage: '-10',
              concentrated: false,
            },
          ],
          classifications: [],
          warnings: ['concentration'],
        }}
      />,
    );

    expect(screen.getByText('Concentrated')).toBeInTheDocument();
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText('-10%')).toBeInTheDocument();
    expect(
      screen.getByText(/at least one asset class is 50% or more/i),
    ).toBeInTheDocument();
  });

  it('rejects a target plan that does not total 100 percent', () => {
    render(
      <PortfolioAllocationPanel
        allocation={{ status: 'unconfigured', classifications: [] }}
      />,
    );

    const summary = screen.getByText('Configure allocation plan');
    expect(summary.closest('details')).toHaveClass('animated-disclosure');
    fireEvent.click(summary);
    fireEvent.change(screen.getByLabelText(/stock/i), {
      target: { value: '80' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Save allocation plan' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent('exactly 100%');
  });

  it('preserves unsaved target edits when allocation data refreshes', () => {
    const { rerender } = render(
      <PortfolioAllocationPanel
        allocation={{ status: 'unconfigured', classifications: [] }}
      />,
    );
    fireEvent.click(screen.getByText('Configure allocation plan'));
    fireEvent.change(screen.getByLabelText(/stock/i), {
      target: { value: '80' },
    });

    rerender(
      <PortfolioAllocationPanel
        allocation={{
          status: 'unconfigured',
          classifications: [
            {
              provider: 'provider',
              providerAccountId: 'account',
              providerInstrumentId: 'instrument',
              symbol: 'ETF',
              canonicalAssetClass: 'fund',
              effectiveAssetClass: 'fund',
              source: 'canonical',
            },
          ],
        }}
      />,
    );

    expect(screen.getByLabelText(/stock/i)).toHaveValue(80);
    expect(screen.getByLabelText('ETF')).toHaveValue('fund');
  });

  it('explains the precise reason when allocation is unavailable', () => {
    render(
      <PortfolioAllocationPanel
        allocation={{
          status: 'unavailable',
          targets: [{ assetClass: 'stock', targetPercentage: '100' }],
          classifications: [],
          reasons: ['cash-balances-unavailable'],
        }}
      />,
    );

    expect(
      screen.getByText('Cash balances have not synchronized successfully.'),
    ).toBeInTheDocument();
  });
});
