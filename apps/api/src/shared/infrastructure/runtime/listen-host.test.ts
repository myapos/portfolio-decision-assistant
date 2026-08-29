import { describe, expect, it } from 'vitest';

import { resolveLocalOnlyHost } from '#shared/infrastructure/runtime/listen-host';

describe('resolveLocalOnlyHost', () => {
  it('should default to the IPv4 loopback address', () => {
    expect(resolveLocalOnlyHost()).toBe('127.0.0.1');
  });

  it.each(['127.0.0.1', '::1', 'localhost'])(
    'should allow loopback host %s',
    (host) => {
      expect(resolveLocalOnlyHost(host)).toBe(host);
    },
  );

  it.each(['0.0.0.0', '192.168.1.10', 'api.example.com'])(
    'should reject externally reachable host %s',
    (host) => {
      expect(() => resolveLocalOnlyHost(host)).toThrow(
        'authentication and authorization are required',
      );
    },
  );
});
