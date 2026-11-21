import { RenderWhen } from '@/shared/components/render-when';
import { LoadingSpinner } from '@/shared/components/loading-spinner';

interface IbkrConnectionPanelProps {
  readonly title: string;
  readonly description?: string;
  readonly isFetching?: boolean;
  readonly onRetry?: () => void;
  readonly role?: 'alert' | 'status';
  readonly tone?: 'neutral' | 'warning';
}

export function IbkrConnectionPanel({
  title,
  description,
  isFetching = false,
  onRetry,
  role = 'status',
  tone = 'neutral',
}: IbkrConnectionPanelProps) {
  const isWarning = tone === 'warning';
  return (
    <div
      className={`panel flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${isWarning ? 'border-warning/35 bg-warning/10' : ''}`}
      role={role}
    >
      <div>
        <p className={isWarning ? 'font-medium text-warning' : 'font-medium'}>
          <RenderWhen condition={isWarning}>
            {() => <span aria-hidden="true">! </span>}
          </RenderWhen>
          {title}
        </p>
        <RenderWhen condition={description}>
          {(availableDescription) => (
            <p
              className={
                isWarning
                  ? 'mt-1 text-sm text-warning'
                  : 'mt-1 text-sm text-muted-foreground'
              }
            >
              {availableDescription}
            </p>
          )}
        </RenderWhen>
      </div>
      <RenderWhen condition={onRetry}>
        {(retry) => (
          <button
            className="button-secondary flex min-w-40 items-center justify-center gap-2 self-start sm:self-auto"
            disabled={isFetching}
            onClick={retry}
            type="button"
          >
            <RenderWhen condition={isFetching}>
              {() => <LoadingSpinner />}
            </RenderWhen>
            {isFetching ? 'Checking…' : 'Check connection'}
          </button>
        )}
      </RenderWhen>
    </div>
  );
}
