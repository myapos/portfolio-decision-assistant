import type { z } from 'zod';

import { GetPortfolioPositionsResponse } from '@/generated/api/portfolio-schemas.zod';

export type PortfolioPositions = z.output<typeof GetPortfolioPositionsResponse>;
export type PortfolioPosition = PortfolioPositions['positions'][number];
export type PortfolioValue = PortfolioPosition['marketValue'];
