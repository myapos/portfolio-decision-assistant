import { useAuth0 } from '@auth0/auth0-react';
import type { ReactNode } from 'react';

export function AuthenticatedApp({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { error, isAuthenticated, isLoading, loginWithRedirect } = useAuth0();

  if (isLoading) {
    return <AuthStatus>Checking your secure session…</AuthStatus>;
  }

  if (error) {
    return (
      <AuthStatus role="alert">
        Authentication failed. Please reload the application and try again.
      </AuthStatus>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-20 text-center sm:px-8">
        <div className="panel px-6 py-14">
          <h1 className="text-3xl font-semibold tracking-tight">
            Your portfolio stays private
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-muted-foreground">
            Sign in securely to view the broker accounts assigned to you.
          </p>
          <button
            className="button-primary mt-7"
            onClick={() => void loginWithRedirect()}
            type="button"
          >
            Sign in
          </button>
        </div>
      </main>
    );
  }

  return children;
}

function AuthStatus({
  children,
  role = 'status',
}: {
  readonly children: ReactNode;
  readonly role?: 'alert' | 'status';
}) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-20 sm:px-8">
      <div className="panel py-14 text-center" role={role}>
        {children}
      </div>
    </main>
  );
}
