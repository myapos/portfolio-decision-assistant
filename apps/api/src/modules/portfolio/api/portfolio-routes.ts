import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';

import type { AuthenticateUser } from '#modules/identity/public';
import type { GetPortfolioPositions } from '#modules/portfolio/application/get-portfolio-positions';
import type { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import type {
  PortfolioPosition,
  PortfolioValue,
} from '#modules/portfolio/domain/portfolio-position';
import {
  portfolioApiSchemas,
  portfolioPositionsParamsSchema,
  portfolioPositionsResponseSchema,
  ownedPortfolioPositionsResponseSchema,
  validationErrorResponseSchema,
  authenticationErrorResponseSchema,
  authorizationErrorResponseSchema,
  authenticationServiceUnavailableResponseSchema,
} from '#modules/portfolio/api/portfolio-position-schemas';
import type { ExactDecimal } from '#shared/domain/exact-decimal';

export interface PortfolioRoutesOptions {
  readonly authenticateUser: AuthenticateUser;
  readonly getPortfolioPositions: GetPortfolioPositions;
  readonly getOwnedPortfolioPositions?: GetOwnedPortfolioPositions;
}

export const portfolioRoutes: FastifyPluginAsyncTypebox<
  PortfolioRoutesOptions
> = async (app, options) => {
  for (const schema of portfolioApiSchemas) {
    app.addSchema(schema);
  }

  if (options.getOwnedPortfolioPositions !== undefined) {
    app.get(
      '/api/portfolio/accounts/positions',
      {
        schema: {
          operationId: 'getOwnedPortfolioPositions',
          tags: ['Portfolio'],
          summary: 'Get current positions across owned broker accounts',
          response: {
            200: Type.Ref(ownedPortfolioPositionsResponseSchema),
            401: Type.Ref(authenticationErrorResponseSchema),
            503: Type.Ref(authenticationServiceUnavailableResponseSchema),
          },
          security: [{ bearerAuth: [] }],
        },
      },
      async (request) => {
        const user = await options.authenticateUser.execute(
          request.headers.authorization,
        );
        const accounts = await options.getOwnedPortfolioPositions?.execute(
          user.id,
        );
        return {
          accounts: (accounts ?? []).map((account) => ({
            provider: account.provider,
            providerAccountId: account.providerAccountId,
            positions: account.positions.map(toResponsePosition),
            freshness: account.freshness,
          })),
        };
      },
    );
  }

  app.get(
    '/api/portfolio/providers/:provider/accounts/:providerAccountId/positions',
    {
      schema: {
        operationId: 'getPortfolioPositions',
        tags: ['Portfolio'],
        summary: 'Get current portfolio positions for a broker account',
        params: portfolioPositionsParamsSchema,
        response: {
          200: Type.Ref(portfolioPositionsResponseSchema),
          400: Type.Ref(validationErrorResponseSchema),
          401: Type.Ref(authenticationErrorResponseSchema),
          403: Type.Ref(authorizationErrorResponseSchema),
          503: Type.Ref(authenticationServiceUnavailableResponseSchema),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const user = await options.authenticateUser.execute(
        request.headers.authorization,
      );
      const result = await options.getPortfolioPositions.execute(
        user.id,
        request.params.provider,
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
    provider: position.provider,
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
