import swagger from '@fastify/swagger';
import { Type } from '@sinclair/typebox';
import Fastify, { type FastifyInstance } from 'fastify';

import { brokerConnectionRoutes } from '#modules/brokers/api/broker-connection-routes';
import type { GetBrokerConnectionStatus } from '#modules/brokers/public';
import type {
  DisconnectIbkrFlexCredential,
  GetIbkrFlexCredentialStatus,
  RegisterIbkrFlexCredentials,
} from '#modules/brokers/public';
import { BrokerCredentialLifecycleUnavailableError } from '#modules/brokers/public';
import {
  AuthenticationError,
  IdentityProviderUnavailableError,
  type AuthenticateUser,
} from '#modules/identity/public';
import {
  PortfolioAccountAccessDeniedError,
  type PortfolioAccountAccess,
  type GetOwnedPortfolioOverview,
  type GetOwnedPortfolioPositions,
  type GetPortfolioPositions,
  type SetPortfolioReportingCurrency,
  type GetPortfolioAllocation,
  type SetPortfolioAllocationPlan,
  InvalidPortfolioAllocationPlanError,
  InvalidPortfolioContributionError,
  type RecommendPortfolioContribution,
  type GetPortfolioRebalancingGuidance,
  type CapturePortfolioSnapshot,
  type GetPortfolioPerformance,
  type GetPortfolioInsights,
} from '#modules/portfolio/public';
import {
  portfolioRoutes,
  type PortfolioRoutesOptions,
} from '#modules/portfolio/api/portfolio-routes';

export interface BuildAppOptions {
  readonly authenticateUser: AuthenticateUser;
  readonly getBrokerConnectionStatus: GetBrokerConnectionStatus;
  readonly ibkrPortfolioProviders?: ReadonlySet<string>;
  readonly getPortfolioPositions: GetPortfolioPositions;
  readonly getOwnedPortfolioOverview?: GetOwnedPortfolioOverview;
  readonly getOwnedPortfolioPositions?: GetOwnedPortfolioPositions;
  readonly setPortfolioReportingCurrency?: SetPortfolioReportingCurrency;
  readonly getPortfolioAllocation?: GetPortfolioAllocation;
  readonly setPortfolioAllocationPlan?: SetPortfolioAllocationPlan;
  readonly recommendPortfolioContribution?: RecommendPortfolioContribution;
  readonly getPortfolioRebalancingGuidance?: GetPortfolioRebalancingGuidance;
  readonly capturePortfolioSnapshot?: CapturePortfolioSnapshot;
  readonly getPortfolioPerformance?: GetPortfolioPerformance;
  readonly getPortfolioInsights?: GetPortfolioInsights;
  readonly portfolioSynchronization?: PortfolioRoutesOptions['portfolioSynchronization'];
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

export function buildApp(options: BuildAppOptions): FastifyInstance {
  const app = Fastify({
    logger: false,
  });

  void app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Portfolio Decision Assistant API',
        version: '0.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
    refResolver: {
      buildLocalReference: (schema) => schema.$id as string,
    },
  });

  app.get(
    '/health',
    {
      schema: {
        operationId: 'getHealth',
        tags: ['System'],
        response: {
          200: Type.Object(
            { status: Type.Literal('ok') },
            { additionalProperties: false },
          ),
        },
      },
    },
    async () => ({ status: 'ok' as const }),
  );

  void app.register(portfolioRoutes, {
    authenticateUser: options.authenticateUser,
    getPortfolioPositions: options.getPortfolioPositions,
    ...(options.getOwnedPortfolioOverview === undefined
      ? {}
      : { getOwnedPortfolioOverview: options.getOwnedPortfolioOverview }),
    ...(options.getOwnedPortfolioPositions === undefined
      ? {}
      : { getOwnedPortfolioPositions: options.getOwnedPortfolioPositions }),
    ...(options.setPortfolioReportingCurrency === undefined
      ? {}
      : {
          setPortfolioReportingCurrency: options.setPortfolioReportingCurrency,
        }),
    ...(options.getPortfolioAllocation === undefined
      ? {}
      : { getPortfolioAllocation: options.getPortfolioAllocation }),
    ...(options.setPortfolioAllocationPlan === undefined
      ? {}
      : { setPortfolioAllocationPlan: options.setPortfolioAllocationPlan }),
    ...(options.recommendPortfolioContribution === undefined
      ? {}
      : {
          recommendPortfolioContribution:
            options.recommendPortfolioContribution,
        }),
    ...(options.getPortfolioRebalancingGuidance === undefined
      ? {}
      : {
          getPortfolioRebalancingGuidance:
            options.getPortfolioRebalancingGuidance,
        }),
    ...(options.capturePortfolioSnapshot === undefined
      ? {}
      : { capturePortfolioSnapshot: options.capturePortfolioSnapshot }),
    ...(options.getPortfolioPerformance === undefined
      ? {}
      : { getPortfolioPerformance: options.getPortfolioPerformance }),
    ...(options.getPortfolioInsights === undefined
      ? {}
      : { getPortfolioInsights: options.getPortfolioInsights }),
    ...(options.portfolioSynchronization === undefined
      ? {}
      : { portfolioSynchronization: options.portfolioSynchronization }),
  });

  void app.register(brokerConnectionRoutes, {
    authenticateUser: options.authenticateUser,
    getBrokerConnectionStatus: options.getBrokerConnectionStatus,
    ibkrPortfolioProviders: options.ibkrPortfolioProviders ?? new Set<string>(),
    portfolioAccountAccess: options.portfolioAccountAccess,
    ...(options.registerIbkrFlexCredentials === undefined
      ? {}
      : { registerIbkrFlexCredentials: options.registerIbkrFlexCredentials }),
    ...(options.disconnectIbkrFlexCredential === undefined
      ? {}
      : { disconnectIbkrFlexCredential: options.disconnectIbkrFlexCredential }),
    ...(options.getIbkrFlexCredentialStatus === undefined
      ? {}
      : {
          getIbkrFlexCredentialStatus: options.getIbkrFlexCredentialStatus,
        }),
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AuthenticationError) {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Authentication required',
      });
    }
    if (error instanceof PortfolioAccountAccessDeniedError) {
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Portfolio account access denied',
      });
    }
    if (error instanceof IdentityProviderUnavailableError) {
      return reply.status(503).send({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Authentication service unavailable',
      });
    }
    if (error instanceof BrokerCredentialLifecycleUnavailableError) {
      return reply.status(503).send({
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Broker credential service unavailable',
      });
    }
    if (error instanceof InvalidPortfolioAllocationPlanError) {
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: error.message,
      });
    }
    if (error instanceof InvalidPortfolioContributionError) {
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: error.message,
      });
    }
    if (typeof error === 'object' && error !== null && 'validation' in error) {
      return reply.send(error);
    }

    return reply.status(500).send({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred',
    });
  });

  return app;
}
