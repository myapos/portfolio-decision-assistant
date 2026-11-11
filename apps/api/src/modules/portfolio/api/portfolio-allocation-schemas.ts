import { Type } from '@sinclair/typebox';

const plainDecimal = Type.String({
  pattern: '^-?(?:0|[1-9]\\d*)(?:\\.\\d+)?$',
});
const targetPercentage = Type.String({
  pattern: '^(?:100(?:\\.0{1,4})?|(?:\\d|[1-9]\\d)(?:\\.\\d{1,4})?)$',
  description: 'Positive percentage no greater than 100, with up to 4 decimals',
});

const targetAssetClassSchema = Type.Union([
  Type.Literal('stock'),
  Type.Literal('fund'),
  Type.Literal('bond'),
  Type.Literal('option'),
  Type.Literal('future'),
  Type.Literal('forex'),
  Type.Literal('crypto'),
  Type.Literal('cash'),
  Type.Literal('other'),
]);

const instrumentAssetClassSchema = Type.Union([
  Type.Literal('stock'),
  Type.Literal('fund'),
  Type.Literal('bond'),
  Type.Literal('option'),
  Type.Literal('future'),
  Type.Literal('forex'),
  Type.Literal('crypto'),
  Type.Literal('other'),
]);

const effectiveAssetClassSchema = Type.Union([
  targetAssetClassSchema,
  Type.Literal('unclassified'),
]);

const allocationTargetSchema = Type.Object(
  {
    assetClass: targetAssetClassSchema,
    targetPercentage,
  },
  { additionalProperties: false },
);

const classificationOverrideSchema = Type.Object(
  {
    provider: Type.String({ minLength: 1 }),
    providerAccountId: Type.String({ minLength: 1 }),
    providerInstrumentId: Type.String({ minLength: 1 }),
    assetClass: instrumentAssetClassSchema,
  },
  { additionalProperties: false },
);

const instrumentClassificationSchema = Type.Object(
  {
    provider: Type.String(),
    providerAccountId: Type.String(),
    providerInstrumentId: Type.String(),
    symbol: Type.Optional(Type.String()),
    canonicalAssetClass: Type.Union([instrumentAssetClassSchema, Type.Null()]),
    effectiveAssetClass: effectiveAssetClassSchema,
    source: Type.Union([
      Type.Literal('canonical'),
      Type.Literal('user-override'),
      Type.Literal('unclassified'),
    ]),
  },
  { additionalProperties: false },
);

export const portfolioAllocationPlanSchema = Type.Object(
  {
    targets: Type.Array(allocationTargetSchema),
    overrides: Type.Array(classificationOverrideSchema),
  },
  { $id: 'PortfolioAllocationPlan', additionalProperties: false },
);

export const portfolioAllocationResponseSchema = Type.Union(
  [
    Type.Object(
      {
        status: Type.Literal('unconfigured'),
        classifications: Type.Array(instrumentClassificationSchema),
      },
      { additionalProperties: false },
    ),
    Type.Object(
      {
        status: Type.Literal('unavailable'),
        targets: Type.Array(allocationTargetSchema),
        classifications: Type.Array(instrumentClassificationSchema),
        reasons: Type.Array(
          Type.Union([
            Type.Literal('positions-unavailable'),
            Type.Literal('market-value-unavailable'),
            Type.Literal('cash-balances-unavailable'),
            Type.Literal('exchange-rate-unavailable'),
            Type.Literal('exchange-rate-stale'),
            Type.Literal('exchange-rate-source-unavailable'),
            Type.Literal('non-positive-total'),
          ]),
          { minItems: 1 },
        ),
      },
      { additionalProperties: false },
    ),
    Type.Object(
      {
        status: Type.Literal('available'),
        currency: Type.String({ pattern: '^[A-Z]{3}$' }),
        totalValue: plainDecimal,
        categories: Type.Array(
          Type.Object(
            {
              assetClass: effectiveAssetClassSchema,
              currentValue: plainDecimal,
              currentPercentage: plainDecimal,
              targetPercentage: plainDecimal,
              driftPercentage: plainDecimal,
              concentrated: Type.Boolean(),
            },
            { additionalProperties: false },
          ),
        ),
        classifications: Type.Array(instrumentClassificationSchema),
        warnings: Type.Array(
          Type.Union([
            Type.Literal('missing-classification'),
            Type.Literal('stale-valuation'),
            Type.Literal('mixed-observation-times'),
            Type.Literal('concentration'),
          ]),
        ),
      },
      { additionalProperties: false },
    ),
  ],
  { $id: 'PortfolioAllocationResponse' },
);

export const savedPortfolioAllocationPlanSchema = Type.Object(
  { status: Type.Literal('saved') },
  { $id: 'SavedPortfolioAllocationPlan', additionalProperties: false },
);

export const portfolioAllocationApiSchemas = [
  portfolioAllocationPlanSchema,
  portfolioAllocationResponseSchema,
  savedPortfolioAllocationPlanSchema,
];
