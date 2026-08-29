import { useAuth0 } from '@auth0/auth0-react';

export function UserMenu() {
  const { isAuthenticated, logout, user } = useAuth0();

  if (!isAuthenticated) return null;

  return (
    <div className="flex items-center gap-3">
      {user?.name || user?.email ? (
        <span className="hidden text-sm text-muted-foreground sm:inline">
          {user.name ?? user.email}
        </span>
      ) : null}
      <button
        className="button-secondary"
        onClick={() =>
          void logout({
            logoutParams: { returnTo: window.location.origin },
          })
        }
        type="button"
      >
        Sign out
      </button>
    </div>
  );
}
