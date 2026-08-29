import { PortfolioPositionsPage } from '@/features/portfolio/components/portfolio-positions-page';
import { ThemeControl } from '@/shared/theme/theme-control';

export const applicationName = 'Portfolio Decision Assistant';

export function App() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-4 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              Read-only monitoring
            </p>
            <p className="mt-1 font-semibold">{applicationName}</p>
          </div>
          <ThemeControl />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <PortfolioPositionsPage providerAccountId="MOCK-ACCOUNT-001" />
      </main>
    </div>
  );
}
