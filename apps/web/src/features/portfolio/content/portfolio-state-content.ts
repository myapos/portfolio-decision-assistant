import type { PortfolioRequestErrorKind } from '@/features/portfolio/queries/portfolio-request-error';

export const emptyPortfolioContent = {
  current: {
    eyebrow: 'Portfolio imported',
    title: 'No open positions',
    description:
      'The latest imported broker report contains no holdings for this account.',
    note: 'Positions will appear here after a future broker synchronization reports them.',
  },
  failed: {
    eyebrow: 'Portfolio unavailable',
    title: 'No positions to display',
    description:
      'The latest synchronization failed and there is no previously imported position data to show.',
    note: 'Resolve the broker connection issue, then run synchronization again.',
  },
  'never-synchronized': {
    eyebrow: 'Portfolio not synchronized',
    title: 'Waiting for the first synchronization',
    description:
      'This account is connected, but no successful position synchronization has been recorded yet.',
    note: 'Positions will appear here after the first successful broker synchronization.',
  },
} as const;

export const portfolioErrorContent: Record<
  PortfolioRequestErrorKind,
  {
    readonly eyebrow: string;
    readonly title: string;
    readonly description: string;
    readonly note: string;
  }
> = {
  authentication: {
    eyebrow: 'Authentication required',
    title: 'Your session could not be verified',
    description:
      'The application could not obtain or validate access to the portfolio service.',
    note: 'Try again. If the problem continues, sign out and sign in again.',
  },
  authorization: {
    eyebrow: 'Access denied',
    title: 'This portfolio is not available to your account',
    description:
      'You are signed in, but your application user has not been granted access to this broker account.',
    note: 'Verify the local account ownership configuration before retrying.',
  },
  'service-unavailable': {
    eyebrow: 'Service unavailable',
    title: 'Portfolio service is temporarily unavailable',
    description:
      'The authentication or portfolio service could not complete the request.',
    note: 'Wait briefly, then try the request again.',
  },
  'invalid-response': {
    eyebrow: 'Data problem',
    title: 'Portfolio data could not be read',
    description:
      'The service responded, but its data did not match the expected portfolio contract.',
    note: 'Retry once. If the problem continues, inspect the API logs.',
  },
  network: {
    eyebrow: 'Connection problem',
    title: 'Positions could not be loaded',
    description:
      'The application could not reach the portfolio API. The problem may be temporary.',
    note: 'Verify that the API is running, then try again.',
  },
  unknown: {
    eyebrow: 'Unexpected problem',
    title: 'Positions could not be loaded',
    description: 'The portfolio request ended unexpectedly.',
    note: 'Try again. If the problem continues, inspect the application logs.',
  },
};
