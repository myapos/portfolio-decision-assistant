import type { PortfolioSynchronizationStatusOutput } from '@/generated/api/portfolio-schemas.zod';
import {
  portfolioSynchronizationContent,
  queuedPortfolioRefreshMessage,
} from '@/features/portfolio/content/portfolio-synchronization-content';

export interface PortfolioSynchronizationToastModel {
  readonly dismissAfterMs?: number;
  readonly isBusy: boolean;
  readonly key: string;
  readonly message: string;
  readonly tone: 'neutral' | 'warning';
}

export function portfolioSynchronizationToastModel({
  error,
  isRequesting,
  queuedRetrySeconds,
  status,
}: {
  readonly error: Error | null;
  readonly isRequesting: boolean;
  readonly queuedRetrySeconds: number | undefined;
  readonly status: PortfolioSynchronizationStatusOutput | undefined;
}): PortfolioSynchronizationToastModel | undefined {
  if (error !== null) {
    return {
      isBusy: false,
      key: `error:${error.message}`,
      message:
        'Portfolio refresh could not be requested. Saved positions remain available.',
      tone: 'warning',
    };
  }
  if (isRequesting) {
    return {
      isBusy: true,
      key: 'requesting',
      message: portfolioSynchronizationContent.requesting,
      tone: 'neutral',
    };
  }
  if (queuedRetrySeconds !== undefined) {
    return {
      isBusy: false,
      key: 'queued',
      message: queuedPortfolioRefreshMessage(queuedRetrySeconds),
      tone: 'neutral',
    };
  }
  if (status?.state === 'running') {
    return {
      isBusy: true,
      key: `running:${status.startedAt}`,
      message: portfolioSynchronizationContent.running,
      tone: 'neutral',
    };
  }
  if (status?.state !== 'completed') return undefined;
  const hasFailure = status.results.some(
    (result) =>
      result.status !== 'synchronized' &&
      !(result.status === 'skipped' && result.reason === 'not-connected'),
  );
  return {
    dismissAfterMs: hasFailure ? 8_000 : 4_000,
    isBusy: false,
    key: `completed:${status.completedAt}`,
    message: hasFailure
      ? 'Portfolio refresh finished with issues. Review the details below.'
      : 'Portfolio refresh completed.',
    tone: hasFailure ? 'warning' : 'neutral',
  };
}
