export class BrokerCredentialLifecycleUnavailableError extends Error {
  constructor() {
    super('Broker credential lifecycle is unavailable.');
    this.name = 'BrokerCredentialLifecycleUnavailableError';
  }
}
