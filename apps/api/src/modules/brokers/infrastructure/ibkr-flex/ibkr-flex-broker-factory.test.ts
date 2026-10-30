import { describe, expect, it, vi } from 'vitest';

import type { BrokerAdapter } from '#modules/brokers/application/ports/broker-adapter';
import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import { IbkrFlexBrokerFactory } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-broker-factory';

describe('IbkrFlexBrokerFactory', () => {
  it('creates a broker from the credential owned by the selected user', async () => {
    const credentials = { token: '123456', queryId: '7890' };
    const load = vi.fn<IbkrFlexCredentialVault['load']>(() =>
      Promise.resolve(credentials),
    );
    const broker = {} as BrokerAdapter;
    const createBroker = vi.fn(() => broker);

    const result = await new IbkrFlexBrokerFactory(
      vault({ load }),
      createBroker,
    ).forUser('user-1');

    expect(load).toHaveBeenCalledWith('user-1');
    expect(createBroker).toHaveBeenCalledWith(credentials);
    expect(result).toBe(broker);
  });

  it('fails safely when the user has no registered credential', async () => {
    const createBroker = vi.fn();
    const factory = new IbkrFlexBrokerFactory(vault(), createBroker);

    await expect(factory.forUser('user-1')).rejects.toThrow(
      'No IBKR Flex credential is registered for this user.',
    );
    expect(createBroker).not.toHaveBeenCalled();
  });
});

function vault(
  overrides: Partial<IbkrFlexCredentialVault> = {},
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
