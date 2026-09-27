import type {
  BrokerConnectionProbe,
  BrokerConnectionStatus,
} from '#modules/brokers/application/ports/broker-connection-probe';

export class GetBrokerConnectionStatus {
  constructor(private readonly probe: BrokerConnectionProbe) {}

  execute(): Promise<BrokerConnectionStatus> {
    return this.probe.check();
  }
}
