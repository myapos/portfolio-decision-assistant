import { describe, expect, it } from 'vitest';
import { allocationWarningMessage } from '@/features/portfolio/utils/allocation-warning-message';

describe('allocationWarningMessage', () => {
  it.each([
    ['missing-classification', 'Some holdings are unclassified.'],
    ['stale-valuation', 'Some values come from a failed later refresh.'],
    [
      'mixed-observation-times',
      'The valuation combines inputs observed more than a day apart.',
    ],
  ])('explains %s', (warning, message) => {
    expect(allocationWarningMessage(warning)).toBe(message);
  });
});
