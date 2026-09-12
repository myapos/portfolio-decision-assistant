import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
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
      let accessToken: string;
      try {
        accessToken = await getAccessToken();
      } catch (cause) {
        throw new PortfolioRequestError('authentication', { cause });
      }

      let response: Awaited<ReturnType<typeof getPortfolioPositions>>;
      try {
        response = await getPortfolioPositions(provider, providerAccountId, {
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

      try {
        return GetPortfolioPositionsResponse.parse(response.data);
      } catch (cause) {
        throw new PortfolioRequestError('invalid-response', { cause });
      }
    },
  });
}
