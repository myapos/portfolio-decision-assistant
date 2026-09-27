import { PortfolioPositionsPage } from '@/features/portfolio/components/portfolio-positions-page';
import { AuthenticatedApp } from '@/features/auth/components/authenticated-app';
import { UserMenu } from '@/features/auth/components/user-menu';
import { ThemeControl } from '@/shared/theme/theme-control';

export const applicationName = 'Portfolio Decision Assistant';
const portfolioProvider = import.meta.env.VITE_PORTFOLIO_PROVIDER ?? 'mock';
const portfolioAccountId =
  import.meta.env.VITE_PORTFOLIO_ACCOUNT_ID ?? 'MOCK-ACCOUNT-001';
const connectionProvider =
  import.meta.env.VITE_BROKER_CONNECTION_PROVIDER === 'ibkr'
    ? ('ibkr' as const)
    : undefined;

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
          <div className="flex items-center gap-3">
            <UserMenu />
            <ThemeControl />
          </div>
        </div>
      </header>
      <AuthenticatedApp>
        <main className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
          <PortfolioPositionsPage
            {...(connectionProvider ? { connectionProvider } : {})}
            provider={portfolioProvider}
            providerAccountId={portfolioAccountId}
          />
        </main>
      </AuthenticatedApp>
    </div>
  );
}
