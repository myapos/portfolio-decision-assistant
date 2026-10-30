import { describe, expect, it, vi } from 'vitest';

import { DisconnectIbkrFlexCredential } from '#modules/brokers/application/disconnect-ibkr-flex-credential';
import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';

describe('DisconnectIbkrFlexCredential', () => {
  it('disconnects only the selected user credential', async () => {
    const disconnect = vi.fn<IbkrFlexCredentialVault['disconnect']>(() =>
      Promise.resolve(true),
    );
    const result = await new DisconnectIbkrFlexCredential(
      vault({ disconnect }),
    ).execute('user-1');

    expect(disconnect).toHaveBeenCalledWith('user-1');
    expect(result).toEqual({ disconnected: true });
  });

  it('is idempotent when no credential remains', async () => {
    const disconnect = vi.fn<IbkrFlexCredentialVault['disconnect']>(() =>
      Promise.resolve(false),
    );
    const result = await new DisconnectIbkrFlexCredential(
      vault({ disconnect }),
    ).execute('user-1');

    expect(result).toEqual({ disconnected: false });
  });
});

function vault(
  overrides: Partial<IbkrFlexCredentialVault>,
): IbkrFlexCredentialVault {
  return {
    replace: () => Promise.resolve(),
    load: () => Promise.resolve(null),
    has: () => Promise.resolve(false),
    disconnect: () => Promise.resolve(false),
    listOwnerUserIds: () => Promise.resolve([]),
    recordAuthenticationFailure: () => Promise.resolve(),
    ...overrides,
  };
}
