import { describe, expect, it } from 'vitest';

import {
  brokerReported,
  derived,
  unavailable,
} from '#modules/brokers/domain/observed-value';
import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('ObservedValue', () => {
  it('should keep a known zero available and broker-reported', () => {
    const value = brokerReported(ExactDecimal.from('0'));

    expect(value.status).toBe('available');
    if (value.status === 'available') {
      expect(value.value.isZero()).toBe(true);
      expect(value.provenance).toBe('broker-reported');
    }
  });

  it('should distinguish derived values from unavailable values', () => {
    expect(derived(ExactDecimal.from('12.50')).provenance).toBe('derived');
    expect(unavailable('insufficient-data')).toEqual({
      status: 'unavailable',
      reason: 'insufficient-data',
    });
  });
});
