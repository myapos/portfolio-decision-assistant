import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccessToken } from '@/features/auth/use-access-token';
import {
  getGetOwnedPortfolioPositionsQueryKey,
  getGetPortfolioValuationQueryKey,
  getGetPortfolioAllocationQueryKey,
  getGetPortfolioInsightsQueryKey,
  getGetPortfolioRebalancingGuidanceQueryKey,
  getGetPortfolioSynchronizationStatusQueryKey,
  getPortfolioSynchronizationStatus,
  requestPortfolioSynchronization,
} from '@/generated/api/portfolio-api';
import {
  PortfolioSynchronizationRequestResponse,
  PortfolioSynchronizationStatus,
} from '@/generated/api/portfolio-schemas.zod';

const portfolioSynchronizationIntervalMs = 5 * 60 * 1_000;
const runningStatusPollIntervalMs = 1_000;
type PortfolioSynchronizationMode = 'automatic' | 'manual';

export function usePortfolioSynchronization() {
  const getAccessToken = useAccessToken();
  const queryClient = useQueryClient();
  const [monitorStatus, setMonitorStatus] = useState(false);
  const [retryAt, setRetryAt] = useState<number | undefined>(undefined);
  const [clock, setClock] = useState(() => Date.now());
  const lastHandledCompletion = useRef<string | undefined>(undefined);
  const statusQuery = useQuery({
    queryKey: getGetPortfolioSynchronizationStatusQueryKey(),
    enabled: monitorStatus,
    queryFn: async ({ signal }) => {
      const accessToken = await getAccessToken();
      const response = await getPortfolioSynchronizationStatus({
        signal,
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (response.status !== 200) {
        throw new Error('Portfolio synchronization status is unavailable.');
      }
      return PortfolioSynchronizationStatus.parse(response.data);
    },
    refetchInterval: (query) =>
      query.state.data?.state === 'running'
        ? runningStatusPollIntervalMs
        : false,
    retry: 1,
  });
  const requestMutation = useMutation({
    mutationFn: async (mode: PortfolioSynchronizationMode) => {
      const accessToken = await getAccessToken();
      const response = await requestPortfolioSynchronization(
        { mode },
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (response.status !== 202) {
        throw new Error('Portfolio synchronization could not be requested.');
      }
      return PortfolioSynchronizationRequestResponse.parse(response.data);
    },
    onMutate: (mode) => {
      if (mode === 'manual') setRetryAt(undefined);
    },
    onSuccess: (response) => {
      queryClient.setQueryData(
        getGetPortfolioSynchronizationStatusQueryKey(),
        response.status,
      );
      if (response.disposition === 'not-due') {
        const retryDelaySeconds = response.retryAfterSeconds ?? 1;
        const queuedAt = Date.now();
        setClock(queuedAt);
        setRetryAt(queuedAt + retryDelaySeconds * 1_000);
        setMonitorStatus(false);
        return;
      }
      setRetryAt(undefined);
      setMonitorStatus(response.status.state === 'running');
      if (response.status.state !== 'running') {
        void queryClient.invalidateQueries({
          queryKey: getGetOwnedPortfolioPositionsQueryKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: getGetPortfolioValuationQueryKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: getGetPortfolioAllocationQueryKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: getGetPortfolioInsightsQueryKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: getGetPortfolioRebalancingGuidanceQueryKey(),
        });
      }
    },
    onError: () => setRetryAt(undefined),
  });
  const requestSynchronization = requestMutation.mutate;

  useEffect(() => {
    requestSynchronization('automatic');
    const interval = window.setInterval(
      () => requestSynchronization('automatic'),
      portfolioSynchronizationIntervalMs,
    );
    return () => window.clearInterval(interval);
  }, [requestSynchronization]);

  useEffect(() => {
    if (retryAt === undefined) return;
    const retryDelayMs = Math.max(0, retryAt - Date.now());
    const retryTimer = window.setTimeout(() => {
      setRetryAt(undefined);
      requestSynchronization('automatic');
    }, retryDelayMs);
    const countdownTimer = window.setInterval(
      () => setClock(Date.now()),
      1_000,
    );
    return () => {
      window.clearTimeout(retryTimer);
      window.clearInterval(countdownTimer);
    };
  }, [requestSynchronization, retryAt]);

  useEffect(() => {
    const status = statusQuery.data;
    if (
      status?.state !== 'completed' ||
      lastHandledCompletion.current === status.completedAt
    ) {
      return;
    }
    lastHandledCompletion.current = status.completedAt;
    setMonitorStatus(false);
    void queryClient.invalidateQueries({
      queryKey: getGetOwnedPortfolioPositionsQueryKey(),
    });
    void queryClient.invalidateQueries({
      queryKey: getGetPortfolioValuationQueryKey(),
    });
    void queryClient.invalidateQueries({
      queryKey: getGetPortfolioAllocationQueryKey(),
    });
    void queryClient.invalidateQueries({
      queryKey: getGetPortfolioInsightsQueryKey(),
    });
    void queryClient.invalidateQueries({
      queryKey: getGetPortfolioRebalancingGuidanceQueryKey(),
    });
  }, [queryClient, statusQuery.data]);

  return {
    error: requestMutation.error ?? statusQuery.error,
    isRequesting: requestMutation.isPending,
    queuedRetrySeconds:
      retryAt === undefined
        ? undefined
        : Math.max(1, Math.ceil((retryAt - clock) / 1_000)),
    request: () => requestSynchronization('manual'),
    status: statusQuery.data,
  };
}
