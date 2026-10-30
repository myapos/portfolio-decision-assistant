import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';

export class GetIbkrFlexCredentialStatus {
  constructor(private readonly vault: IbkrFlexCredentialVault) {}

  async execute(userId: string): Promise<{ readonly registered: boolean }> {
    if (userId.length === 0) throw new TypeError('User ID is required.');
    return { registered: await this.vault.has(userId) };
  }
}
