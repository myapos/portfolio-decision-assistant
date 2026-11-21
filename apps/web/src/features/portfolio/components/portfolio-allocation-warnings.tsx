import { allocationWarningMessage } from '@/features/portfolio/utils/allocation-warning-message';
import { RenderWhen } from '@/shared/components/render-when';

export function PortfolioAllocationWarnings({
  warnings,
}: {
  readonly warnings: readonly string[];
}) {
  return (
    <RenderWhen condition={warnings.length > 0 && warnings}>
      {(availableWarnings) => (
        <div className="status status-warning" role="status">
          {availableWarnings.map(allocationWarningMessage).join(' ')}
        </div>
      )}
    </RenderWhen>
  );
}
