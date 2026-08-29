import { describe, expect, it, vi } from 'vitest';

import {
  AuthenticateUser,
  AuthenticationError,
} from '#modules/identity/application/authenticate-user';

describe('AuthenticateUser', () => {
  it('should resolve a validated external identity to an internal user', async () => {
    const resolve = vi.fn().mockResolvedValue({ id: 'internal-user' });
    const authenticate = new AuthenticateUser(
      {
        verify: () =>
          Promise.resolve({
            provider: 'auth0',
            providerSubject: 'auth0|subject',
          }),
      },
      { resolve },
    );

    await expect(authenticate.execute('Bearer valid')).resolves.toEqual({
      id: 'internal-user',
    });
    expect(resolve).toHaveBeenCalledWith({
      provider: 'auth0',
      providerSubject: 'auth0|subject',
    });
  });

  it('should expose a sanitized authentication error when verification fails', async () => {
    const authenticate = new AuthenticateUser(
      { verify: () => Promise.reject(new AuthenticationError()) },
      { resolve: vi.fn() },
    );

    await expect(authenticate.execute('Bearer invalid')).rejects.toEqual(
      new AuthenticationError(),
    );
  });

  it('should preserve identity persistence failures as operational errors', async () => {
    const authenticate = new AuthenticateUser(
      {
        verify: () =>
          Promise.resolve({
            provider: 'auth0',
            providerSubject: 'auth0|subject',
          }),
      },
      { resolve: () => Promise.reject(new Error('database unavailable')) },
    );

    await expect(authenticate.execute('Bearer valid')).rejects.toThrow(
      'database unavailable',
    );
  });
});
