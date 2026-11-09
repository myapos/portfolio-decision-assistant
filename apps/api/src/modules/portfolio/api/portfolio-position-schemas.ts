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
    cashBalances: Type.Array(
      Type.Object(
        {
          currency: Type.String({ pattern: '^[A-Z]{3}$' }),
          cash: exactDecimalSchema,
          settledCash: Type.Union([exactDecimalSchema, Type.Null()]),
          providerObservedAt: nullableTimestampSchema,
          retrievedAt: Type.String({ format: 'date-time' }),
        },
        { additionalProperties: false },
      ),
    ),
    cashFreshness: Type.Ref(positionFreshnessSchema),
    cashProvider: Type.String(),
  },
  { $id: 'OwnedPortfolioPositionsAccount', additionalProperties: false },
);

const valuationAmountSchema = Type.Union([
  Type.Object(
    {
      availability: Type.Literal('available'),
      value: exactDecimalSchema,
      currency: Type.String({ pattern: '^[A-Z]{3}$' }),
      provenance: Type.Literal('derived'),
      calculatedAt: Type.String({ format: 'date-time' }),
      earliestInputAt: nullableTimestampSchema,
      latestInputAt: nullableTimestampSchema,
      warnings: Type.Array(
        Type.Union([
          Type.Literal('stale-position-data'),
          Type.Literal('stale-cash-data'),
          Type.Literal('mixed-observation-times'),
        ]),
      ),
      exchangeRates: Type.Array(
        Type.Object(
          {
            fromCurrency: Type.String({ pattern: '^[A-Z]{3}$' }),
            toCurrency: Type.String({ pattern: '^[A-Z]{3}$' }),
            rate: exactDecimalSchema,
            observedOn: Type.String({ format: 'date' }),
            source: Type.Literal('ecb-reference-rates'),
          },
          { additionalProperties: false },
        ),
      ),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      availability: Type.Literal('unavailable'),
      currency: Type.String({ pattern: '^[A-Z]{3}$' }),
      calculatedAt: Type.String({ format: 'date-time' }),
      reasons: Type.Array(
        Type.Union([
          Type.Literal('positions-unavailable'),
          Type.Literal('market-value-unavailable'),
          Type.Literal('cash-balances-unavailable'),
          Type.Literal('exchange-rate-unavailable'),
          Type.Literal('exchange-rate-stale'),
          Type.Literal('exchange-rate-source-unavailable'),
        ]),
        { minItems: 1 },
      ),
    },
    { additionalProperties: false },
  ),
]);

export const portfolioValuationResponseSchema = Type.Object(
  {
    reportingCurrency: Type.String({ pattern: '^[A-Z]{3}$' }),
    positionSubtotal: valuationAmountSchema,
    cashSubtotal: valuationAmountSchema,
    total: valuationAmountSchema,
  },
  { $id: 'PortfolioValuationResponse', additionalProperties: false },
);

export const ownedPortfolioPositionsResponseSchema = Type.Object(
  { accounts: Type.Array(Type.Ref(ownedPortfolioPositionsAccountSchema)) },
  { $id: 'OwnedPortfolioPositionsResponse', additionalProperties: false },
);

export const portfolioReportingCurrencySchema = Type.Object(
  { reportingCurrency: Type.String({ pattern: '^[A-Z]{3}$' }) },
  { $id: 'PortfolioReportingCurrency', additionalProperties: false },
);

const portfolioSynchronizationResultSchema = Type.Union([
  Type.Object(
    {
      provider: Type.String(),
      providerAccountId: Type.String(),
      status: Type.Literal('synchronized'),
      positionCount: Type.Integer({ minimum: 0 }),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      provider: Type.String(),
      providerAccountId: Type.Optional(Type.String()),
      status: Type.Literal('failed'),
      errorCode: Type.String(),
    },
    { additionalProperties: false },
  ),
  Type.Object(
    {
      provider: Type.String(),
      status: Type.Literal('skipped'),
      reason: Type.String(),
    },
    { additionalProperties: false },
  ),
]);

export const portfolioSynchronizationStatusSchema = Type.Union(
  [
    Type.Object(
      { state: Type.Literal('idle') },
      { additionalProperties: false },
    ),
    Type.Object(
      {
        state: Type.Literal('running'),
        startedAt: Type.String({ format: 'date-time' }),
      },
      { additionalProperties: false },
    ),
    Type.Object(
      {
        state: Type.Literal('completed'),
        startedAt: Type.String({ format: 'date-time' }),
        completedAt: Type.String({ format: 'date-time' }),
        results: Type.Array(portfolioSynchronizationResultSchema),
      },
      { additionalProperties: false },
    ),
  ],
  { $id: 'PortfolioSynchronizationStatus' },
);

export const portfolioSynchronizationRequestResponseSchema = Type.Object(
  {
    disposition: Type.Union([
      Type.Literal('started'),
      Type.Literal('already-running'),
      Type.Literal('not-due'),
    ]),
    retryAfterSeconds: Type.Optional(Type.Integer({ minimum: 0 })),
    status: Type.Ref(portfolioSynchronizationStatusSchema),
  },
  {
    $id: 'PortfolioSynchronizationRequestResponse',
    additionalProperties: false,
  },
);

export const portfolioSynchronizationRequestSchema = Type.Object(
  {
    mode: Type.Union([Type.Literal('automatic'), Type.Literal('manual')]),
  },
  {
    $id: 'PortfolioSynchronizationRequest',
    additionalProperties: false,
  },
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
  portfolioValuationResponseSchema,
  portfolioReportingCurrencySchema,
  portfolioSynchronizationStatusSchema,
  portfolioSynchronizationRequestSchema,
  portfolioSynchronizationRequestResponseSchema,
  validationErrorResponseSchema,
  authenticationErrorResponseSchema,
  authorizationErrorResponseSchema,
  authenticationServiceUnavailableResponseSchema,
];
