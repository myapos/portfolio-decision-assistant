import { describe, expect, it, vi } from 'vitest';

import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import { RegisterIbkrFlexCredentials } from '#modules/brokers/application/register-ibkr-flex-credentials';

describe('RegisterIbkrFlexCredentials', () => {
  it('replaces the owning user credential after boundary validation', async () => {
    const replace = vi.fn<IbkrFlexCredentialVault['replace']>();
    const register = new RegisterIbkrFlexCredentials({
      replace,
      load: () => Promise.resolve(null),
      has: () => Promise.resolve(false),
      disconnect: () => Promise.resolve(false),
      listOwnerUserIds: () => Promise.resolve([]),
      recordAuthenticationFailure: () => Promise.resolve(),
    });

    await register.execute('user-1', { token: '123456', queryId: '7890' });

    expect(replace).toHaveBeenCalledWith('user-1', {
      token: '123456',
      queryId: '7890',
    });
  });

  it.each([
    [{ token: '', queryId: '123' }, 'Flex token'],
    [{ token: 'secret', queryId: '123' }, 'Flex token'],
    [{ token: '123', queryId: 'query' }, 'Flex Query ID'],
  ])(
    'rejects invalid provider credentials before persistence',
    async (input, message) => {
      const replace = vi.fn<IbkrFlexCredentialVault['replace']>();
      const register = new RegisterIbkrFlexCredentials({
        replace,
        load: () => Promise.resolve(null),
        has: () => Promise.resolve(false),
        disconnect: () => Promise.resolve(false),
        listOwnerUserIds: () => Promise.resolve([]),
        recordAuthenticationFailure: () => Promise.resolve(),
      });

      await expect(register.execute('user-1', input)).rejects.toThrow(message);
      expect(replace).not.toHaveBeenCalled();
    },
  );
});
