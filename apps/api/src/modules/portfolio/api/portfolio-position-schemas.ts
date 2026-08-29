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

const portfolioValueSchema = Type.Union([
  availableValueSchema,
  unavailableValueSchema,
]);

const nullableTimestampSchema = Type.Union([
  Type.String({ format: 'date-time' }),
  Type.Null(),
]);

export const portfolioPositionsParamsSchema = Type.Object(
  {
    providerAccountId: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

const portfolioPositionSchema = Type.Object(
  {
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
    averageCost: portfolioValueSchema,
    currentPrice: portfolioValueSchema,
    marketValue: portfolioValueSchema,
    unrealizedPnl: portfolioValueSchema,
    realizedPnl: portfolioValueSchema,
    providerObservedAt: nullableTimestampSchema,
    retrievedAt: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
);

const freshnessSchema = Type.Union([
  Type.Object(
    { status: Type.Literal('never-synchronized') },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      status: Type.Literal('current'),
      lastSuccessfulAt: Type.String({ format: 'date-time' }),
      providerObservedAt: nullableTimestampSchema,
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      status: Type.Literal('failed'),
      lastSuccessfulAt: nullableTimestampSchema,
      providerObservedAt: nullableTimestampSchema,
      lastFailedAt: Type.String({ format: 'date-time' }),
      errorCode: Type.String(),
    },
    { additionalProperties: false },
  ),
]);

export const portfolioPositionsResponseSchema = Type.Object(
  {
    positions: Type.Array(portfolioPositionSchema),
    freshness: freshnessSchema,
  },
  { additionalProperties: false },
);

export const validationErrorResponseSchema = Type.Object(
  {
    statusCode: Type.Literal(400),
    error: Type.String(),
    message: Type.String(),
  },
  { additionalProperties: false },
);
