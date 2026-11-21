import { usePortfolioInsights } from '@/features/portfolio/queries/use-portfolio-insights';
import { PortfolioInsightsSkeleton } from '@/features/portfolio/components/portfolio-insights-skeleton';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioInsights() {
  const result = usePortfolioInsights();
  return (
    <section
      aria-labelledby="insights-title"
      className="panel space-y-5 p-5 sm:p-6"
    >
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Explainable rules
        </p>
        <h2 className="mt-1 text-2xl font-semibold" id="insights-title">
          Portfolio insights
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Current portfolio signals with the evidence and threshold behind each
          result.
        </p>
      </div>
      <RenderWhen condition={result.isPending}>
        {() => <PortfolioInsightsSkeleton />}
      </RenderWhen>
      <RenderWhen condition={result.isError}>
        {() => (
          <p className="status status-warning" role="alert">
            Portfolio insights are temporarily unavailable.
          </p>
        )}
      </RenderWhen>
      <RenderWhen condition={result.isSuccess && result.data}>
        {(data) => (
          <>
            {data.insights.length === 0 ? (
              <p className="status status-neutral" role="status">
                No current rule thresholds are exceeded.
              </p>
            ) : (
              <ul className="grid gap-3">
                {data.insights.map((insight) => (
                  <li
                    className="rounded-xl border border-border p-4"
                    key={insight.id}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-semibold">{insight.title}</h3>
                      <span
                        className={
                          insight.severity === 'warning'
                            ? 'text-sm font-medium text-warning'
                            : 'text-sm font-medium text-muted-foreground'
                        }
                      >
                        {insight.severity === 'warning'
                          ? 'Needs attention'
                          : 'Information'}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {insight.explanation}
                    </p>
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                      {insight.evidence.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
            <details className="animated-disclosure">
              <summary className="cursor-pointer font-medium">
                Scope and limitations
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {data.limitations.map((limitation) => (
                  <li key={limitation}>{limitation}</li>
                ))}
              </ul>
            </details>
          </>
        )}
      </RenderWhen>
    </section>
  );
}
