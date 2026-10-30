import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';

export class DisconnectIbkrFlexCredential {
  constructor(private readonly vault: IbkrFlexCredentialVault) {}

  async execute(userId: string): Promise<{ readonly disconnected: boolean }> {
    if (userId.length === 0) throw new TypeError('User ID is required.');
    return { disconnected: await this.vault.disconnect(userId) };
  }
}
