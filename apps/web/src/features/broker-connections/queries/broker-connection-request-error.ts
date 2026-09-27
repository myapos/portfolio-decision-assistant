export type BrokerConnectionRequestErrorKind =
  | 'authentication'
  | 'authorization'
  | 'service-unavailable'
  | 'invalid-response'
  | 'network'
  | 'unknown';

export class BrokerConnectionRequestError extends Error {
  readonly kind: BrokerConnectionRequestErrorKind;

  constructor(kind: BrokerConnectionRequestErrorKind, options?: ErrorOptions) {
    super('The broker connection request failed.', options);
    this.name = 'BrokerConnectionRequestError';
    this.kind = kind;
  }
}

export function getBrokerConnectionErrorKind(
  error: unknown,
): BrokerConnectionRequestErrorKind {
  return error instanceof BrokerConnectionRequestError ? error.kind : 'unknown';
}

export function getBrokerConnectionResponseErrorKind(
  status: number,
): BrokerConnectionRequestErrorKind {
  if (status === 401) return 'authentication';
  if (status === 403) return 'authorization';
  if (status === 503) return 'service-unavailable';
  return 'invalid-response';
}
