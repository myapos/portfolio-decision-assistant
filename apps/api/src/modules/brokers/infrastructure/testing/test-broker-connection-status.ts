import { GetBrokerConnectionStatus } from '#modules/brokers/application/get-broker-connection-status';

export function createTestBrokerConnectionStatus() {
  return new GetBrokerConnectionStatus({
    check: () =>
      Promise.resolve({
        state: 'unavailable' as const,
        checkedAt: '2026-09-27T00:00:00.000Z',
      }),
  });
}
