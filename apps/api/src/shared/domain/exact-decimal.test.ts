import { describe, expect, it } from 'vitest';

import { ExactDecimal } from '#shared/domain/exact-decimal';

describe('ExactDecimal', () => {
  it('should preserve fractional values without binary floating-point arithmetic', () => {
    const quantity = ExactDecimal.from('12.625934');
    const price = ExactDecimal.from('127.883741');

    expect(quantity.multiply(price).toString()).toBe('1614.651673539094');
  });

  it('should normalize equivalent decimal representations', () => {
    expect(ExactDecimal.from('1.2300').toString()).toBe('1.23');
    expect(ExactDecimal.from('-0.000').toString()).toBe('0');
    expect(ExactDecimal.from('1.0').equals(ExactDecimal.from('1.00'))).toBe(
      true,
    );
  });

  it.each(['1e3', '+1', '01.2', 'NaN', 'Infinity', ''])(
    'should reject non-canonical input %j',
    (value) => {
      expect(() => ExactDecimal.from(value)).toThrow(TypeError);
    },
  );
});
