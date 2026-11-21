import { describe, expect, it } from 'vitest';
import { contributionRecommendationRevision } from '@/features/portfolio/utils/contribution-recommendation-revision';

describe('contributionRecommendationRevision', () => {
  const allocation = {
    currency: 'EUR',
    totalValue: '1000',
    categories: [
      { assetClass: 'stock', currentValue: '800', targetPercentage: '80' },
    ],
    warnings: ['stale-valuation'],
  };

  it('is stable for equivalent recommendation inputs', () => {
    expect(contributionRecommendationRevision(allocation)).toBe(
      contributionRecommendationRevision({ ...allocation }),
    );
  });

  it('changes when a recommendation input changes', () => {
    expect(
      contributionRecommendationRevision({ ...allocation, totalValue: '1001' }),
    ).not.toBe(contributionRecommendationRevision(allocation));
  });
});
