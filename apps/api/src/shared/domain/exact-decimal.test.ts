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

  it('adds exactly and divides with explicit half-even precision', () => {
    expect(
      ExactDecimal.from('0.1').add(ExactDecimal.from('0.2')).toString(),
    ).toBe('0.3');
    expect(
      ExactDecimal.from('1').divide(ExactDecimal.from('6'), 4).toString(),
    ).toBe('0.1667');
    expect(
      ExactDecimal.from('1').divide(ExactDecimal.from('8'), 2).toString(),
    ).toBe('0.12');
  });

  it('shifts decimal places without introducing rounding', () => {
    expect(
      ExactDecimal.from('56.1728394506172839')
        .shiftDecimalPlaces(-2)
        .toString(),
    ).toBe('0.561728394506172839');
    expect(ExactDecimal.from('1.25').shiftDecimalPlaces(2).toString()).toBe(
      '125',
    );
    expect(() => ExactDecimal.from('1').shiftDecimalPlaces(0.5)).toThrow(
      TypeError,
    );
  });

  it('preserves database-scale precision through multiplication', () => {
    expect(
      ExactDecimal.from('12345678901234567890.12345678901234567890123456789')
        .multiply(ExactDecimal.from('10'))
        .toString(),
    ).toBe('123456789012345678901.2345678901234567890123456789');
  });

  it('identifies only values greater than zero as positive', () => {
    expect(ExactDecimal.from('1').isPositive()).toBe(true);
    expect(ExactDecimal.from('0').isPositive()).toBe(false);
    expect(ExactDecimal.from('-1').isPositive()).toBe(false);
  });

  it('subtracts and compares without binary floating-point conversion', () => {
    expect(
      ExactDecimal.from('50.1').subtract(ExactDecimal.from('50')).toString(),
    ).toBe('0.1');
    expect(ExactDecimal.from('-0.1').isNegative()).toBe(true);
    expect(
      ExactDecimal.from('50').isGreaterThanOrEqualTo(ExactDecimal.from('50')),
    ).toBe(true);
  });

  it.each(['1e3', '+1', '01.2', 'NaN', 'Infinity', ''])(
    'should reject non-canonical input %j',
    (value) => {
      expect(() => ExactDecimal.from(value)).toThrow(TypeError);
    },
  );
});
