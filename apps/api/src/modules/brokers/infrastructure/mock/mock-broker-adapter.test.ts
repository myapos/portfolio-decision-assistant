import { describe, expect, it } from 'vitest';

import { BrokerIntegrationError } from '#modules/brokers/domain/broker-integration-error';
import { MockBrokerAdapter } from '#modules/brokers/infrastructure/mock/mock-broker-adapter';

describe('MockBrokerAdapter', () => {
  it('should return deterministic synthetic accounts and positions', async () => {
    const adapter = new MockBrokerAdapter();
    const [account] = await adapter.getAccounts();

    expect(account).toBeDefined();
    if (!account) {
      throw new Error('Expected a synthetic account');
    }

    const first = await adapter.getPositions(account.providerAccountId);
    const second = await adapter.getPositions(account.providerAccountId);

    expect(second).toEqual(first);
    expect(first).toHaveLength(2);
    expect(first.map((position) => position.currency.toString())).toEqual([
      'USD',
      'EUR',
    ]);
  });

  it('should preserve reported, derived, zero, and unavailable semantics', async () => {
    const adapter = new MockBrokerAdapter();
    const [account] = await adapter.getAccounts();

    if (!account) {
      throw new Error('Expected a synthetic account');
    }

    const [fractionalPosition, zeroPosition] = await adapter.getPositions(
      account.providerAccountId,
    );

    expect(fractionalPosition?.quantity.toString()).toBe('12.625934');
    expect(fractionalPosition?.currentPrice).toMatchObject({
      status: 'available',
      provenance: 'broker-reported',
    });
    expect(fractionalPosition?.marketValue).toMatchObject({
      status: 'available',
      provenance: 'derived',
    });
    if (fractionalPosition?.marketValue.status === 'available') {
      expect(fractionalPosition.marketValue.value.toString()).toBe(
        '1614.651673539094',
      );
    }
    expect(fractionalPosition?.averageCost).toEqual({
      status: 'unavailable',
      reason: 'not-reported',
    });
    expect(zeroPosition?.quantity.isZero()).toBe(true);
    expect(zeroPosition?.currentPrice.status).toBe('unavailable');
  });

  it('should emit configured canonical failures without provider-specific details', async () => {
    const error = new BrokerIntegrationError(
      'RATE_LIMIT',
      'The mock broker request was rate limited',
      { retryable: true },
    );
    const adapter = new MockBrokerAdapter({ positionsError: error });

    await expect(
      adapter.getPositions('MOCK-ACCOUNT-001'),
    ).rejects.toMatchObject({
      name: 'BrokerIntegrationError',
      code: 'RATE_LIMIT',
      retryable: true,
    });
  });
});
