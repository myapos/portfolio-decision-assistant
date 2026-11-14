import { useMutation } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import { recommendPortfolioContribution } from '@/generated/api/portfolio-api';
import { RecommendPortfolioContributionResponse } from '@/generated/api/portfolio-schemas.zod';

export function useRecommendPortfolioContribution() {
  const getAccessToken = useAccessToken();
  return useMutation({
    mutationFn: async (contributionAmount: string) => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof recommendPortfolioContribution>>;
      try {
        response = await recommendPortfolioContribution(
          { contributionAmount },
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
      return RecommendPortfolioContributionResponse.parse(response.data);
    },
  });
}
