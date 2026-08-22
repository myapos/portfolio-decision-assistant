import { describe, expect, it } from 'vitest';

import { CurrencyCode } from '#shared/domain/currency-code';

describe('CurrencyCode', () => {
  it('should accept uppercase three-letter codes', () => {
    expect(CurrencyCode.from('EUR').toString()).toBe('EUR');
  });

  it.each(['eur', 'EU', 'EURO', '12A'])(
    'should reject invalid code %j',
    (value) => {
      expect(() => CurrencyCode.from(value)).toThrow(TypeError);
    },
  );
});
