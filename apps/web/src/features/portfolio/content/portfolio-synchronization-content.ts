export const portfolioSynchronizationContent = {
  requesting: 'Requesting a portfolio refresh…',
  running: 'Refreshing connected broker accounts in the background…',
} as const;

export function portfolioRefreshButtonLabel({
  isRequesting,
  isRunning,
  queuedRetrySeconds,
}: {
  readonly isRequesting: boolean;
  readonly isRunning: boolean;
  readonly queuedRetrySeconds: number | undefined;
}): string {
  if (isRequesting) return 'Requesting…';
  if (queuedRetrySeconds !== undefined) return 'Refresh now';
  return isRunning ? 'Refreshing…' : 'Refresh';
}

export function queuedPortfolioRefreshMessage(seconds: number): string {
  return `Automatic refresh scheduled in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}. Select Refresh now to update immediately.`;
}
