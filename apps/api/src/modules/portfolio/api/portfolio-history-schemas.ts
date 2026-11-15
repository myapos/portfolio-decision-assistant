import { Type } from '@sinclair/typebox';

const exactDecimal = Type.String({
  pattern: '^-?(?:0|[1-9]\\d*)(?:\\.\\d+)?$',
});

export const capturePortfolioSnapshotResponseSchema = Type.Union(
  [
    Type.Object(
      { status: Type.Literal('captured'), snapshotId: Type.String() },
      { additionalProperties: false },
    ),
    Type.Object(
      { status: Type.Literal('skipped'), reasons: Type.Array(Type.String()) },
      { additionalProperties: false },
    ),
  ],
  { $id: 'CapturePortfolioSnapshotResponse' },
);

export const portfolioPerformanceResponseSchema = Type.Union(
  [
    Type.Object(
      {
        status: Type.Literal('unavailable'),
        reasons: Type.Array(Type.String(), { minItems: 1 }),
      },
      { additionalProperties: false },
    ),
    Type.Object(
      {
        status: Type.Literal('available'),
        methodology: Type.Literal('modified-dietz'),
        from: Type.String({ format: 'date-time' }),
        to: Type.String({ format: 'date-time' }),
        currency: Type.String({ pattern: '^[A-Z]{3}$' }),
        beginningValue: exactDecimal,
        endingValue: exactDecimal,
        netExternalCashFlow: exactDecimal,
        returnRate: exactDecimal,
        externalFlowCount: Type.Integer({ minimum: 0 }),
        limitations: Type.Array(Type.String()),
      },
      { additionalProperties: false },
    ),
  ],
  { $id: 'PortfolioPerformanceResponse' },
);

export const portfolioHistoryApiSchemas = [
  capturePortfolioSnapshotResponseSchema,
  portfolioPerformanceResponseSchema,
] as const;
