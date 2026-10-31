import { loopbackHostnames } from '#shared/infrastructure/runtime/loopback-hostnames';

export function resolveLocalOnlyHost(configuredHost?: string): string {
  const host = configuredHost ?? '127.0.0.1';

  if (!loopbackHostnames.includes(host)) {
    throw new Error(
      'The unauthenticated API may only bind to a loopback host; authentication and authorization are required before remote exposure',
    );
  }

  return host;
}
