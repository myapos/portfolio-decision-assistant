import { useGetPortfolioPositions } from '@/generated/api/portfolio-api';
import { GetPortfolioPositionsResponse } from '@/generated/api/portfolio-schemas.zod';

export function usePortfolioPositions(providerAccountId: string) {
  return useGetPortfolioPositions(providerAccountId, {
    query: {
      select: (response) => {
        if (response.status !== 200) {
          throw new Error('The portfolio service rejected the request.');
        }

        return GetPortfolioPositionsResponse.parse(response.data);
      },
    },
  });
}
