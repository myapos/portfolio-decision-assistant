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
      const auditEvents = await prisma.ibkrFlexCredentialAuditEvent.findMany({
        where: { userId: user.id },
        orderBy: { occurredAt: 'asc' },
        select: { action: true },
      });
      expect(auditEvents).toEqual([
        { action: 'registered' },
        { action: 'replaced' },
      ]);
    } finally {
      await prisma.ibkrFlexCredentialAuditEvent.deleteMany({
        where: { userId: user.id },
      });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('disconnects idempotently and records no secret-bearing audit data', async () => {
    const user = await prisma.user.create({ data: {} });
    try {
      await vault.replace(user.id, { token: '555555', queryId: '666666' });

      await expect(vault.disconnect(user.id)).resolves.toBe(true);
      await expect(vault.disconnect(user.id)).resolves.toBe(false);
      await expect(vault.load(user.id)).resolves.toBeNull();
      const auditEvents = await prisma.ibkrFlexCredentialAuditEvent.findMany({
        where: { userId: user.id },
        orderBy: { occurredAt: 'asc' },
        select: { action: true },
      });
      expect(auditEvents).toEqual([
        { action: 'registered' },
        { action: 'disconnected' },
      ]);
    } finally {
      await prisma.ibkrFlexCredentialAuditEvent.deleteMany({
        where: { userId: user.id },
      });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it('classifies concurrent first registration and replacement accurately', async () => {
    const user = await prisma.user.create({ data: {} });
    try {
      await Promise.all([
        vault.replace(user.id, { token: '111111', queryId: '222222' }),
        vault.replace(user.id, { token: '333333', queryId: '444444' }),
      ]);

      const actions = (
        await prisma.ibkrFlexCredentialAuditEvent.findMany({
          where: { userId: user.id },
          select: { action: true },
        })
      )
        .map(({ action }) => action)
        .sort();
      expect(actions).toEqual(['registered', 'replaced']);
    } finally {
      await prisma.ibkrFlexCredentialAuditEvent.deleteMany({
        where: { userId: user.id },
      });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
