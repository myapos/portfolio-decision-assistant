import { useLocation } from 'react-router-dom';
import { PortfolioNavLink } from '@/features/portfolio/components/portfolio-nav-link';
import { portfolioDestinations } from '@/features/portfolio/portfolio-destinations';

export function PortfolioNavigation() {
  const location = useLocation();
  const current =
    [...portfolioDestinations]
      .reverse()
      .find(
        ({ path }) =>
          location.pathname === path ||
          location.pathname.startsWith(`${path}/`),
      ) ?? portfolioDestinations[0];

  return (
    <nav aria-label="Portfolio sections">
      <details
        className="animated-disclosure portfolio-navigation-disclosure group md:hidden"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }}
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl border border-border bg-surface px-4 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          <span>Portfolio section: {current.label}</span>
          <span aria-hidden="true" className="transition group-open:rotate-180">
            ▾
          </span>
        </summary>
        <ul className="mt-2 grid gap-1 rounded-xl border border-border bg-surface p-2 shadow-sm">
          {portfolioDestinations.map((destination) => (
            <li key={destination.path}>
              <PortfolioNavLink destination={destination} compact />
            </li>
          ))}
        </ul>
      </details>

      <ul className="hidden flex-wrap gap-1 border-b border-border md:flex">
        {portfolioDestinations.map((destination) => (
          <li key={destination.path}>
            <PortfolioNavLink destination={destination} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
