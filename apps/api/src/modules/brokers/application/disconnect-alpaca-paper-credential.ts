import type { AlpacaPaperCredentialVault } from '#modules/brokers/application/ports/alpaca-paper-credential-vault';

export class DisconnectAlpacaPaperCredential {
  constructor(private readonly vault: AlpacaPaperCredentialVault) {}

  async execute(userId: string): Promise<{ readonly disconnected: boolean }> {
    if (userId.length === 0) throw new TypeError('User ID is required.');
    return { disconnected: await this.vault.disconnect(userId) };
  }
}
