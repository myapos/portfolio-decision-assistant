import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetPortfolioValuationQueryKey,
  getPortfolioValuation,
} from '@/generated/api/portfolio-api';
import { GetPortfolioValuationResponse } from '@/generated/api/portfolio-schemas.zod';

export function usePortfolioValuation() {
  const getAccessToken = useAccessToken();
  return useQuery({
    queryKey: getGetPortfolioValuationQueryKey(),
    queryFn: async ({ signal }) => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof getPortfolioValuation>>;
      try {
        response = await getPortfolioValuation({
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
        return GetPortfolioValuationResponse.parse(response.data);
      } catch (cause) {
        throw new PortfolioRequestError('invalid-response', { cause });
      }
    },
  });
}
