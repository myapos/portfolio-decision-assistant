import { useAuth0 } from '@auth0/auth0-react';
import { RenderWhen } from '@/shared/components/render-when';

export function UserMenu() {
  const { isAuthenticated, logout, user } = useAuth0();

  return (
    <RenderWhen condition={isAuthenticated}>
      {() => (
        <div className="flex items-center gap-3">
          <RenderWhen condition={user?.name ?? user?.email}>
            {(identity) => (
              <span className="hidden text-sm text-muted-foreground sm:inline">
                {identity}
              </span>
            )}
          </RenderWhen>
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
      )}
    </RenderWhen>
  );
}
