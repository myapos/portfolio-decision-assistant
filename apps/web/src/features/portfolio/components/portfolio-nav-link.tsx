import { NavLink } from 'react-router-dom';
import type { PortfolioDestination } from '@/features/portfolio/portfolio-destinations';

export function PortfolioNavLink({
  compact = false,
  destination,
}: {
  readonly compact?: boolean;
  readonly destination: PortfolioDestination;
}) {
  return (
    <NavLink
      className={({ isActive }) =>
        [
          'block min-h-11 rounded-lg px-4 py-2.5 font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          compact ? '' : 'rounded-b-none border-b-2',
          isActive
            ? compact
              ? 'bg-accent text-accent-foreground'
              : 'border-accent text-foreground'
            : compact
              ? 'text-muted-foreground hover:bg-subtle hover:text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
        ].join(' ')
      }
      end={destination.path === '/portfolio'}
      onClick={(event) =>
        event.currentTarget.closest('details')?.removeAttribute('open')
      }
      to={destination.path}
    >
      {destination.label}
    </NavLink>
  );
}
