import { NavLink } from 'react-router-dom';

export function PortfolioBrokerLink({
  end = false,
  label,
  to,
}: {
  readonly end?: boolean;
  readonly label: string;
  readonly to: string;
}) {
  return (
    <li>
      <NavLink
        className={({ isActive }) =>
          `inline-flex min-h-11 items-center rounded-lg border px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
            isActive
              ? 'border-accent bg-accent text-accent-foreground'
              : 'border-border bg-surface hover:bg-subtle'
          }`
        }
        end={end}
        to={to}
      >
        {label}
      </NavLink>
    </li>
  );
}
