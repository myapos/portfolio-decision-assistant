import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetPortfolioAllocationQueryKey,
  getPortfolioAllocation,
} from '@/generated/api/portfolio-api';
import { GetPortfolioAllocationResponse } from '@/generated/api/portfolio-schemas.zod';

export function usePortfolioAllocation() {
  const getAccessToken = useAccessToken();
  return useQuery({
    queryKey: getGetPortfolioAllocationQueryKey(),
    queryFn: async ({ signal }) => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof getPortfolioAllocation>>;
      try {
        response = await getPortfolioAllocation({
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
      return GetPortfolioAllocationResponse.parse(response.data);
    },
  });
}
