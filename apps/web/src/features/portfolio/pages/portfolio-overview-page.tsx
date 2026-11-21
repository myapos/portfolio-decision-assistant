import { PortfolioOverviewHighlights } from '@/features/portfolio/components/portfolio-overview-highlights';
import { PortfolioPageIntroduction } from '@/features/portfolio/components/portfolio-page-introduction';
import { PortfolioOverviewSkeleton } from '@/features/portfolio/components/portfolio-overview-skeleton';
import { PortfolioValuationSummary } from '@/features/portfolio/components/portfolio-valuation-summary';
import { usePortfolioValuation } from '@/features/portfolio/queries/use-portfolio-valuation';
import type {
  OwnedPortfolioPositionsAccount,
  PortfolioAllocation,
} from '@/features/portfolio/types/portfolio-types';
import { cashSummaryLabel } from '@/features/portfolio/utils/cash-summary-label';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioOverviewPage({
  accounts,
  allocation,
  allocationError,
  allocationPending,
  reportingCurrencyError,
  reportingCurrencyPending,
  setReportingCurrency,
  valuation,
}: {
  readonly accounts: readonly OwnedPortfolioPositionsAccount[];
  readonly allocation?: PortfolioAllocation;
  readonly allocationError: boolean;
  readonly allocationPending: boolean;
  readonly reportingCurrencyError: boolean;
  readonly reportingCurrencyPending: boolean;
  readonly setReportingCurrency: (currency: string) => void;
  readonly valuation: ReturnType<typeof usePortfolioValuation>;
}) {
  return (
    <div className="space-y-6">
      <PortfolioPageIntroduction
        eyebrow="At a glance"
        title="Portfolio overview"
        description="Your current value, performance, allocation, insights, and cash in one concise view."
      />
      <RenderWhen condition={valuation.isPending}>
        {() => <PortfolioOverviewSkeleton />}
      </RenderWhen>
      <RenderWhen condition={valuation.isError}>
        {() => (
          <div className="panel p-5 text-warning" role="status">
            Portfolio valuation is temporarily unavailable. Existing account
            data remains available under Accounts.
          </div>
        )}
      </RenderWhen>
      <RenderWhen condition={valuation.isSuccess && valuation.data}>
        {(availableValuation) => (
          <>
            <PortfolioValuationSummary
              accounts={accounts}
              isUpdatingCurrency={reportingCurrencyPending}
              reportingCurrencyError={reportingCurrencyError}
              valuation={availableValuation}
              onReportingCurrencyChange={setReportingCurrency}
            />
            <PortfolioOverviewHighlights
              {...(allocation ? { allocation } : {})}
              allocationError={allocationError}
              allocationPending={allocationPending}
              cashSummary={cashSummaryLabel(availableValuation.cashSubtotal)}
            />
          </>
        )}
      </RenderWhen>
    </div>
  );
}
