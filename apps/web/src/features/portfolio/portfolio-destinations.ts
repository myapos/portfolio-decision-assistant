export const portfolioDestinations = [
  { label: 'Overview', path: '/portfolio' },
  { label: 'Performance', path: '/portfolio/performance' },
  { label: 'Allocation', path: '/portfolio/allocation' },
  { label: 'Guidance', path: '/portfolio/guidance' },
  { label: 'Insights', path: '/portfolio/insights' },
  { label: 'Accounts', path: '/portfolio/accounts' },
] as const;

export type PortfolioDestination = (typeof portfolioDestinations)[number];
