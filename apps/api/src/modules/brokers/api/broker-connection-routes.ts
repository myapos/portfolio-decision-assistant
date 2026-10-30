import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { Type } from '@sinclair/typebox';

import {
  brokerConnectionStatusResponseSchema,
  disconnectIbkrFlexCredentialResponseSchema,
  ibkrFlexCredentialStatusResponseSchema,
} from '#modules/brokers/api/broker-connection-schemas';
import type { GetBrokerConnectionStatus } from '#modules/brokers/application/get-broker-connection-status';
import type { DisconnectIbkrFlexCredential } from '#modules/brokers/application/disconnect-ibkr-flex-credential';
import type { GetIbkrFlexCredentialStatus } from '#modules/brokers/application/get-ibkr-flex-credential-status';
import type { RegisterIbkrFlexCredentials } from '#modules/brokers/application/register-ibkr-flex-credentials';
import { BrokerCredentialLifecycleUnavailableError } from '#modules/brokers/application/broker-credential-lifecycle-unavailable-error';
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
  readonly registerIbkrFlexCredentials?: Pick<
    RegisterIbkrFlexCredentials,
    'execute'
  >;
  readonly disconnectIbkrFlexCredential?: Pick<
    DisconnectIbkrFlexCredential,
    'execute'
  >;
  readonly getIbkrFlexCredentialStatus?: Pick<
    GetIbkrFlexCredentialStatus,
    'execute'
  >;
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
  app.addSchema(ibkrFlexCredentialStatusResponseSchema);
  app.addSchema(disconnectIbkrFlexCredentialResponseSchema);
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

  app.get(
    '/api/broker-connections/ibkr-flex/credential',
    {
      schema: {
        operationId: 'getIbkrFlexCredentialStatus',
        tags: ['Broker connections'],
        summary: 'Check whether the current user registered IBKR Flex access',
        response: {
          200: Type.Ref(ibkrFlexCredentialStatusResponseSchema),
          401: errorResponse(401, 'Unauthorized'),
          503: errorResponse(503, 'Service Unavailable'),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const user = await options.authenticateUser.execute(
        request.headers.authorization,
      );
      return requireLifecycle(options.getIbkrFlexCredentialStatus).execute(
        user.id,
      );
    },
  );

  app.put(
    '/api/broker-connections/ibkr-flex/credential',
    {
      schema: {
        operationId: 'registerIbkrFlexCredential',
        tags: ['Broker connections'],
        summary: 'Register or replace the current user IBKR Flex credential',
        body: Type.Object(
          {
            token: Type.String({ pattern: '^\\d+$', minLength: 1 }),
            queryId: Type.String({ pattern: '^\\d+$', minLength: 1 }),
          },
          { additionalProperties: false },
        ),
        response: {
          204: Type.Null(),
          400: Type.Object({}, { additionalProperties: true }),
          401: errorResponse(401, 'Unauthorized'),
          503: errorResponse(503, 'Service Unavailable'),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request, reply) => {
      const user = await options.authenticateUser.execute(
        request.headers.authorization,
      );
      await requireLifecycle(options.registerIbkrFlexCredentials).execute(
        user.id,
        request.body,
      );
      return reply.status(204).send(null);
    },
  );

  app.delete(
    '/api/broker-connections/ibkr-flex/credential',
    {
      schema: {
        operationId: 'disconnectIbkrFlexCredential',
        tags: ['Broker connections'],
        summary: 'Disconnect the current user from IBKR Flex',
        response: {
          200: Type.Ref(disconnectIbkrFlexCredentialResponseSchema),
          401: errorResponse(401, 'Unauthorized'),
          503: errorResponse(503, 'Service Unavailable'),
        },
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      const user = await options.authenticateUser.execute(
        request.headers.authorization,
      );
      const result = await requireLifecycle(
        options.disconnectIbkrFlexCredential,
      ).execute(user.id);
      return { ...result, providerRevocationRequired: true as const };
    },
  );
};

function requireLifecycle<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new BrokerCredentialLifecycleUnavailableError();
  }
  return value;
}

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
