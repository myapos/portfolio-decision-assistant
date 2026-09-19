export type PositionsFreshness =
  | { readonly status: 'never-synchronized' }
  | {
      readonly status: 'current';
      readonly lastSuccessfulAt: string;
      readonly providerObservedAt: string | null;
      readonly asOfDate: string | null;
    }
  | {
      readonly status: 'failed';
      readonly lastSuccessfulAt: string | null;
      readonly providerObservedAt: string | null;
      readonly asOfDate: string | null;
      readonly lastFailedAt: string;
      readonly errorCode: string;
    };
