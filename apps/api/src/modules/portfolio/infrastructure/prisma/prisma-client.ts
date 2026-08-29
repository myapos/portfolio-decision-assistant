import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '#shared/infrastructure/prisma/generated/client';

export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}
