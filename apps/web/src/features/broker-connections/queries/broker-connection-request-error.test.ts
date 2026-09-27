import { describe, expect, it } from 'vitest';

import {
  BrokerConnectionRequestError,
  getBrokerConnectionErrorKind,
  getBrokerConnectionResponseErrorKind,
} from '@/features/broker-connections/queries/broker-connection-request-error';

describe('broker connection request errors', () => {
  it('should classify API response failures', () => {
    expect(getBrokerConnectionResponseErrorKind(401)).toBe('authentication');
    expect(getBrokerConnectionResponseErrorKind(403)).toBe('authorization');
    expect(getBrokerConnectionResponseErrorKind(503)).toBe(
      'service-unavailable',
    );
    expect(getBrokerConnectionResponseErrorKind(500)).toBe('invalid-response');
  });

  it('should preserve known errors and sanitize unknown errors', () => {
    expect(
      getBrokerConnectionErrorKind(new BrokerConnectionRequestError('network')),
    ).toBe('network');
    expect(getBrokerConnectionErrorKind(new Error('provider detail'))).toBe(
      'unknown',
    );
  });
});
