import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { Type, type Static } from '@sinclair/typebox';

import type { AuthenticateUser } from '#modules/identity/public';
import type { GetPortfolioPositions } from '#modules/portfolio/application/get-portfolio-positions';
import type { GetOwnedPortfolioOverview } from '#modules/portfolio/application/get-owned-portfolio-overview';
import type { GetOwnedPortfolioPositions } from '#modules/portfolio/application/get-owned-portfolio-positions';
import type { SetPortfolioReportingCurrency } from '#modules/portfolio/application/set-portfolio-reporting-currency';
import type { GetPortfolioAllocation } from '#modules/portfolio/application/get-portfolio-allocation';
import type { SetPortfolioAllocationPlan } from '#modules/portfolio/application/set-portfolio-allocation-plan';
import type { RecommendPortfolioContribution } from '#modules/portfolio/application/recommend-portfolio-contribution';
import type { GetPortfolioRebalancingGuidance } from '#modules/portfolio/application/get-portfolio-rebalancing-guidance';
import type { CapturePortfolioSnapshot } from '#modules/portfolio/application/capture-portfolio-snapshot';
import type { GetPortfolioPerformance } from '#modules/portfolio/application/get-portfolio-performance';
import type { GetPortfolioInsights } from '#modules/portfolio/application/get-portfolio-insights';
import type {
  AllocationAssetClass,
  InstrumentAllocationAssetClass,
} from '#modules/portfolio/domain/portfolio-allocation';
import type {
  PortfolioPosition,
  PortfolioValue,
} from '#modules/portfolio/domain/portfolio-position';
import {
  portfolioApiSchemas,
  portfolioPositionsParamsSchema,
  portfolioPositionsResponseSchema,
  ownedPortfolioPositionsResponseSchema,
  portfolioReportingCurrencySchema,
  portfolioValuationResponseSchema,
  portfolioSynchronizationStatusSchema,
  portfolioSynchronizationRequestSchema,
  portfolioSynchronizationRequestResponseSchema,
  validationErrorResponseSchema,
  authenticationErrorResponseSchema,
  authorizationErrorResponseSchema,
  authenticationServiceUnavailableResponseSchema,
} from '#modules/portfolio/api/portfolio-position-schemas';
import {
  portfolioAllocationApiSchemas,
  portfolioAllocationPlanSchema,
  portfolioAllocationResponseSchema,
  portfolioContributionRecommendationSchema,
  portfolioContributionRequestSchema,
  portfolioRebalancingGuidanceSchema,
  portfolioInsightsResponseSchema,
  savedPortfolioAllocationPlanSchema,
} from '#modules/portfolio/api/portfolio-allocation-schemas';
import {
  capturePortfolioSnapshotResponseSchema,
  portfolioHistoryApiSchemas,
  portfolioPerformanceResponseSchema,
} from '#modules/portfolio/api/portfolio-history-schemas';
import { ExactDecimal } from '#shared/domain/exact-decimal';

export interface PortfolioRoutesOptions {
  readonly authenticateUser: AuthenticateUser;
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
  readonly portfolioSynchronization?: {
    request(
      userId: string,
      options?: { readonly bypassMinimumInterval?: boolean },
    ): Static<typeof portfolioSynchronizationRequestResponseSchema>;
    status(userId: string): Static<typeof portfolioSynchronizationStatusSchema>;
  };
}

export const portfolioRoutes: FastifyPluginAsyncTypebox<
  PortfolioRoutesOptions
