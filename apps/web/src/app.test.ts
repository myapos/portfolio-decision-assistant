import { describe, expect, it } from 'vitest';

import { applicationName } from './app.js';

describe('application shell', () => {
  it('uses the product name', () => {
    expect(applicationName).toBe('Portfolio Decision Assistant');
  });
});
