import { useQuery } from '@tanstack/react-query';
import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetPortfolioPerformanceQueryKey,
  getPortfolioPerformance,
} from '@/generated/api/portfolio-api';
import { GetPortfolioPerformanceResponse } from '@/generated/api/portfolio-schemas.zod';

export function usePortfolioPerformance() {
  const getAccessToken = useAccessToken();
  return useQuery({
    queryKey: getGetPortfolioPerformanceQueryKey(),
    queryFn: async ({ signal }) => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof getPortfolioPerformance>>;
      try {
        response = await getPortfolioPerformance({
          signal,
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      } catch (cause) {
        throw new PortfolioRequestError('network', { cause });
      }
      if (response.status !== 200)
        throw new PortfolioRequestError(
          getPortfolioResponseErrorKind(response.status),
        );
      return GetPortfolioPerformanceResponse.parse(response.data);
    },
  });
}
