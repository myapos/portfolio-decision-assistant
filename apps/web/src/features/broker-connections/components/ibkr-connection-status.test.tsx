import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { IbkrConnectionStatus } from '@/features/broker-connections/components/ibkr-connection-status';

const baseProps = {
  isFetching: false,
  isPending: false,
  onRetry: vi.fn(),
};

describe('IBKR connection status', () => {
  it('should distinguish every recoverable Gateway state', () => {
    const { rerender } = render(
      <IbkrConnectionStatus {...baseProps} state="authentication-required" />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('login required');

    rerender(
      <IbkrConnectionStatus {...baseProps} state="reauthentication-required" />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('session expired');

    rerender(
      <IbkrConnectionStatus {...baseProps} state="session-disconnected" />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'session disconnected',
    );

    rerender(<IbkrConnectionStatus {...baseProps} state="session-conflict" />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Another IBKR brokerage session is active',
    );

    rerender(<IbkrConnectionStatus {...baseProps} state="unavailable" />);
    const unavailableStatus = screen.getByRole('status');
    expect(unavailableStatus).toHaveTextContent('not available');
    expect(unavailableStatus).toHaveClass('border-warning/35', 'bg-warning/10');
  });

  it('should not show a recovery action for a ready session', () => {
    render(<IbkrConnectionStatus {...baseProps} state="ready" />);
    expect(screen.getByRole('status')).toHaveTextContent('connected');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Positions refresh automatically in the background',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('should render application request errors as alerts', () => {
    render(<IbkrConnectionStatus {...baseProps} errorKind="authorization" />);
    expect(screen.getByRole('alert')).toHaveTextContent('access denied');
    expect(screen.getByRole('alert')).not.toHaveTextContent('not available');
  });

  it('should allow retry without owning query infrastructure', () => {
    const onRetry = vi.fn();
    render(
      <IbkrConnectionStatus
        {...baseProps}
        errorKind="network"
        onRetry={onRetry}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Check connection' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
