import type {
  AlpacaPaperCredentials,
  AlpacaPaperCredentialVault,
} from '#modules/brokers/application/ports/alpaca-paper-credential-vault';
import type { AlpacaPaperCredentialCipher } from '#modules/brokers/infrastructure/alpaca-paper/alpaca-paper-credential-cipher';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

export class PrismaAlpacaPaperCredentialVault implements AlpacaPaperCredentialVault {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cipher: AlpacaPaperCredentialCipher,
  ) {}

  async replace(
    userId: string,
    credentials: AlpacaPaperCredentials,
  ): Promise<void> {
    const encrypted = this.cipher.encrypt(userId, credentials);
    await this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.alpacaPaperCredential.findUnique({
        where: { userId },
        select: { id: true },
      });
      await transaction.alpacaPaperCredential.upsert({
        where: { userId },
        create: { userId, ...encrypted },
        update: encrypted,
      });
      await transaction.alpacaPaperCredentialAuditEvent.create({
        data: {
          userId,
          action: existing === null ? 'registered' : 'replaced',
        },
      });
    });
  }

  async load(userId: string): Promise<AlpacaPaperCredentials | null> {
    const encrypted = await this.prisma.alpacaPaperCredential.findUnique({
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

  async listOwnerUserIds(): Promise<readonly string[]> {
    const credentials = await this.prisma.alpacaPaperCredential.findMany({
      select: { userId: true },
      orderBy: { userId: 'asc' },
    });
    return credentials.map(({ userId }) => userId);
  }

  async disconnect(userId: string): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const deleted = await transaction.alpacaPaperCredential.deleteMany({
        where: { userId },
      });
      if (deleted.count === 0) return false;

      await transaction.alpacaPaperCredentialAuditEvent.create({
        data: { userId, action: 'disconnected' },
      });
      return true;
    });
  }
}
