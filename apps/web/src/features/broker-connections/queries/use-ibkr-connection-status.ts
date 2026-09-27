import { useQuery } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  BrokerConnectionRequestError,
  getBrokerConnectionResponseErrorKind,
} from '@/features/broker-connections/queries/broker-connection-request-error';
import {
  getGetIbkrConnectionStatusQueryKey,
  getIbkrConnectionStatus,
} from '@/generated/api/portfolio-api';
import { GetIbkrConnectionStatusResponse } from '@/generated/api/portfolio-schemas.zod';

export function useIbkrConnectionStatus(
  portfolioProvider: string,
  providerAccountId: string,
  enabled: boolean,
) {
  const getAccessToken = useAccessToken();
  return useQuery({
    enabled,
    retry: false,
    queryKey: getGetIbkrConnectionStatusQueryKey(
      portfolioProvider,
      providerAccountId,
    ),
    queryFn: async ({ signal }) => {
      let accessToken: string;
      try {
        accessToken = await getAccessToken();
      } catch (cause) {
        throw new BrokerConnectionRequestError('authentication', { cause });
      }

      let response: Awaited<ReturnType<typeof getIbkrConnectionStatus>>;
      try {
        response = await getIbkrConnectionStatus(
          portfolioProvider,
          providerAccountId,
          {
            signal,
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );
      } catch (cause) {
        throw new BrokerConnectionRequestError('network', { cause });
      }

      if (response.status !== 200) {
        throw new BrokerConnectionRequestError(
          getBrokerConnectionResponseErrorKind(response.status),
        );
      }

      try {
        return GetIbkrConnectionStatusResponse.parse(response.data);
      } catch (cause) {
        throw new BrokerConnectionRequestError('invalid-response', { cause });
      }
    },
  });
}
