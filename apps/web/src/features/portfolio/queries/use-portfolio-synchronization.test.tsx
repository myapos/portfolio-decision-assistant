import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePortfolioSynchronization } from '@/features/portfolio/queries/use-portfolio-synchronization';

const mocks = vi.hoisted(() => ({
  getStatus: vi.fn(),
  request: vi.fn(),
}));

vi.mock('@/features/auth/use-access-token', () => ({
  useAccessToken: () => () => Promise.resolve('test-token'),
}));

vi.mock('@/generated/api/portfolio-api', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('@/generated/api/portfolio-api')>();
  return {
    ...original,
    getPortfolioSynchronizationStatus: mocks.getStatus,
    requestPortfolioSynchronization: mocks.request,
  };
});

describe('usePortfolioSynchronization', () => {
  beforeEach(() => {
    mocks.getStatus.mockReset();
    mocks.request.mockReset();
    mocks.getStatus.mockResolvedValue({
      status: 200,
      data: { state: 'idle' },
      headers: new Headers(),
    });
    mocks.request.mockResolvedValue({
      status: 202,
      data: {
        disposition: 'started',
        status: {
          state: 'running',
          startedAt: '2026-11-07T10:00:00.000Z',
        },
      },
      headers: new Headers(),
    });
  });

  it('requests a background refresh when the authenticated feature mounts', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { unmount } = renderHook(() => usePortfolioSynchronization(), {
      wrapper,
    });

    await waitFor(() => expect(mocks.request).toHaveBeenCalledOnce());
    expect(mocks.request).toHaveBeenCalledWith(
      { mode: 'automatic' },
      { headers: { Authorization: 'Bearer test-token' } },
    );
    unmount();
  });

  it('bypasses the automatic cooldown for a user-initiated refresh', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result, unmount } = renderHook(
      () => usePortfolioSynchronization(),
      { wrapper },
    );
    await waitFor(() => expect(mocks.request).toHaveBeenCalledOnce());
    mocks.request.mockClear();

    result.current.request();

    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        { mode: 'manual' },
        { headers: { Authorization: 'Bearer test-token' } },
      ),
    );
    unmount();
  });

  it('automatically retries a refresh when the minimum interval expires', async () => {
    mocks.request
      .mockResolvedValueOnce({
        status: 202,
        data: {
          disposition: 'not-due',
          retryAfterSeconds: 0,
          status: { state: 'idle' },
        },
        headers: new Headers(),
      })
      .mockResolvedValueOnce({
        status: 202,
        data: {
          disposition: 'started',
          status: {
            state: 'running',
            startedAt: '2026-11-07T10:00:00.000Z',
          },
        },
        headers: new Headers(),
      });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { unmount } = renderHook(() => usePortfolioSynchronization(), {
      wrapper,
    });

    await waitFor(() => expect(mocks.request).toHaveBeenCalledTimes(2));
    unmount();
  });
});
