import type { IbkrFlexCredentialVault } from '#modules/brokers/application/ports/ibkr-flex-credential-vault';

export class RegisterIbkrFlexCredentials {
  constructor(private readonly vault: IbkrFlexCredentialVault) {}

  async execute(
    userId: string,
    input: Readonly<{ token: string; queryId: string }>,
  ): Promise<void> {
    if (userId.length === 0) throw new TypeError('User ID is required.');
    const token = requireNumericSecret(input.token, 'Flex token');
    const queryId = requireNumericSecret(input.queryId, 'Flex Query ID');
    await this.vault.replace(userId, { token, queryId });
  }
}

function requireNumericSecret(value: string, name: string): string {
  if (!/^\d+$/u.test(value)) {
    throw new TypeError(`${name} must contain only digits.`);
  }
  return value;
}
