import { afterAll, describe, expect, it } from 'vitest';

import { IbkrFlexCredentialCipher } from '#modules/brokers/infrastructure/ibkr-flex/ibkr-flex-credential-cipher';
import { PrismaIbkrFlexCredentialVault } from '#modules/brokers/infrastructure/ibkr-flex/prisma-ibkr-flex-credential-vault';
import { createPrismaClient } from '#shared/infrastructure/prisma/prisma-client';

const databaseUrl = process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('PrismaIbkrFlexCredentialVault', () => {
  const prisma = createPrismaClient(databaseUrl ?? 'not-used');
  const cipher = new IbkrFlexCredentialCipher({
    keyBase64: Buffer.alloc(32, 9).toString('base64'),
    keyVersion: 'test-v1',
  });
  const vault = new PrismaIbkrFlexCredentialVault(prisma, cipher);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('replaces and decrypts only the owning user credential', async () => {
    const user = await prisma.user.create({ data: {} });
    try {
      await vault.replace(user.id, { token: '111111', queryId: '222222' });
      await vault.replace(user.id, { token: '333333', queryId: '444444' });

      await expect(vault.load(user.id)).resolves.toEqual({
        token: '333333',
        queryId: '444444',
      });
      const stored = await prisma.ibkrFlexCredential.findUniqueOrThrow({
        where: { userId: user.id },
      });
      expect(Buffer.from(stored.ciphertext).toString('utf8')).not.toContain(
        '333333',
      );
      expect(stored.keyVersion).toBe('test-v1');
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
