import type { z } from 'zod';

import { GetPortfolioPositionsResponse } from '@/generated/api/portfolio-schemas.zod';
import { GetOwnedPortfolioPositionsResponse } from '@/generated/api/portfolio-schemas.zod';
import { GetPortfolioValuationResponse } from '@/generated/api/portfolio-schemas.zod';
import { GetPortfolioAllocationResponse } from '@/generated/api/portfolio-schemas.zod';

export type PortfolioPositions = z.output<typeof GetPortfolioPositionsResponse>;
export type PortfolioPosition = PortfolioPositions['positions'][number];
export type PortfolioValue = PortfolioPosition['marketValue'];
export type OwnedPortfolioPositions = z.output<
  typeof GetOwnedPortfolioPositionsResponse
>;
export type OwnedPortfolioPositionsAccount =
  OwnedPortfolioPositions['accounts'][number];
export type PortfolioValuation = z.output<typeof GetPortfolioValuationResponse>;
export type PortfolioAllocation = z.output<
  typeof GetPortfolioAllocationResponse
>;