> = async (app, options) => {
  for (const schema of portfolioApiSchemas) {
    app.addSchema(schema);
  }
  for (const schema of portfolioAllocationApiSchemas) {
    app.addSchema(schema);
  }
  for (const schema of portfolioHistoryApiSchemas) app.addSchema(schema);

  if (options.capturePortfolioSnapshot !== undefined) {
    app.post(
      '/api/portfolio/snapshots',
      {
        schema: {
          operationId: 'capturePortfolioSnapshot',
          tags: ['Portfolio'],
          summary: 'Capture an immutable coherent portfolio valuation snapshot',
          response: {
            200: Type.Ref(capturePortfolioSnapshotResponseSchema),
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
        const result = await options.capturePortfolioSnapshot!.execute(user.id);
        return result.status === 'captured'
          ? result
          : { ...result, reasons: [...result.reasons] };
      },
    );
  }

  if (options.getPortfolioPerformance !== undefined) {
    app.get(
      '/api/portfolio/performance',
      {
        schema: {
          operationId: 'getPortfolioPerformance',
          tags: ['Portfolio'],
          summary: 'Get the Modified Dietz return across coherent snapshots',
          response: {
            200: Type.Ref(portfolioPerformanceResponseSchema),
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
        const result = await options.getPortfolioPerformance!.execute(user.id);
        return result.status === 'unavailable'
          ? { ...result, reasons: [...result.reasons] }
          : {
              ...result,
              beginningValue: result.beginningValue.toString(),
              endingValue: result.endingValue.toString(),
              netExternalCashFlow: result.netExternalCashFlow.toString(),
              returnRate: result.returnRate.toString(),
              limitations: [...result.limitations],
            };
      },
    );
  }

  if (options.getPortfolioAllocation !== undefined) {
    app.get(
      '/api/portfolio/allocation',
      {
        schema: {
          operationId: 'getPortfolioAllocation',
          tags: ['Portfolio'],
          summary: 'Get current allocation and drift from configured targets',
          response: {
            200: Type.Ref(portfolioAllocationResponseSchema),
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
        return toResponseAllocation(
          await options.getPortfolioAllocation!.execute(user.id),
        );
      },
    );
  }

  if (options.getPortfolioInsights !== undefined) {
    app.get(
      '/api/portfolio/insights',
      {
        schema: {
          operationId: 'getPortfolioInsights',
          tags: ['Portfolio'],
          summary: 'Get deterministic explainable portfolio insights',
          response: {
            200: Type.Ref(portfolioInsightsResponseSchema),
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
        const result = await options.getPortfolioInsights!.execute(user.id);
        return {
          ...result,
          insights: result.insights.map((insight) => ({
            ...insight,
            evidence: [...insight.evidence],
          })),
          limitations: [...result.limitations],
        };
      },
    );
  }

  if (options.setPortfolioAllocationPlan !== undefined) {
    app.put(
      '/api/portfolio/allocation-plan',
      {
        schema: {
          operationId: 'setPortfolioAllocationPlan',
          tags: ['Portfolio'],
          summary: 'Replace allocation targets and classification overrides',
          body: Type.Ref(portfolioAllocationPlanSchema),
          response: {
            200: Type.Ref(savedPortfolioAllocationPlanSchema),
            400: Type.Ref(validationErrorResponseSchema),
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
        await options.setPortfolioAllocationPlan!.execute(user.id, {
          targets: request.body.targets.map((target) => ({
            assetClass: target.assetClass as AllocationAssetClass,
            targetPercentage: ExactDecimal.from(target.targetPercentage),
          })),
          overrides: request.body.overrides.map((override) => ({
            ...override,
            assetClass: override.assetClass as InstrumentAllocationAssetClass,
          })),
        });
        return { status: 'saved' as const };
      },
    );
  }

  if (options.recommendPortfolioContribution !== undefined) {
    app.post(
      '/api/portfolio/contribution-recommendation',
      {
        schema: {
          operationId: 'recommendPortfolioContribution',
          tags: ['Portfolio'],
          summary:
            'Recommend how a hypothetical contribution could reduce allocation drift',
          body: Type.Ref(portfolioContributionRequestSchema),
          response: {
            200: Type.Ref(portfolioContributionRecommendationSchema),
            400: Type.Ref(validationErrorResponseSchema),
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
        return toResponseContributionRecommendation(
          await options.recommendPortfolioContribution!.execute(
            user.id,
            ExactDecimal.from(request.body.contributionAmount),
          ),
        );
      },
    );
  }

  if (options.getPortfolioRebalancingGuidance !== undefined) {
    app.get(
      '/api/portfolio/rebalancing-guidance',
      {
        schema: {
          operationId: 'getPortfolioRebalancingGuidance',
          tags: ['Portfolio'],
          summary:
            'Get read-only asset-class guidance for reaching allocation targets',
          response: {
            200: Type.Ref(portfolioRebalancingGuidanceSchema),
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
        return toResponseRebalancingGuidance(
          await options.getPortfolioRebalancingGuidance!.execute(user.id),
        );
      },
    );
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
            cashBalances: account.cashBalances.map((balance) => ({
              currency: balance.currency.toString(),
              cash: balance.cash.toString(),
              settledCash: balance.settledCash?.toString() ?? null,
              providerObservedAt: balance.providerObservedAt,
              retrievedAt: balance.retrievedAt,
            })),
            cashFreshness: account.cashFreshness,
            cashProvider: account.cashProvider,
          })),
        };
      },
    );
  }

  if (options.getOwnedPortfolioOverview !== undefined) {
    app.get(
      '/api/portfolio/valuation',
      {
        schema: {
          operationId: 'getPortfolioValuation',
          tags: ['Portfolio'],
          summary: 'Get current portfolio position and cash valuation',
          response: {
            200: Type.Ref(portfolioValuationResponseSchema),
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
        const overview = await options.getOwnedPortfolioOverview?.execute(
          user.id,
        );
        return toResponseValuation(overview!.valuation);
      },
    );
  }

  if (options.setPortfolioReportingCurrency !== undefined) {
    app.put(
      '/api/portfolio/valuation-preference',
      {
        schema: {
          operationId: 'setPortfolioReportingCurrency',
          tags: ['Portfolio'],
          summary: 'Set the reporting currency used for portfolio valuation',
          body: Type.Ref(portfolioReportingCurrencySchema),
          response: {
            200: Type.Ref(portfolioReportingCurrencySchema),
            400: Type.Ref(validationErrorResponseSchema),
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
        await options.setPortfolioReportingCurrency?.execute(
          user.id,
          request.body.reportingCurrency,
        );
        return { reportingCurrency: request.body.reportingCurrency };
      },
    );
  }

  if (options.portfolioSynchronization !== undefined) {
    const portfolioSynchronization = options.portfolioSynchronization;
    app.post(
      '/api/portfolio/synchronization',
      {
        schema: {
          operationId: 'requestPortfolioSynchronization',
          tags: ['Portfolio'],
          summary: 'Request a background refresh of connected broker accounts',
          body: Type.Ref(portfolioSynchronizationRequestSchema),
          response: {
            202: Type.Ref(portfolioSynchronizationRequestResponseSchema),
            401: Type.Ref(authenticationErrorResponseSchema),
            503: Type.Ref(authenticationServiceUnavailableResponseSchema),
          },
          security: [{ bearerAuth: [] }],
        },
      },
      async (request, reply) => {
        const user = await options.authenticateUser.execute(
          request.headers.authorization,
        );
        return reply.status(202).send(
          portfolioSynchronization.request(user.id, {
            bypassMinimumInterval: request.body.mode === 'manual',
          }),
        );
      },
    );

    app.get(
      '/api/portfolio/synchronization',
      {
        schema: {
          operationId: 'getPortfolioSynchronizationStatus',
          tags: ['Portfolio'],
          summary: 'Get the current background portfolio refresh status',
          response: {
            200: Type.Ref(portfolioSynchronizationStatusSchema),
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
        return portfolioSynchronization.status(user.id);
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

function toResponseValuation(
  valuation: Awaited<
    ReturnType<GetOwnedPortfolioOverview['execute']>
  >['valuation'],
) {
  return {
    reportingCurrency: valuation.reportingCurrency.toString(),
    positionSubtotal: toResponseValuationAmount(valuation.positionSubtotal),
    cashSubtotal: toResponseValuationAmount(valuation.cashSubtotal),
    total: toResponseValuationAmount(valuation.total),
  };
}

function toResponseValuationAmount(
  amount: Awaited<
    ReturnType<GetOwnedPortfolioOverview['execute']>
  >['valuation']['total'],
) {
  return amount.availability === 'unavailable'
    ? {
        availability: amount.availability,
        currency: amount.currency.toString(),
        calculatedAt: amount.calculatedAt,
        reasons: [...amount.reasons],
      }
    : {
        availability: amount.availability,
        value: amount.value.toString(),
        currency: amount.currency.toString(),
        provenance: amount.provenance,
        calculatedAt: amount.calculatedAt,
        earliestInputAt: amount.earliestInputAt,
        latestInputAt: amount.latestInputAt,
        warnings: [...amount.warnings],
        exchangeRates: amount.exchangeRates.map((rate) => ({
          fromCurrency: rate.fromCurrency.toString(),
          toCurrency: rate.toCurrency.toString(),
          rate: rate.rate.toString(),
          observedOn: rate.observedOn,
          source: rate.source,
        })),
      };
}

function toResponseAllocation(
  allocation: Awaited<ReturnType<GetPortfolioAllocation['execute']>>,
) {
  if (allocation.status === 'unconfigured') {
    return {
      ...allocation,
      classifications: [...allocation.classifications],
    };
  }
  if (allocation.status === 'unavailable') {
    return {
      ...allocation,
      classifications: [...allocation.classifications],
      reasons: [...allocation.reasons],
      targets: allocation.targets.map((target) => ({
        assetClass: target.assetClass,
        targetPercentage: target.targetPercentage.toString(),
      })),
    };
  }
  return {
    ...allocation,
    classifications: [...allocation.classifications],
    warnings: [...allocation.warnings],
    totalValue: allocation.totalValue.toString(),
    categories: allocation.categories.map((category) => ({
      ...category,
      currentValue: category.currentValue.toString(),
      currentPercentage: category.currentPercentage.toString(),
      targetPercentage: category.targetPercentage.toString(),
      driftPercentage: category.driftPercentage.toString(),
    })),
  };
}

function toResponseContributionRecommendation(
  recommendation: Awaited<
    ReturnType<RecommendPortfolioContribution['execute']>
  >,
) {
  if (recommendation.status !== 'available') {
    return recommendation.status === 'unavailable'
      ? { ...recommendation, reasons: [...recommendation.reasons] }
      : recommendation;
  }
  return {
    ...recommendation,
    contributionAmount: recommendation.contributionAmount.toString(),
    portfolioValueBefore: recommendation.portfolioValueBefore.toString(),
    portfolioValueAfter: recommendation.portfolioValueAfter.toString(),
    recommendations: recommendation.recommendations.map((item) => ({
      ...item,
      currentPercentage: item.currentPercentage.toString(),
      targetPercentage: item.targetPercentage.toString(),
      recommendedContribution: item.recommendedContribution.toString(),
      estimatedPercentage: item.estimatedPercentage.toString(),
      estimatedDriftPercentage: item.estimatedDriftPercentage.toString(),
    })),
    warnings: [...recommendation.warnings],
    limitations: [...recommendation.limitations],
  };
}

function toResponseRebalancingGuidance(
  guidance: Awaited<ReturnType<GetPortfolioRebalancingGuidance['execute']>>,
) {
  if (guidance.status !== 'available') {
    return guidance.status === 'unavailable'
      ? { ...guidance, reasons: [...guidance.reasons] }
      : guidance;
  }
  return {
    ...guidance,
    portfolioValue: guidance.portfolioValue.toString(),
    recommendations: guidance.recommendations.map((item) => ({
      ...item,
      amount: item.amount.toString(),
      currentValue: item.currentValue.toString(),
      targetValue: item.targetValue.toString(),
      currentPercentage: item.currentPercentage.toString(),
      targetPercentage: item.targetPercentage.toString(),
    })),
    warnings: [...guidance.warnings],
    limitations: [...guidance.limitations],
  };
}
