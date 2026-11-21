export function allocationWarningMessage(warning: string): string {
  if (warning === 'missing-classification')
    return 'Some holdings are unclassified.';
  if (warning === 'stale-valuation')
    return 'Some values come from a failed later refresh.';
  if (warning === 'mixed-observation-times')
    return 'The valuation combines inputs observed more than a day apart.';
  return 'At least one asset class is 50% or more of the portfolio.';
}
