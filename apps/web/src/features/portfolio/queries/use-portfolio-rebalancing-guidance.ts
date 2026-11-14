import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetPortfolioRebalancingGuidanceQueryKey,
  getPortfolioRebalancingGuidance,
} from '@/generated/api/portfolio-api';
import { GetPortfolioRebalancingGuidanceResponse } from '@/generated/api/portfolio-schemas.zod';

export function usePortfolioRebalancingGuidance() {
  const getAccessToken = useAccessToken();
  return useQuery({
    queryKey: getGetPortfolioRebalancingGuidanceQueryKey(),
    queryFn: async ({ signal }) => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof getPortfolioRebalancingGuidance>>;
      try {
        response = await getPortfolioRebalancingGuidance({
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
      return GetPortfolioRebalancingGuidanceResponse.parse(response.data);
    },
  });
}
