import type { BrokerConnectionRequestErrorKind } from '@/features/broker-connections/queries/broker-connection-request-error';

export const ibkrConnectionContent = {
  ready: {
    title: 'IBKR Gateway connected',
    description:
      'The Gateway session is ready. Run the CPGW synchronization command to import the latest positions.',
  },
  'authentication-required': {
    title: 'IBKR login required',
    description:
      'Open the configured Client Portal Gateway address, sign in on the IBKR page, then check the connection again.',
  },
  'reauthentication-required': {
    title: 'IBKR brokerage session expired',
    description:
      'Reauthenticate the brokerage session through Client Portal Gateway, then check the connection again.',
  },
  'session-disconnected': {
    title: 'IBKR brokerage session disconnected',
    description:
      'Reopen Client Portal Gateway and restore its brokerage session, then check the connection again.',
  },
  'session-conflict': {
    title: 'Another IBKR brokerage session is active',
    description:
      'Close the competing IBKR brokerage session or use it to sign out, then reconnect Client Portal Gateway.',
  },
  unavailable: {
    title: 'IBKR Gateway is not available',
    description:
      'Start Client Portal Gateway on this computer, then check the connection again.',
  },
} as const;

export const ibkrConnectionErrorContent: Record<
  BrokerConnectionRequestErrorKind,
  { readonly title: string; readonly description: string }
> = {
  authentication: {
    title: 'Application session expired',
    description: 'Sign in to the application again before checking IBKR.',
  },
  authorization: {
    title: 'IBKR connection access denied',
    description: 'This account has not been assigned to the signed-in user.',
  },
  'service-unavailable': {
    title: 'Authentication service unavailable',
    description: 'The application could not verify access. Try again shortly.',
  },
  'invalid-response': {
    title: 'Unexpected connection response',
    description: 'The application received an invalid status response.',
  },
  network: {
    title: 'Connection check failed',
    description: 'Verify that the local API is running, then try again.',
  },
  unknown: {
    title: 'Connection check failed',
    description: 'The problem may be temporary. Try checking again.',
  },
};
