import type {
  IbkrFlexCredentials,
  IbkrFlexCredentialVault,
} from '#modules/brokers/application/ports/ibkr-flex-credential-vault';
import type { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

const transactionAttemptStep = 1;
const maxTransactionAttempts = 3;

export class PrismaIbkrFlexCredentialVault implements IbkrFlexCredentialVault {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cipher?: IbkrFlexCredentialCipher,
  ) {}

  async replace(
    userId: string,
    credentials: IbkrFlexCredentials,
  ): Promise<void> {
    const encrypted = this.#requireCipher().encrypt(userId, credentials);
    for (
      let attempt = transactionAttemptStep;
      attempt <= maxTransactionAttempts;
      attempt += transactionAttemptStep
    ) {
      try {
        await this.prisma.$transaction(
          async (transaction) => {
            const existing = await transaction.ibkrFlexCredential.findUnique({
              where: { userId },
              select: { id: true },
            });
            await transaction.ibkrFlexCredential.upsert({
              where: { userId },
              create: { userId, ...encrypted },
              update: encrypted,
            });
            await transaction.ibkrFlexCredentialAuditEvent.create({
              data: {
                userId,
                action: existing === null ? 'registered' : 'replaced',
              },
            });
          },
          { isolationLevel: 'Serializable' },
        );
        return;
      } catch (error) {
        if (
          !isTransactionConflict(error) ||
          attempt === maxTransactionAttempts
        ) {
          throw error;
        }
      }
    }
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
    return encrypted === null
      ? null
      : this.#requireCipher().decrypt(userId, encrypted);
  }

  async has(userId: string): Promise<boolean> {
    return (
      (await this.prisma.ibkrFlexCredential.count({ where: { userId } })) === 1
    );
  }

  async disconnect(userId: string): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const deleted = await transaction.ibkrFlexCredential.deleteMany({
        where: { userId },
      });
      if (deleted.count === 0) return false;
      await transaction.ibkrFlexCredentialAuditEvent.create({
        data: { userId, action: 'disconnected' },
      });
      return true;
    });
  }

  async listOwnerUserIds(): Promise<readonly string[]> {
    const credentials = await this.prisma.ibkrFlexCredential.findMany({
      select: { userId: true },
      orderBy: { userId: 'asc' },
    });
    return credentials.map(({ userId }) => userId);
  }

  async recordAuthenticationFailure(userId: string): Promise<void> {
    await this.prisma.ibkrFlexCredentialAuditEvent.create({
      data: { userId, action: 'authentication-failed' },
    });
  }

  #requireCipher(): IbkrFlexCredentialCipher {
    if (this.cipher === undefined) {
      throw new Error('IBKR Flex credential encryption is not configured.');
    }
    return this.cipher;
  }
}

function isTransactionConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2034'
  );
}
