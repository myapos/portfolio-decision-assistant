import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PortfolioPerformance } from '@/features/portfolio/components/portfolio-performance';

const { captureState, performanceState } = vi.hoisted(() => ({
  captureState: {
    data: undefined as unknown,
    isError: false,
    isPending: false,
    mutate: vi.fn(),
  },
  performanceState: {
    data: undefined as unknown,
    isError: false,
    isPending: false,
  },
}));
vi.mock('@/features/portfolio/queries/use-capture-portfolio-snapshot', () => ({
  useCapturePortfolioSnapshot: () => captureState,
}));
vi.mock('@/features/portfolio/queries/use-portfolio-performance', () => ({
  usePortfolioPerformance: () => performanceState,
}));

describe('PortfolioPerformance', () => {
  beforeEach(() => {
    Object.assign(captureState, {
      data: undefined,
      isError: false,
      isPending: false,
    });
    captureState.mutate.mockReset();
    Object.assign(performanceState, {
      data: { status: 'unavailable', reasons: ['insufficient-snapshots'] },
      isError: false,
      isPending: false,
    });
  });
  it('explains the snapshot requirement and captures on explicit action', () => {
    render(<PortfolioPerformance />);
    expect(
      screen.getByText(/at least two distinct coherent snapshots/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Capture snapshot' }));
    expect(captureState.mutate).toHaveBeenCalledOnce();
  });
  it('discloses methodology, cash flows, and limitations', () => {
    performanceState.data = {
      status: 'available',
      methodology: 'modified-dietz',
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-11T00:00:00.000Z',
      currency: 'EUR',
      beginningValue: '1000',
      endingValue: '1200',
      netExternalCashFlow: '100',
      returnRate: '0.095238095238095238',
      externalFlowCount: 1,
      limitations: ['Not annualized.'],
    };
    render(<PortfolioPerformance />);
    expect(screen.getByText('9.52%')).toBeInTheDocument();
    expect(screen.getByText('Beginning value')).toBeInTheDocument();
    expect(screen.getByText('Ending value')).toBeInTheDocument();
    expect(screen.getByText(/1 external cash flow/i)).toBeInTheDocument();
    expect(screen.getByText('Not annualized.')).toBeInTheDocument();
  });

  it('provides an expandable explanation and authoritative methodology link', () => {
    performanceState.data = {
      status: 'available',
      methodology: 'modified-dietz',
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-11T00:00:00.000Z',
      currency: 'EUR',
      beginningValue: '1000',
      endingValue: '1200',
      netExternalCashFlow: '100',
      returnRate: '0.095238095238095238',
      externalFlowCount: 1,
      limitations: ['Not annualized.'],
    };
    render(<PortfolioPerformance />);

    const explanation = screen.getByText('What is Modified Dietz?')
      .parentElement as HTMLDetailsElement;
    expect(explanation.open).toBe(false);
    fireEvent.click(screen.getByText('What is Modified Dietz?'));
    expect(explanation.open).toBe(true);
    expect(
      screen.getByText(/adding money is not mistaken for investment growth/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: /read the modified dietz methodology in the gips standards/i,
      }),
    ).toHaveAttribute(
      'href',
      'https://www.gipsstandards.org/wp-content/uploads/2021/04/gips-standards-handbook-firms.pdf',
    );
  });
});
