import type {
  IbkrFlexCredentials,
  IbkrFlexCredentialVault,
} from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import type { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

export class PrismaIbkrFlexCredentialVault implements IbkrFlexCredentialVault {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cipher: IbkrFlexCredentialCipher,
  ) {}

  async replace(
    userId: string,
    credentials: IbkrFlexCredentials,
  ): Promise<void> {
    const encrypted = this.cipher.encrypt(userId, credentials);
    await this.prisma.ibkrFlexCredential.upsert({
      where: { userId },
      create: { userId, ...encrypted },
      update: encrypted,
    });
  }

  async load(userId: string): Promise<IbkrFlexCredentials | null> {
    const encrypted = await this.prisma.ibkrFlexCredential.findUnique({
      where: { userId },
      select: {
        ciphertext: true,
        nonce: true,
        authenticationTag: true,
        keyVersion: true,
      },
    });
    return encrypted === null ? null : this.cipher.decrypt(userId, encrypted);
  }
}
