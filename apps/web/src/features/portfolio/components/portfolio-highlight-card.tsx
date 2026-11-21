import { Link } from 'react-router-dom';

export function PortfolioHighlightCard({
  description,
  eyebrow,
  href,
  title,
}: {
  readonly description: string;
  readonly eyebrow: string;
  readonly href: string;
  readonly title: string;
}) {
  return (
    <Link
      className="panel block min-h-44 p-5 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      to={href}
    >
      <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums">{title}</p>
      <p className="mt-3 text-sm text-muted-foreground">{description}</p>
      <span className="mt-4 inline-block text-sm font-semibold text-accent">
        View details <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
