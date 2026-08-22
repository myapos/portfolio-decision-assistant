import type {
  BrokerAccountObservation,
  BrokerPositionObservation,
} from '#modules/brokers/domain/broker-observation';

/** Initial candidate core. A second broker must validate its universality. */
export interface BrokerAdapter {
  getAccounts(): Promise<readonly BrokerAccountObservation[]>;
  getPositions(
    providerAccountId: string,
  ): Promise<readonly BrokerPositionObservation[]>;
}
