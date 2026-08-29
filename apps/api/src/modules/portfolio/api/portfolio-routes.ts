import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';

import type { GetPortfolioPositions } from '#modules/portfolio/application/get-portfolio-positions';
import type {
  PortfolioPosition,
  PortfolioValue,
} from '#modules/portfolio/domain/portfolio-position';
import {
  portfolioApiSchemas,
  portfolioPositionsParamsSchema,
  portfolioPositionsResponseSchema,
  validationErrorResponseSchema,
} from '#modules/portfolio/api/portfolio-position-schemas';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export interface PortfolioRoutesOptions {
  readonly getPortfolioPositions: GetPortfolioPositions;
}

export const portfolioRoutes: FastifyPluginAsyncTypebox<
  PortfolioRoutesOptions
> = async (app, options) => {
  for (const schema of portfolioApiSchemas) {
    app.addSchema(schema);
  }

  app.get(
    '/api/portfolio/accounts/:providerAccountId/positions',
    {
      schema: {
        operationId: 'getPortfolioPositions',
        tags: ['Portfolio'],
        summary: 'Get current portfolio positions for a broker account',
        params: portfolioPositionsParamsSchema,
        response: {
          200: Type.Ref(portfolioPositionsResponseSchema),
          400: Type.Ref(validationErrorResponseSchema),
        },
      },
    },
    async (request) => {
      const result = await options.getPortfolioPositions.execute(
        request.params.providerAccountId,
      );

      return {
        positions: result.positions.map(toResponsePosition),
        freshness: result.freshness,
      };
    },
  );
};

function toResponsePosition(position: PortfolioPosition) {
  return {
    providerAccountId: position.providerAccountId,
    providerInstrumentId: position.providerInstrumentId,
    ...(position.symbol === undefined ? {} : { symbol: position.symbol }),
    ...(position.localSymbol === undefined
      ? {}
      : { localSymbol: position.localSymbol }),
    securityType: position.securityType,
    ...(position.listingExchange === undefined
      ? {}
      : { listingExchange: position.listingExchange }),
    currency: position.currency.toString(),
    quantity: position.quantity.toString(),
    averageCost: toResponseValue(position.averageCost),
    currentPrice: toResponseValue(position.currentPrice),
    marketValue: toResponseValue(position.marketValue),
    unrealizedPnl: toResponseValue(position.unrealizedPnl),
    realizedPnl: toResponseValue(position.realizedPnl),
    providerObservedAt: position.providerObservedAt,
    retrievedAt: position.retrievedAt,
  };
}

function toResponseValue(value: PortfolioValue<ExactDecimal>) {
  return value.availability === 'available'
    ? {
        availability: value.availability,
        value: value.value.toString(),
        provenance: value.provenance,
      }
    : { availability: value.availability, reason: value.reason };
}
