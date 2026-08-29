import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getGetPortfolioPositionsQueryKey,
  getPortfolioPositions,
} from '@/generated/api/portfolio-api';
import { GetPortfolioPositionsResponse } from '@/generated/api/portfolio-schemas.zod';

export function usePortfolioPositions(
  provider: string,
  providerAccountId: string,
) {
  const getAccessToken = useAccessToken();

  return useQuery({
    queryKey: getGetPortfolioPositionsQueryKey(provider, providerAccountId),
    queryFn: async ({ signal }) => {
      const accessToken = await getAccessToken();
      return getPortfolioPositions(provider, providerAccountId, {
        signal,
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
    select: (response) => {
      if (response.status !== 200) {
        throw new Error('The portfolio service rejected the request.');
      }

      return GetPortfolioPositionsResponse.parse(response.data);
    },
  });
}
