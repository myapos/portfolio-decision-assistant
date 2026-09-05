export interface AuthConfig {
  readonly audience: string;
  readonly cacheLocation: 'memory';
  readonly clientId: string;
  readonly domain: string;
}

export interface AuthEnvironment {
  readonly VITE_AUTH0_AUDIENCE?: string;
  readonly VITE_AUTH0_CLIENT_ID?: string;
  readonly VITE_AUTH0_DOMAIN?: string;
}

export function readAuthConfig(environment: AuthEnvironment): AuthConfig {
  const domain = environment.VITE_AUTH0_DOMAIN?.trim();
  const clientId = environment.VITE_AUTH0_CLIENT_ID?.trim();
  const audience = environment.VITE_AUTH0_AUDIENCE?.trim();

  if (!domain || !clientId || !audience) {
    throw new Error(
      'VITE_AUTH0_DOMAIN, VITE_AUTH0_CLIENT_ID, and VITE_AUTH0_AUDIENCE are required',
    );
  }

  return { domain, clientId, audience, cacheLocation: 'memory' };
}
