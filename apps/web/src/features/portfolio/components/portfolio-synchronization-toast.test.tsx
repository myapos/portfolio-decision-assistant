import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PortfolioSynchronizationToast } from '@/features/portfolio/components/portfolio-synchronization-toast';

describe('PortfolioSynchronizationToast', () => {
  afterEach(() => vi.useRealTimers());

  it('announces running synchronization outside the document flow', () => {
    render(
      <PortfolioSynchronizationToast
        error={null}
        isRequesting={false}
        queuedRetrySeconds={undefined}
        status={{
          state: 'running',
          startedAt: '2026-11-21T10:00:00.000Z',
        }}
      />,
    );

    const toast = screen.getByRole('status');
    expect(toast).toHaveAttribute('aria-busy', 'true');
    expect(toast).toHaveTextContent(
      'Refreshing connected broker accounts in the background',
    );
    expect(toast.parentElement).toHaveClass('fixed');
    expect(toast).toHaveClass('toast-enter');
  });

  it('can be dismissed without changing synchronization state', () => {
    vi.useFakeTimers();
    render(
      <PortfolioSynchronizationToast
        error={null}
        isRequesting
        queuedRetrySeconds={undefined}
        status={undefined}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Dismiss synchronization message',
      }),
    );
    expect(screen.getByRole('status')).toHaveClass('toast-exit');

    act(() => vi.advanceTimersByTime(180));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
