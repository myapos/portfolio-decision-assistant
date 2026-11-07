import { IbkrConnectionPanel } from '@/features/broker-connections/components/ibkr-connection-panel';
import {
  ibkrConnectionContent,
  ibkrConnectionErrorContent,
} from '@/features/broker-connections/content/ibkr-connection-content';
import type { BrokerConnectionRequestErrorKind } from '@/features/broker-connections/queries/broker-connection-request-error';
import type { BrokerConnectionStatusResponse } from '@/generated/api/models';

interface IbkrConnectionStatusProps {
  readonly state?: BrokerConnectionStatusResponse['state'];
  readonly errorKind?: BrokerConnectionRequestErrorKind;
  readonly isFetching: boolean;
  readonly isPending: boolean;
  readonly onRetry: () => void;
}

export function IbkrConnectionStatus({
  state,
  errorKind,
  isFetching,
  isPending,
  onRetry,
}: IbkrConnectionStatusProps) {
  if (isPending) {
    return <IbkrConnectionPanel title="Checking IBKR Gateway…" />;
  }

  if (errorKind !== undefined) {
    const content = ibkrConnectionErrorContent[errorKind];
    return (
      <IbkrConnectionPanel
        description={content.description}
        isFetching={isFetching}
        onRetry={onRetry}
        role="alert"
        title={content.title}
      />
    );
  }

  const content = ibkrConnectionContent[state ?? 'unavailable'];
  return (
    <IbkrConnectionPanel
      description={content.description}
      isFetching={isFetching}
      title={content.title}
      tone={state === 'ready' ? 'neutral' : 'warning'}
      {...(state === 'ready' ? {} : { onRetry })}
    />
  );
}
