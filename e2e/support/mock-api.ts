import {
  mockOwnedPortfolioResponse,
  mockPortfolioPerformanceResponse,
  mockPortfolioValuationResponse,
} from './mock-portfolio-response.ts';

export interface MockApiResponse {
  readonly status: number;
  readonly json: unknown;
}

export function getMockApiResponse(
  method: string,
  pathname: string,
): MockApiResponse | undefined {
  if (method === 'GET' && pathname === '/api/portfolio/accounts/positions') {
    return { status: 200, json: mockOwnedPortfolioResponse };
  }
  if (method === 'GET' && pathname === '/api/portfolio/valuation') {
    return { status: 200, json: mockPortfolioValuationResponse };
  }
  if (method === 'GET' && pathname === '/api/portfolio/performance') {
    return { status: 200, json: mockPortfolioPerformanceResponse };
  }
  if (method === 'GET' && pathname === '/api/portfolio/allocation') {
    return {
      status: 200,
      json: { status: 'unconfigured', classifications: [] },
    };
  }
  if (method === 'GET' && pathname === '/api/portfolio/synchronization') {
    return { status: 200, json: { state: 'idle' } };
  }
  if (method === 'POST' && pathname === '/api/portfolio/snapshots') {
    return {
      status: 200,
      json: {
        status: 'skipped',
        reasons: ['market-value-unavailable'],
      },
    };
  }
  if (method === 'POST' && pathname === '/api/portfolio/synchronization') {
    return {
      status: 202,
      json: { disposition: 'started', status: { state: 'idle' } },
    };
  }
  return undefined;
}
