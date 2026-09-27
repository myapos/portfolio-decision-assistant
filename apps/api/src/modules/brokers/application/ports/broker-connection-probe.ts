export type BrokerConnectionState =
  | 'ready'
  | 'authentication-required'
  | 'reauthentication-required'
  | 'session-disconnected'
  | 'session-conflict'
  | 'unavailable';

export interface BrokerConnectionStatus {
  readonly state: BrokerConnectionState;
  readonly checkedAt: string;
}

export interface BrokerConnectionProbe {
  check(): Promise<BrokerConnectionStatus>;
}
