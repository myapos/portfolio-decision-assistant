import { describe, expect, it } from 'vitest';

import { CurrencyCode } from '#shared/domain/currency-code';

describe('CurrencyCode', () => {
  it('accepts uppercase three-letter codes', () => {
    expect(CurrencyCode.from('EUR').toString()).toBe('EUR');
  });

  it.each(['eur', 'EU', 'EURO', '12A'])('rejects invalid code %j', (value) => {
    expect(() => CurrencyCode.from(value)).toThrow(TypeError);
  });
});
