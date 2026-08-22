export type BrokerErrorCode =
  | 'AUTHENTICATION'
  | 'AUTHORIZATION'
  | 'RATE_LIMIT'
  | 'TRANSIENT'
  | 'UNSUPPORTED_CAPABILITY'
  | 'INVALID_BROKER_DATA'
  | 'BROKER_UNAVAILABLE';

export class BrokerIntegrationError extends Error {
  readonly code: BrokerErrorCode;
  readonly retryable: boolean;

  constructor(
    code: BrokerErrorCode,
    message: string,
    options: Readonly<{ retryable: boolean; cause?: unknown }>,
  ) {
    super(
      message,
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = 'BrokerIntegrationError';
    this.code = code;
    this.retryable = options.retryable;
  }
}
