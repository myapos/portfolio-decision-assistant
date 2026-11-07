import type { PortfolioSynchronizationStatusOutput } from '@/generated/api/portfolio-schemas.zod';
import {
  portfolioSynchronizationContent,
  queuedPortfolioRefreshMessage,
} from '@/features/portfolio/content/portfolio-synchronization-content';

export function PortfolioSynchronizationNotice({
  error,
  isRequesting,
  queuedRetrySeconds,
  status,
}: {
  readonly error: Error | null;
  readonly isRequesting: boolean;
  readonly queuedRetrySeconds: number | undefined;
  readonly status: PortfolioSynchronizationStatusOutput | undefined;
}) {
  if (error !== null) {
    return (
      <div className="panel border-danger/40 p-4" role="alert">
        Automatic portfolio refresh could not be requested. Saved positions
        remain available.
      </div>
    );
  }
  if (isRequesting) {
    return (
      <div aria-busy="true" className="panel p-4" role="status">
        {portfolioSynchronizationContent.requesting}
      </div>
    );
  }
  if (queuedRetrySeconds !== undefined) {
    return (
      <div className="panel p-4" role="status">
        {queuedPortfolioRefreshMessage(queuedRetrySeconds)}
      </div>
    );
  }
  if (status?.state === 'running') {
    return (
      <div aria-busy="true" className="panel p-4" role="status">
        {portfolioSynchronizationContent.running}
      </div>
    );
  }
  if (status?.state !== 'completed') return null;

  const visibleResults = status.results.filter(
    (result) =>
      result.status !== 'skipped' || result.reason !== 'not-connected',
  );
  const hasFailure = visibleResults.some(
    (result) => result.status !== 'synchronized',
  );
  if (!hasFailure) return null;

  return (
    <div className="panel p-4" role="status">
      <p className="font-medium">
        Some connected broker data could not be refreshed.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {visibleResults.map((result) => (
          <li key={`${result.provider}:${accountId(result) ?? 'provider'}`}>
            {providerLabel(result.provider)}
            {accountId(result) === undefined
              ? ''
              : ` account ${accountId(result)}`}
            : {resultDescription(result)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function accountId(
  result: Extract<
    PortfolioSynchronizationStatusOutput,
    { state: 'completed' }
  >['results'][number],
): string | undefined {
  return 'providerAccountId' in result ? result.providerAccountId : undefined;
}

function resultDescription(
  result: Extract<
    PortfolioSynchronizationStatusOutput,
    { state: 'completed' }
  >['results'][number],
): string {
  if (result.status === 'synchronized') return 'updated';
  if (result.status === 'skipped') return skippedDescription(result.reason);
  return 'refresh failed; saved positions were retained';
}

function skippedDescription(reason: string | undefined): string {
  switch (reason) {
    case 'authentication-required':
    case 'reauthentication-required':
      return 'broker login is required';
    case 'session-disconnected':
      return 'broker session is disconnected';
    case 'session-conflict':
      return 'another broker session is active';
    default:
      return 'broker is currently unavailable';
  }
}

function providerLabel(provider: string): string {
  if (provider === 'alpaca-paper') return 'Alpaca';
  if (provider.startsWith('ibkr-')) return 'IBKR';
  return provider.replaceAll('-', ' ');
}
