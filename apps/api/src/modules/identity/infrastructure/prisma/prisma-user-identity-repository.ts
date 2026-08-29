import type { UserIdentityRepository } from '#modules/identity/application/ports/user-identity-repository';
import type { ExternalIdentity } from '#modules/identity/domain/authenticated-user';
import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

export class PrismaUserIdentityRepository implements UserIdentityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async resolve(identity: ExternalIdentity) {
    const externalIdentity = await this.prisma.externalIdentity.upsert({
      where: {
        provider_providerSubject: {
          provider: identity.provider,
          providerSubject: identity.providerSubject,
        },
      },
      create: {
        provider: identity.provider,
        providerSubject: identity.providerSubject,
        user: { create: {} },
      },
      update: {},
      select: { userId: true },
    });

    return { id: externalIdentity.userId };
  }
}
