const loopbackHosts = new Set(['127.0.0.1', '::1', 'localhost']);

export function resolveLocalOnlyHost(configuredHost?: string): string {
  const host = configuredHost ?? '127.0.0.1';

  if (!loopbackHosts.has(host)) {
    throw new Error(
      'The unauthenticated API may only bind to a loopback host; authentication and authorization are required before remote exposure',
    );
  }

  return host;
}
