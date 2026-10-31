import { Type } from '@sinclair/typebox';

const plainDecimalPattern = '^-?(?:0|[1-9]\\d*)(?:\\.\\d+)?$';

const exactDecimalSchema = Type.String({
  pattern: plainDecimalPattern,
  description: 'Exact base-10 value in canonical plain-decimal notation',
  examples: ['12.625934'],
});

const availableValueSchema = Type.Object(
  {
    availability: Type.Literal('available'),
    value: exactDecimalSchema,
    provenance: Type.Union([
      Type.Literal('broker-reported'),
      Type.Literal('derived'),
      Type.Literal('externally-sourced'),
    ]),
  },
  { additionalProperties: false },
);

const unavailableValueSchema = Type.Object(
  {
    availability: Type.Literal('unavailable'),
    reason: Type.Union([
      Type.Literal('not-reported'),
      Type.Literal('not-applicable'),
      Type.Literal('insufficient-data'),
    ]),
  },
  { additionalProperties: false },
);

export const positionValueSchema = Type.Union(
  [availableValueSchema, unavailableValueSchema],
  { $id: 'PositionValue' },
);

const nullableTimestampSchema = Type.Union([
  Type.String({ format: 'date-time' }),
  Type.Null(),
]);

export const portfolioPositionsParamsSchema = Type.Object(
  {
    provider: Type.String({ minLength: 1 }),
    providerAccountId: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const portfolioPositionSchema = Type.Object(
  {
    provider: Type.String(),
    providerAccountId: Type.String(),
    providerInstrumentId: Type.String(),
    symbol: Type.Optional(Type.String()),
    localSymbol: Type.Optional(Type.String()),
    securityType: Type.Union([
      Type.Literal('stock'),
      Type.Literal('fund'),
      Type.Literal('bond'),
      Type.Literal('option'),
      Type.Literal('future'),
      Type.Literal('forex'),
      Type.Literal('crypto'),
      Type.Literal('cash'),
      Type.Literal('unknown'),
    ]),
    listingExchange: Type.Optional(Type.String()),
    currency: Type.String({ pattern: '^[A-Z]{3}$' }),
    quantity: exactDecimalSchema,
    averageCost: Type.Ref(positionValueSchema),
    currentPrice: Type.Ref(positionValueSchema),
    marketValue: Type.Ref(positionValueSchema),
    unrealizedPnl: Type.Ref(positionValueSchema),
    realizedPnl: Type.Ref(positionValueSchema),
    providerObservedAt: nullableTimestampSchema,
    retrievedAt: Type.String({ format: 'date-time' }),
  },
  { $id: 'PortfolioPosition', additionalProperties: false },
);

export const positionFreshnessSchema = Type.Union(
  [
    Type.Object(
      { status: Type.Literal('never-synchronized') },
      { additionalProperties: false },
    ),
    Type.Object(
      {
        status: Type.Literal('current'),
        lastSuccessfulAt: Type.String({ format: 'date-time' }),
        providerObservedAt: nullableTimestampSchema,
        asOfDate: Type.Union([Type.String({ format: 'date' }), Type.Null()]),
      },
      { additionalProperties: false },
    ),
    Type.Object(
      {
        status: Type.Literal('failed'),
        lastSuccessfulAt: nullableTimestampSchema,
        providerObservedAt: nullableTimestampSchema,
        asOfDate: Type.Union([Type.String({ format: 'date' }), Type.Null()]),
        lastFailedAt: Type.String({ format: 'date-time' }),
        errorCode: Type.String(),
      },
      { additionalProperties: false },
    ),
  ],
  { $id: 'PositionFreshness' },
);

export const portfolioPositionsResponseSchema = Type.Object(
  {
    positions: Type.Array(Type.Ref(portfolioPositionSchema)),
    freshness: Type.Ref(positionFreshnessSchema),
  },
  { $id: 'PortfolioPositionsResponse', additionalProperties: false },
);

export const ownedPortfolioPositionsAccountSchema = Type.Object(
  {
    provider: Type.String(),
    providerAccountId: Type.String(),
    positions: Type.Array(Type.Ref(portfolioPositionSchema)),
    freshness: Type.Ref(positionFreshnessSchema),
  },
  { $id: 'OwnedPortfolioPositionsAccount', additionalProperties: false },
);

export const ownedPortfolioPositionsResponseSchema = Type.Object(
  { accounts: Type.Array(Type.Ref(ownedPortfolioPositionsAccountSchema)) },
  { $id: 'OwnedPortfolioPositionsResponse', additionalProperties: false },
);

export const validationErrorResponseSchema = Type.Object(
  {
    statusCode: Type.Literal(400),
    error: Type.String(),
    message: Type.String(),
  },
  { $id: 'ApiValidationError', additionalProperties: false },
);

export const authenticationErrorResponseSchema = Type.Object(
  {
    statusCode: Type.Literal(401),
    error: Type.Literal('Unauthorized'),
    message: Type.String(),
  },
  { $id: 'AuthenticationError', additionalProperties: false },
);

export const authorizationErrorResponseSchema = Type.Object(
  {
    statusCode: Type.Literal(403),
    error: Type.Literal('Forbidden'),
    message: Type.String(),
  },
  { $id: 'AuthorizationError', additionalProperties: false },
);

export const authenticationServiceUnavailableResponseSchema = Type.Object(
  {
    statusCode: Type.Literal(503),
    error: Type.Literal('Service Unavailable'),
    message: Type.String(),
  },
  { $id: 'AuthenticationServiceUnavailable', additionalProperties: false },
);

export const portfolioApiSchemas = [
  positionValueSchema,
  portfolioPositionSchema,
  positionFreshnessSchema,
  portfolioPositionsResponseSchema,
  ownedPortfolioPositionsAccountSchema,
  ownedPortfolioPositionsResponseSchema,
  validationErrorResponseSchema,
  authenticationErrorResponseSchema,
  authorizationErrorResponseSchema,
  authenticationServiceUnavailableResponseSchema,
];
