import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetPortfolioValuationQueryKey,
  getGetPortfolioAllocationQueryKey,
  getGetPortfolioRebalancingGuidanceQueryKey,
  setPortfolioReportingCurrency,
} from '@/generated/api/portfolio-api';

export function useSetPortfolioReportingCurrency() {
  const getAccessToken = useAccessToken();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (reportingCurrency: string) => {
      let accessToken: string;
      try {
        accessToken = await getAccessToken();
      } catch (cause) {
        throw new PortfolioRequestError('authentication', { cause });
      }
      let response: Awaited<ReturnType<typeof setPortfolioReportingCurrency>>;
      try {
        response = await setPortfolioReportingCurrency(
          { reportingCurrency },
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );
      } catch (cause) {
        throw new PortfolioRequestError('network', { cause });
      }
      if (response.status !== 200) {
        throw new PortfolioRequestError(
          getPortfolioResponseErrorKind(response.status),
        );
      }
      return response.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: getGetPortfolioValuationQueryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: getGetPortfolioAllocationQueryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: getGetPortfolioRebalancingGuidanceQueryKey(),
      });
    },
  });
}
