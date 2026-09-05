import { describe, expect, it } from 'vitest';

import { readAuthConfig } from '@/features/auth/auth-config';

describe('Auth0 configuration', () => {
  it('should read complete public SPA configuration', () => {
    expect(
      readAuthConfig({
        VITE_AUTH0_DOMAIN: 'tenant.auth0.com',
        VITE_AUTH0_CLIENT_ID: 'client-id',
        VITE_AUTH0_AUDIENCE: 'https://portfolio-api',
      }),
    ).toEqual({
      cacheLocation: 'memory',
      domain: 'tenant.auth0.com',
      clientId: 'client-id',
      audience: 'https://portfolio-api',
    });
  });

  it('should reject incomplete configuration', () => {
    expect(() => readAuthConfig({})).toThrow(
      'VITE_AUTH0_DOMAIN, VITE_AUTH0_CLIENT_ID, and VITE_AUTH0_AUDIENCE are required',
    );
  });
});
