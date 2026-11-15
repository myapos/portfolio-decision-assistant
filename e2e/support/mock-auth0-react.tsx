import { createContext, type ReactNode, useContext, useState } from 'react';

const authCookie = 'pda-e2e-authenticated';

interface MockAuthContextValue {
  readonly error: Error | undefined;
  readonly getAccessTokenSilently: () => Promise<string>;
  readonly isAuthenticated: boolean;
  readonly isLoading: boolean;
  readonly loginWithRedirect: () => Promise<void>;
  readonly logout: () => Promise<void>;
  readonly user: { readonly email: string; readonly name: string } | undefined;
}

const MockAuthContext = createContext<MockAuthContextValue | undefined>(
  undefined,
);

export function Auth0Provider({ children }: { readonly children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(readAuthCookie);

  const context: MockAuthContextValue = {
    error: undefined,
    getAccessTokenSilently: () => Promise.resolve('e2e-dummy-access-token'),
    isAuthenticated,
    isLoading: false,
    loginWithRedirect: () => {
      document.cookie = `${authCookie}=true; Path=/; Secure; SameSite=Lax`;
      setIsAuthenticated(true);
      return Promise.resolve();
    },
    logout: () => {
      document.cookie = `${authCookie}=; Max-Age=0; Path=/; Secure; SameSite=Lax`;
      setIsAuthenticated(false);
      return Promise.resolve();
    },
    user: isAuthenticated
      ? { email: 'developer@example.test', name: 'Playwright User' }
      : undefined,
  };

  return (
    <MockAuthContext.Provider value={context}>
      {children}
    </MockAuthContext.Provider>
  );
}

export function useAuth0() {
  const context = useContext(MockAuthContext);
  if (!context) throw new Error('Mock Auth0 context is unavailable');
  return context;
}

function readAuthCookie(): boolean {
  return document.cookie
    .split('; ')
    .some((cookie) => cookie === `${authCookie}=true`);
}
