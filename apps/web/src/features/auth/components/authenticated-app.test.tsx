import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthenticatedApp } from '@/features/auth/components/authenticated-app';

const { useAuth0 } = vi.hoisted(() => ({ useAuth0: vi.fn() }));
vi.mock('@auth0/auth0-react', () => ({ useAuth0 }));

describe('AuthenticatedApp', () => {
  beforeEach(() => {
    useAuth0.mockReset();
  });

  it('should offer sign in when no session is active', () => {
    const loginWithRedirect = vi.fn();
    useAuth0.mockReturnValue({
      error: undefined,
      isAuthenticated: false,
      isLoading: false,
      loginWithRedirect,
    });

    render(<AuthenticatedApp>Private content</AuthenticatedApp>);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(loginWithRedirect).toHaveBeenCalledOnce();
    expect(screen.queryByText('Private content')).not.toBeInTheDocument();
  });

  it('should render protected content only for an authenticated user', () => {
    useAuth0.mockReturnValue({
      error: undefined,
      isAuthenticated: true,
      isLoading: false,
      loginWithRedirect: vi.fn(),
    });

    render(<AuthenticatedApp>Private content</AuthenticatedApp>);

    expect(screen.getByText('Private content')).toBeInTheDocument();
  });
});
