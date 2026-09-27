interface IbkrConnectionPanelProps {
  readonly title: string;
  readonly description?: string;
  readonly isFetching?: boolean;
  readonly onRetry?: () => void;
  readonly role?: 'alert' | 'status';
}

export function IbkrConnectionPanel({
  title,
  description,
  isFetching = false,
  onRetry,
  role = 'status',
}: IbkrConnectionPanelProps) {
  return (
    <div
      className="panel flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
      role={role}
    >
      <div>
        <p className="font-medium">{title}</p>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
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
