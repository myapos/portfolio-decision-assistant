export type PortfolioRequestErrorKind =
  | 'authentication'
  | 'authorization'
  | 'service-unavailable'
  | 'invalid-response'
  | 'network'
  | 'unknown';

export class PortfolioRequestError extends Error {
  readonly kind: PortfolioRequestErrorKind;

  constructor(kind: PortfolioRequestErrorKind, options?: ErrorOptions) {
    super('The portfolio request failed.', options);
    this.name = 'PortfolioRequestError';
    this.kind = kind;
  }
}

export function getPortfolioRequestErrorKind(
  error: unknown,
): PortfolioRequestErrorKind {
  return error instanceof PortfolioRequestError ? error.kind : 'unknown';
}

export function getPortfolioResponseErrorKind(
  status: number,
): PortfolioRequestErrorKind {
  if (status === 401) return 'authentication';
  if (status === 403) return 'authorization';
  if (status === 503) return 'service-unavailable';
  return 'invalid-response';
}
