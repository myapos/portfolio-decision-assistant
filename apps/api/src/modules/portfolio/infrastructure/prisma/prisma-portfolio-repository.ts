import type {
  FailedPositionsRefresh,
  PortfolioRepository,
  SuccessfulPositionsRefresh,
} from '#modules/portfolio/application/ports/portfolio-repository';
import type {
  PortfolioPosition,
  PortfolioValue,
  PortfolioValueProvenance,
  PortfolioValueUnavailableReason,
} from '#modules/portfolio/domain/portfolio-position';
import type { PositionsFreshness } from '#modules/portfolio/domain/positions-freshness';
import {
  Prisma,
  type PortfolioPosition as PortfolioPositionRecord,
  type PositionsFreshness as PositionsFreshnessRecord,
  type PrismaClient,
} from '#shared/infrastructure/prisma/generated/client';
import type { SecurityType } from '#modules/brokers/public';
import { CurrencyCode } from '#shared/domain/currency-code';
import { ExactDecimal } from '#shared/domain/exact-decimal';

export class PrismaPortfolioRepository implements PortfolioRepository {
  readonly #prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.#prisma = prisma;
  }

  async reconcilePositions(refresh: SuccessfulPositionsRefresh): Promise<void> {
    await this.#prisma.$transaction(async (transaction) => {
      for (const position of refresh.positions) {
        const data = toPersistencePosition(position);
        await transaction.portfolioPosition.upsert({
          where: {
            provider_providerAccountId_providerInstrumentId: {
              provider: position.provider,
              providerAccountId: position.providerAccountId,
              providerInstrumentId: position.providerInstrumentId,
            },
          },
          create: data,
          update: data,
        });
      }

      await transaction.positionsFreshness.upsert({
        where: {
          provider_providerAccountId: {
            provider: refresh.provider,
            providerAccountId: refresh.providerAccountId,
          },
        },
        create: {
          provider: refresh.provider,
          providerAccountId: refresh.providerAccountId,
          status: 'current',
          lastSuccessfulAt: new Date(refresh.synchronizedAt),
          providerObservedAt: toNullableDate(refresh.providerObservedAt),
          asOfDate: refresh.asOfDate,
        },
        update: {
          status: 'current',
          lastSuccessfulAt: new Date(refresh.synchronizedAt),
          providerObservedAt: toNullableDate(refresh.providerObservedAt),
          asOfDate: refresh.asOfDate,
          lastFailedAt: null,
          errorCode: null,
        },
      });
    });
  }

  async recordPositionsRefreshFailure(
    refresh: FailedPositionsRefresh,
  ): Promise<void> {
    await this.#prisma.positionsFreshness.upsert({
      where: {
        provider_providerAccountId: {
          provider: refresh.provider,
          providerAccountId: refresh.providerAccountId,
        },
      },
      create: {
        provider: refresh.provider,
        providerAccountId: refresh.providerAccountId,
        status: 'failed',
        lastFailedAt: new Date(refresh.failedAt),
        errorCode: refresh.errorCode,
      },
      update: {
        status: 'failed',
        lastFailedAt: new Date(refresh.failedAt),
        errorCode: refresh.errorCode,
      },
    });
  }

  async getPositionsState(provider: string, providerAccountId: string) {
    return this.#prisma.$transaction(
      async (transaction) => {
        const [positionRecords, freshnessRecord] = await Promise.all([
          transaction.portfolioPosition.findMany({
            where: { provider, providerAccountId },
            orderBy: { providerInstrumentId: 'asc' },
          }),
          transaction.positionsFreshness.findUnique({
            where: {
              provider_providerAccountId: { provider, providerAccountId },
            },
          }),
        ]);

        return {
          positions: positionRecords.map(toDomainPosition),
          freshness: toDomainFreshness(freshnessRecord),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

function toDomainFreshness(
  record: PositionsFreshnessRecord | null,
): PositionsFreshness {
  if (!record) return { status: 'never-synchronized' };
  if (record.status === 'current' && record.lastSuccessfulAt) {
    return {
      status: 'current',
      lastSuccessfulAt: record.lastSuccessfulAt.toISOString(),
      providerObservedAt: record.providerObservedAt?.toISOString() ?? null,
      asOfDate: record.asOfDate,
    };
  }
  if (record.status === 'failed' && record.lastFailedAt && record.errorCode) {
    return {
      status: 'failed',
      lastSuccessfulAt: record.lastSuccessfulAt?.toISOString() ?? null,
      providerObservedAt: record.providerObservedAt?.toISOString() ?? null,
      asOfDate: record.asOfDate,
      lastFailedAt: record.lastFailedAt.toISOString(),
      errorCode: record.errorCode,
    };
  }

  throw new Error('Invalid positions freshness record');
}

function toPersistencePosition(position: PortfolioPosition) {
  return {
    provider: position.provider,
    providerAccountId: position.providerAccountId,
    providerInstrumentId: position.providerInstrumentId,
    symbol: position.symbol ?? null,
    localSymbol: position.localSymbol ?? null,
    securityType: position.securityType,
    listingExchange: position.listingExchange ?? null,
    currency: position.currency.toString(),
    quantity: new Prisma.Decimal(position.quantity.toString()),
    ...toPersistenceValue('averageCost', position.averageCost),
    ...toPersistenceValue('currentPrice', position.currentPrice),
    ...toPersistenceValue('marketValue', position.marketValue),
    ...toPersistenceValue('unrealizedPnl', position.unrealizedPnl),
    ...toPersistenceValue('realizedPnl', position.realizedPnl),
    providerObservedAt: toNullableDate(position.providerObservedAt),
    retrievedAt: new Date(position.retrievedAt),
  };
}

function toPersistenceValue(
  prefix:
    | 'averageCost'
    | 'currentPrice'
    | 'marketValue'
    | 'unrealizedPnl'
    | 'realizedPnl',
  value: PortfolioValue<ExactDecimal>,
): Record<string, Prisma.Decimal | string | null> {
  return value.availability === 'available'
    ? {
        [prefix]: new Prisma.Decimal(value.value.toString()),
        [`${prefix}Provenance`]: value.provenance,
        [`${prefix}UnavailableReason`]: null,
      }
    : {
        [prefix]: null,
        [`${prefix}Provenance`]: null,
        [`${prefix}UnavailableReason`]: value.reason,
      };
}

function toDomainPosition(record: PortfolioPositionRecord): PortfolioPosition {
  return {
    provider: record.provider,
    providerAccountId: record.providerAccountId,
    providerInstrumentId: record.providerInstrumentId,
    ...(record.symbol === null ? {} : { symbol: record.symbol }),
    ...(record.localSymbol === null ? {} : { localSymbol: record.localSymbol }),
    securityType: parseSecurityType(record.securityType),
    ...(record.listingExchange === null
      ? {}
      : { listingExchange: record.listingExchange }),
    currency: CurrencyCode.from(record.currency),
    quantity: ExactDecimal.from(record.quantity.toFixed()),
    averageCost: toDomainValue(
      record.averageCost,
      record.averageCostProvenance,
      record.averageCostUnavailableReason,
    ),
    currentPrice: toDomainValue(
      record.currentPrice,
      record.currentPriceProvenance,
      record.currentPriceUnavailableReason,
    ),
    marketValue: toDomainValue(
      record.marketValue,
      record.marketValueProvenance,
      record.marketValueUnavailableReason,
    ),
    unrealizedPnl: toDomainValue(
      record.unrealizedPnl,
      record.unrealizedPnlProvenance,
      record.unrealizedPnlUnavailableReason,
    ),
    realizedPnl: toDomainValue(
      record.realizedPnl,
      record.realizedPnlProvenance,
      record.realizedPnlUnavailableReason,
    ),
    providerObservedAt: record.providerObservedAt?.toISOString() ?? null,
    retrievedAt: record.retrievedAt.toISOString(),
  };
}

function toDomainValue(
  value: Prisma.Decimal | null,
  provenance: string | null,
  unavailableReason: string | null,
): PortfolioValue<ExactDecimal> {
  if (value !== null && provenance !== null && unavailableReason === null) {
    return {
      availability: 'available',
      value: ExactDecimal.from(value.toFixed()),
      provenance: parseProvenance(provenance),
    };
  }
  if (value === null && provenance === null && unavailableReason !== null) {
    return {
      availability: 'unavailable',
      reason: parseUnavailableReason(unavailableReason),
    };
  }
  throw new Error('Invalid persisted portfolio value');
}

function parseSecurityType(value: string): SecurityType {
  const valid: readonly string[] = [
    'stock',
    'fund',
    'bond',
    'option',
    'future',
    'forex',
    'crypto',
    'cash',
    'unknown',
  ];
  if (!valid.includes(value))
    throw new Error('Invalid persisted security type');
  return value as SecurityType;
}

function parseProvenance(value: string): PortfolioValueProvenance {
  if (
    value !== 'broker-reported' &&
    value !== 'derived' &&
    value !== 'externally-sourced'
  ) {
    throw new Error('Invalid persisted value provenance');
  }
  return value;
}

function parseUnavailableReason(
  value: string,
): PortfolioValueUnavailableReason {
  if (
    value !== 'not-reported' &&
    value !== 'not-applicable' &&
    value !== 'insufficient-data'
  ) {
    throw new Error('Invalid persisted unavailable reason');
  }
  return value;
}

function toNullableDate(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}
