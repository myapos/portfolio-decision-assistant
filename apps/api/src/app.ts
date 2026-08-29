import swagger from '@fastify/swagger';
import { Type } from '@sinclair/typebox';
import Fastify, { type FastifyInstance } from 'fastify';

import type { GetPortfolioPositions } from '#modules/portfolio/public';
import { portfolioRoutes } from '#modules/portfolio/api/portfolio-routes';

export interface BuildAppOptions {
  readonly getPortfolioPositions: GetPortfolioPositions;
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
    getPortfolioPositions: options.getPortfolioPositions,
  });

  return app;
}
