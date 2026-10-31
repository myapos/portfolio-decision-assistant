import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetOwnedPortfolioPositionsQueryKey,
  getOwnedPortfolioPositions,
} from '@/generated/api/portfolio-api';
import { GetOwnedPortfolioPositionsResponse } from '@/generated/api/portfolio-schemas.zod';

export function useOwnedPortfolioPositions() {
  const getAccessToken = useAccessToken();

  return useQuery({
    queryKey: getGetOwnedPortfolioPositionsQueryKey(),
    queryFn: async ({ signal }) => {
      let accessToken: string;
      try {
        accessToken = await getAccessToken();
      } catch (cause) {
        throw new PortfolioRequestError('authentication', { cause });
      }

      let response: Awaited<ReturnType<typeof getOwnedPortfolioPositions>>;
      try {
        response = await getOwnedPortfolioPositions({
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
        return GetOwnedPortfolioPositionsResponse.parse(response.data);
      } catch (cause) {
        throw new PortfolioRequestError('invalid-response', { cause });
      }
    },
  });
}
