import { portfolioErrorContent } from '@/features/portfolio/content/portfolio-state-content';
import { getPortfolioRequestErrorKind } from '@/features/portfolio/queries/portfolio-request-error';

export function PortfolioErrorState({
  error,
  onRetry,
}: {
  readonly error: unknown;
  readonly onRetry: () => void;
}) {
  const content = portfolioErrorContent[getPortfolioRequestErrorKind(error)];

  return (
    <div className="panel overflow-hidden border-danger/40" role="alert">
      <div className="grid items-center gap-8 px-6 py-10 sm:px-10 sm:py-12 md:grid-cols-[minmax(0,1fr)_16rem] md:gap-12">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-danger">
            {content.eyebrow}
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight">
            {content.title}
          </h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            {content.description}
          </p>
          <div className="mt-6 flex flex-col items-start gap-4 border-t border-border pt-5 sm:flex-row sm:items-center">
            <button className="button-primary" onClick={onRetry} type="button">
              Try again
            </button>
            <p className="text-sm text-muted-foreground">{content.note}</p>
          </div>
        </div>
        <PortfolioConnectionErrorIllustration />
      </div>
    </div>
  );
}
import { PortfolioConnectionErrorIllustration } from '@/features/portfolio/components/portfolio-connection-error-illustration';
