import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetPortfolioInsightsQueryKey,
  getPortfolioInsights,
} from '@/generated/api/portfolio-api';
import { GetPortfolioInsightsResponse } from '@/generated/api/portfolio-schemas.zod';

export function usePortfolioInsights() {
  const getAccessToken = useAccessToken();
  return useQuery({
    queryKey: getGetPortfolioInsightsQueryKey(),
    queryFn: async ({ signal }) => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof getPortfolioInsights>>;
      try {
        response = await getPortfolioInsights({
          signal,
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      } catch (cause) {
        throw new PortfolioRequestError('network', { cause });
      }
      if (response.status !== 200) {
        throw new PortfolioRequestError(
          getPortfolioResponseErrorKind(response.status),
        );
      }
      return GetPortfolioInsightsResponse.parse(response.data);
    },
  });
}
