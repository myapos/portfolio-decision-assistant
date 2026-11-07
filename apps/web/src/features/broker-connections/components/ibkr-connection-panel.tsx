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
          {isWarning ? <span aria-hidden="true">! </span> : null}
          {title}
        </p>
        {description ? (
          <p
            className={
              isWarning
                ? 'mt-1 text-sm text-warning'
                : 'mt-1 text-sm text-muted-foreground'
            }
          >
            {description}
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <button
          className="button-secondary self-start sm:self-auto"
          disabled={isFetching}
          onClick={onRetry}
          type="button"
        >
          {isFetching ? 'Checking…' : 'Check connection'}
        </button>
      ) : null}
    </div>
  );
}
