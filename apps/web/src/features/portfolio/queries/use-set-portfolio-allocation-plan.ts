import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  getGetPortfolioAllocationQueryKey,
  getGetPortfolioInsightsQueryKey,
  getGetPortfolioRebalancingGuidanceQueryKey,
  setPortfolioAllocationPlan,
} from '@/generated/api/portfolio-api';
import type { PortfolioAllocationPlan } from '@/generated/api/models';

export function useSetPortfolioAllocationPlan() {
  const getAccessToken = useAccessToken();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (plan: PortfolioAllocationPlan) => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof setPortfolioAllocationPlan>>;
      try {
        response = await setPortfolioAllocationPlan(plan, {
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
      return response.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: getGetPortfolioAllocationQueryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: getGetPortfolioInsightsQueryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: getGetPortfolioRebalancingGuidanceQueryKey(),
      });
    },
  });
}
