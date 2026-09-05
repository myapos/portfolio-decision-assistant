import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserMenu } from '@/features/auth/components/user-menu';

const { useAuth0 } = vi.hoisted(() => ({ useAuth0: vi.fn() }));
vi.mock('@auth0/auth0-react', () => ({ useAuth0 }));

describe('UserMenu', () => {
  beforeEach(() => {
    useAuth0.mockReset();
  });

  it('should not render account controls without an authenticated session', () => {
    useAuth0.mockReturnValue({
      isAuthenticated: false,
      logout: vi.fn(),
      user: undefined,
    });

    render(<UserMenu />);

    expect(
      screen.queryByRole('button', { name: 'Sign out' }),
    ).not.toBeInTheDocument();
  });

  it('should end the Auth0 session and return to the application origin', () => {
    const logout = vi.fn();
    useAuth0.mockReturnValue({
      isAuthenticated: true,
      logout,
      user: { name: 'Test User' },
    });

    render(<UserMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(logout).toHaveBeenCalledWith({
      logoutParams: { returnTo: window.location.origin },
    });
  });
});
