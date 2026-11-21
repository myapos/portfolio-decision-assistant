import { useEffect, useState } from 'react';
import type { PortfolioSynchronizationStatusOutput } from '@/generated/api/portfolio-schemas.zod';
import { portfolioSynchronizationToastModel } from '@/features/portfolio/utils/portfolio-synchronization-toast-model';
import { LoadingSpinner } from '@/shared/components/loading-spinner';
import { RenderWhen } from '@/shared/components/render-when';

const toastExitDurationMs = 180;

export function PortfolioSynchronizationToast({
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
  const toast = portfolioSynchronizationToastModel({
    error,
    isRequesting,
    queuedRetrySeconds,
    status,
  });
  const [dismissedKey, setDismissedKey] = useState<string | undefined>();
  const [leavingKey, setLeavingKey] = useState<string | undefined>();
  const toastKey = toast?.key;
  const dismissAfterMs = toast?.dismissAfterMs;

  useEffect(() => {
    if (
      toastKey === undefined ||
      dismissAfterMs === undefined ||
      toastKey === dismissedKey
    )
      return;
    const timer = window.setTimeout(
      () => setLeavingKey(toastKey),
      dismissAfterMs,
    );
    return () => window.clearTimeout(timer);
  }, [dismissAfterMs, dismissedKey, toastKey]);

  useEffect(() => {
    if (leavingKey === undefined) return;
    const timer = window.setTimeout(() => {
      setDismissedKey(leavingKey);
      setLeavingKey(undefined);
    }, toastExitDurationMs);
    return () => window.clearTimeout(timer);
  }, [leavingKey]);

  return (
    <RenderWhen
      condition={toast !== undefined && toast.key !== dismissedKey && toast}
    >
      {(visibleToast) => (
        <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center sm:inset-x-auto sm:right-6 sm:justify-end">
          <div
            aria-busy={visibleToast.isBusy || undefined}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border bg-surface p-4 shadow-lg ${
              leavingKey === visibleToast.key ? 'toast-exit' : 'toast-enter'
            } ${
              visibleToast.tone === 'warning'
                ? 'border-warning/40'
                : 'border-border'
            }`}
            key={visibleToast.key}
            role={visibleToast.tone === 'warning' ? 'alert' : 'status'}
          >
            <RenderWhen condition={visibleToast.isBusy}>
              {() => <LoadingSpinner className="mt-0.5 text-accent" />}
            </RenderWhen>
            <p className="min-w-0 flex-1 text-sm font-medium">
              {visibleToast.message}
            </p>
            <button
              aria-label="Dismiss synchronization message"
              className="-m-2 min-h-11 min-w-11 rounded-md p-2 text-muted-foreground hover:text-foreground"
              onClick={() => setLeavingKey(visibleToast.key)}
              type="button"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </div>
      )}
    </RenderWhen>
  );
}
