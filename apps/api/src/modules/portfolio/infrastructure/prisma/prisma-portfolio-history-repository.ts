import type { PrismaClient } from '#shared/infrastructure/prisma/generated/client';
import type { PortfolioHistoryRepository } from '#modules/portfolio/application/ports/portfolio-history-repository';
import type {
  PortfolioSnapshot,
  PortfolioTransaction,
  PortfolioTransactionType,
} from '#modules/portfolio/domain/portfolio-history';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

export class PrismaPortfolioHistoryRepository implements PortfolioHistoryRepository {
  readonly #historyProviderByOwnedProvider: Readonly<Record<string, string>>;
  readonly #isProviderVisible: (provider: string) => boolean;

  constructor(
    private readonly prisma: PrismaClient,
    options: {
      readonly historyProviderByOwnedProvider?: Readonly<
        Record<string, string>
      >;
      readonly isProviderVisible?: (provider: string) => boolean;
    } = {},
  ) {
    this.#historyProviderByOwnedProvider =
      options.historyProviderByOwnedProvider ?? {};
    this.#isProviderVisible = options.isProviderVisible ?? (() => true);
  }

  async reconcileTransactions(
    transactions: readonly Omit<
      PortfolioTransaction,
      'revision' | 'correctedAt'
    >[],
    synchronizedAt: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (database) => {
      for (const item of transactions) {
        const identity = {
          provider: item.provider,
          providerAccountId: item.providerAccountId,
          providerTransactionId: item.providerTransactionId,
        };
        const previous = await database.portfolioTransaction.findUnique({
          where: { provider_providerAccountId_providerTransactionId: identity },
        });
        const data = {
          type: item.type,
          effectiveAt: new Date(item.effectiveAt),
          currency: item.currency.toString(),
          amount: item.amount.toString(),
          providerObservedAt: date(item.providerObservedAt),
          retrievedAt: new Date(item.retrievedAt),
        };
        const changed =
          previous !== null &&
          (previous.type !== data.type ||
            previous.effectiveAt.getTime() !== data.effectiveAt.getTime() ||
            previous.currency !== data.currency ||
            previous.amount.toString() !== data.amount ||
            previous.providerObservedAt?.getTime() !==
              data.providerObservedAt?.getTime());
        await database.portfolioTransaction.upsert({
          where: { provider_providerAccountId_providerTransactionId: identity },
          create: { ...identity, ...data },
          update: {
            ...data,
            ...(changed
              ? {
                  revision: { increment: 1 },
                  correctedAt: new Date(synchronizedAt),
                }
              : {}),
          },
        });
      }
    });
  }

  async recordTransactionsSynchronized(
    provider: string,
    providerAccountId: string,
    synchronizedAt: string,
  ): Promise<void> {
    await this.prisma.transactionsFreshness.upsert({
      where: { provider_providerAccountId: { provider, providerAccountId } },
      create: {
        provider,
        providerAccountId,
        lastSuccessfulAt: new Date(synchronizedAt),
      },
      update: { lastSuccessfulAt: new Date(synchronizedAt) },
    });
  }

  async hasCompleteTransactionHistory(
    userId: string,
    synchronizedThrough: string,
  ): Promise<boolean> {
    const ownerships = (
      await this.prisma.portfolioAccountOwnership.findMany({
        where: { userId },
        select: { provider: true, providerAccountId: true },
      })
    ).filter(({ provider }) => this.#isProviderVisible(provider));
    if (ownerships.length === 0) return false;
    const synchronized = await this.prisma.transactionsFreshness.findMany({
      where: {
        OR: ownerships,
        lastSuccessfulAt: { gte: new Date(synchronizedThrough) },
      },
      select: { provider: true, providerAccountId: true },
    });
    const synchronizedKeys = new Set(
      synchronized.map(({ provider, providerAccountId }) =>
        accountKey(provider, providerAccountId),
      ),
    );
    return ownerships.every(({ provider, providerAccountId }) => {
      const historyProvider =
        this.#historyProviderByOwnedProvider[provider] ?? provider;
      return synchronizedKeys.has(
        accountKey(historyProvider, providerAccountId),
      );
    });
  }

  async getTransactions(userId: string, from: string, to: string) {
    const ownerships = (
      await this.prisma.portfolioAccountOwnership.findMany({
        where: { userId },
        select: { provider: true, providerAccountId: true },
      })
    ).filter(({ provider }) => this.#isProviderVisible(provider));
    if (ownerships.length === 0) return [];
    const records = await this.prisma.portfolioTransaction.findMany({
      where: {
        OR: ownerships,
        effectiveAt: { gt: new Date(from), lte: new Date(to) },
      },
      orderBy: { effectiveAt: 'asc' },
    });
    return records.map((record) => ({
      provider: record.provider,
      providerAccountId: record.providerAccountId,
      providerTransactionId: record.providerTransactionId,
      type: record.type as PortfolioTransactionType,
      effectiveAt: record.effectiveAt.toISOString(),
      currency: CurrencyCode.from(record.currency),
      amount: ExactDecimal.from(record.amount.toString()),
      providerObservedAt: record.providerObservedAt?.toISOString() ?? null,
      retrievedAt: record.retrievedAt.toISOString(),
      revision: record.revision,
      correctedAt: record.correctedAt?.toISOString() ?? null,
    }));
  }

  async appendSnapshot(snapshot: Omit<PortfolioSnapshot, 'id'>) {
    const record = await this.prisma.portfolioSnapshot.upsert({
      where: {
        userId_inputFingerprint: {
          userId: snapshot.userId,
          inputFingerprint: snapshot.inputFingerprint,
        },
      },
      create: {
        userId: snapshot.userId,
        capturedAt: new Date(snapshot.capturedAt),
        valuationAt: new Date(snapshot.valuationAt),
        value: snapshot.value.toString(),
        currency: snapshot.currency.toString(),
        earliestInputAt: date(snapshot.earliestInputAt),
        latestInputAt: date(snapshot.latestInputAt),
        exchangeRates: snapshot.exchangeRates.map((rate) => ({
          fromCurrency: rate.fromCurrency.toString(),
          toCurrency: rate.toCurrency.toString(),
          rate: rate.rate.toString(),
          observedOn: rate.observedOn,
          source: rate.source,
        })),
        inputFingerprint: snapshot.inputFingerprint,
      },
      update: {},
    });
    return toSnapshot(record);
  }

  async listSnapshots(userId: string) {
    const records = await this.prisma.portfolioSnapshot.findMany({
      where: { userId },
      orderBy: { valuationAt: 'asc' },
    });
    return records.map(toSnapshot);
  }
}

function toSnapshot(record: {
  id: string;
  userId: string;
  capturedAt: Date;
  valuationAt: Date;
  value: { toString(): string };
  currency: string;
  earliestInputAt: Date | null;
  latestInputAt: Date | null;
  exchangeRates: unknown;
  inputFingerprint: string;
}): PortfolioSnapshot {
  if (!Array.isArray(record.exchangeRates))
    throw new Error('Invalid snapshot exchange rates');
  return {
    id: record.id,
    userId: record.userId,
    capturedAt: record.capturedAt.toISOString(),
    valuationAt: record.valuationAt.toISOString(),
    value: ExactDecimal.from(record.value.toString()),
    currency: CurrencyCode.from(record.currency),
    earliestInputAt: record.earliestInputAt?.toISOString() ?? null,
    latestInputAt: record.latestInputAt?.toISOString() ?? null,
    exchangeRates: record.exchangeRates.map((value) => {
      if (typeof value !== 'object' || value === null)
        throw new Error('Invalid snapshot exchange rate');
      const item = value as Record<string, unknown>;
      if (item.source !== 'ecb-reference-rates')
        throw new Error('Invalid snapshot exchange rate source');
      return {
        fromCurrency: CurrencyCode.from(String(item.fromCurrency)),
        toCurrency: CurrencyCode.from(String(item.toCurrency)),
        rate: ExactDecimal.from(String(item.rate)),
        observedOn: String(item.observedOn),
        source: item.source,
      };
    }),
    inputFingerprint: record.inputFingerprint,
  };
}

function date(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}

function accountKey(provider: string, providerAccountId: string): string {
  return `${provider}\u0000${providerAccountId}`;
}
