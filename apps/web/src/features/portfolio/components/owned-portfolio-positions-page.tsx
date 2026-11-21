import { BrowserRouter } from 'react-router-dom';
import { PortfolioWorkspace } from '@/features/portfolio/components/portfolio-workspace';

export function OwnedPortfolioPositionsPage() {
  return (
    <BrowserRouter>
      <PortfolioWorkspace />
    </BrowserRouter>
  );
}
