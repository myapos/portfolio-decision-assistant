import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';

import { brokerConnectionStatusResponseSchema } from '#modules/brokers/api/broker-connection-schemas';
import type { GetBrokerConnectionStatus } from '#modules/brokers/application/get-broker-connection-status';
import type { AuthenticateUser } from '#modules/identity/public';
import {
  PortfolioAccountAccessDeniedError,
  type PortfolioAccountAccess,
} from '#modules/portfolio/public';

export interface BrokerConnectionRoutesOptions {
  readonly authenticateUser: AuthenticateUser;
  readonly getBrokerConnectionStatus: GetBrokerConnectionStatus;
  readonly ibkrPortfolioProviders: ReadonlySet<string>;
  readonly portfolioAccountAccess: PortfolioAccountAccess;
}

const connectionStatusParamsSchema = Type.Object(
  {
    portfolioProvider: Type.String({ minLength: 1, maxLength: 64 }),
    providerAccountId: Type.String({ minLength: 1, maxLength: 128 }),
  },
  { additionalProperties: false },
);

export const brokerConnectionRoutes: FastifyPluginAsyncTypebox<
  BrokerConnectionRoutesOptions
> = async (app, options) => {
  app.addSchema(brokerConnectionStatusResponseSchema);
  app.get(
    '/api/broker-connections/ibkr/providers/:portfolioProvider/accounts/:providerAccountId/status',
    {
      schema: {
        operationId: 'getIbkrConnectionStatus',
        tags: ['Broker connections'],
        summary: 'Check the local IBKR Client Portal Gateway connection',
        params: connectionStatusParamsSchema,
        response: {
          200: Type.Ref(brokerConnectionStatusResponseSchema),
          401: errorResponse(401, 'Unauthorized'),
          403: errorResponse(403, 'Forbidden'),
          503: errorResponse(503, 'Service Unavailable'),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const user = await options.authenticateUser.execute(
        request.headers.authorization,
      );
      const canRead = await options.portfolioAccountAccess.canRead(
        user.id,
        request.params.portfolioProvider,
        request.params.providerAccountId,
      );
      const isIbkrAccount = options.ibkrPortfolioProviders.has(
        request.params.portfolioProvider,
      );
      if (!canRead || !isIbkrAccount)
        throw new PortfolioAccountAccessDeniedError();

      const status = await options.getBrokerConnectionStatus.execute();
      return { provider: 'ibkr' as const, ...status };
    },
  );
};

function errorResponse(
  statusCode: 401 | 403 | 503,
  error: 'Forbidden' | 'Service Unavailable' | 'Unauthorized',
) {
  return Type.Object(
    {
      statusCode: Type.Literal(statusCode),
      error: Type.Literal(error),
      message: Type.String(),
    },
    { additionalProperties: false },
  );
}
