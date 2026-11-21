import type { PortfolioSynchronizationStatusOutput } from '@/generated/api/portfolio-schemas.zod';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioSynchronizationNotice({
  status,
}: {
  readonly status: PortfolioSynchronizationStatusOutput | undefined;
}) {
  return (
    <RenderWhen condition={status?.state === 'completed' && status}>
      {(completedStatus) => (
        <CompletedSynchronizationNotice status={completedStatus} />
      )}
    </RenderWhen>
  );
}

function CompletedSynchronizationNotice({
  status,
}: {
  readonly status: Extract<
    PortfolioSynchronizationStatusOutput,
    { state: 'completed' }
  >;
}) {
  const visibleResults = status.results.filter(
    (result) =>
      result.status !== 'skipped' || result.reason !== 'not-connected',
  );
  const hasFailure = visibleResults.some(
    (result) => result.status !== 'synchronized',
  );
  return (
    <RenderWhen condition={hasFailure}>
      {() => (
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
      )}
    </RenderWhen>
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
