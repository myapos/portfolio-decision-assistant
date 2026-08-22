import { describe, expect, it } from 'vitest';

import { applicationName } from '@/app';

describe('application shell', () => {
  it('should use the product name', () => {
    expect(applicationName).toBe('Portfolio Decision Assistant');
  });
});
