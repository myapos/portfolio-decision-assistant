import { describe, expect, it } from 'vitest';

import {
  getPortfolioRequestErrorKind,
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';

describe('portfolio request errors', () => {
  it.each([
    [401, 'authentication'],
    [403, 'authorization'],
    [503, 'service-unavailable'],
    [400, 'invalid-response'],
  ] as const)('should classify HTTP %s as %s', (status, expected) => {
    expect(getPortfolioResponseErrorKind(status)).toBe(expected);
  });

  it('should treat an unexpected error as unknown', () => {
    expect(getPortfolioRequestErrorKind(new Error('unexpected'))).toBe(
      'unknown',
    );
    expect(
      getPortfolioRequestErrorKind(new PortfolioRequestError('network')),
    ).toBe('network');
  });
});
