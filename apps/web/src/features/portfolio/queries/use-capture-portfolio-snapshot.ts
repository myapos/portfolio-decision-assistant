import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getPortfolioResponseErrorKind,
  PortfolioRequestError,
} from '@/features/portfolio/queries/portfolio-request-error';
import {
  capturePortfolioSnapshot,
  getGetPortfolioPerformanceQueryKey,
} from '@/generated/api/portfolio-api';
import { CapturePortfolioSnapshotResponse } from '@/generated/api/portfolio-schemas.zod';

export function useCapturePortfolioSnapshot() {
  const getAccessToken = useAccessToken();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const accessToken = await getAccessToken().catch((cause: unknown) => {
        throw new PortfolioRequestError('authentication', { cause });
      });
      let response: Awaited<ReturnType<typeof capturePortfolioSnapshot>>;
      try {
        response = await capturePortfolioSnapshot({
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      } catch (cause) {
        throw new PortfolioRequestError('network', { cause });
      }
      if (response.status !== 200)
        throw new PortfolioRequestError(
          getPortfolioResponseErrorKind(response.status),
        );
      return CapturePortfolioSnapshotResponse.parse(response.data);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: getGetPortfolioPerformanceQueryKey(),
      }),
  });
}
