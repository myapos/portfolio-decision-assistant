import { EmptyPortfolioIllustration } from '@/features/portfolio/components/empty-portfolio-illustration';
import { emptyPortfolioContent } from '@/features/portfolio/content/portfolio-state-content';
import type { PortfolioPositions } from '@/features/portfolio/types/portfolio-types';

export function PortfolioEmptyState({
  freshness,
}: {
  readonly freshness: PortfolioPositions['freshness'];
}) {
  const content = emptyPortfolioContent[freshness.status];

  return (
    <div className="panel overflow-hidden">
      <div className="grid items-center gap-8 px-6 py-10 sm:px-10 sm:py-12 md:grid-cols-[minmax(0,1fr)_16rem] md:gap-12">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            {content.eyebrow}
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">
            {content.title}
          </h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            {content.description}
          </p>
          <div className="mt-6 flex gap-3 border-t border-border pt-5 text-sm text-muted-foreground">
            <span aria-hidden="true" className="mt-0.5 text-success">
              ○
            </span>
            <p>{content.note}</p>
          </div>
        </div>
        <EmptyPortfolioIllustration />
      </div>
    </div>
  );
}
