import { useState, type FormEvent } from 'react';
import { PortfolioAllocationWarnings } from '@/features/portfolio/components/portfolio-allocation-warnings';

import { allocationUnavailableReasonMessage } from '@/features/portfolio/content/portfolio-allocation-content';
import type { PortfolioAllocation } from '@/features/portfolio/types/portfolio-types';
import {
  formatPortfolioMoney,
  humanize,
} from '@/features/portfolio/utils/portfolio-formatters';
import { useSetPortfolioAllocationPlan } from '@/features/portfolio/queries/use-set-portfolio-allocation-plan';
import type {
  PortfolioAllocationPlanOverridesItem,
  PortfolioAllocationPlanTargetsItem,
} from '@/generated/api/models';
import { RenderWhen } from '@/shared/components/render-when';
import { LoadingSpinner } from '@/shared/components/loading-spinner';

type TargetAssetClass = PortfolioAllocationPlanTargetsItem['assetClass'];
type InstrumentAssetClass = PortfolioAllocationPlanOverridesItem['assetClass'];

const targetAssetClasses: readonly TargetAssetClass[] = [
  'stock',
  'fund',
  'bond',
  'option',
  'future',
  'forex',
  'crypto',
  'cash',
  'other',
];
const instrumentAssetClasses: readonly InstrumentAssetClass[] =
  targetAssetClasses.filter(
    (value): value is InstrumentAssetClass => value !== 'cash',
  );

export function PortfolioAllocationPanel({
  allocation,
}: {
  readonly allocation: PortfolioAllocation;
}) {
  const save = useSetPortfolioAllocationPlan();
  const [targets, setTargets] = useState<Record<string, string>>(() =>
    initialTargets(allocation),
  );
  const [classifications, setClassifications] = useState<
    Record<string, InstrumentAssetClass>
  >(() => initialClassifications(allocation));
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null,
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const configuredTargets = targetAssetClasses.flatMap((assetClass) => {
      const targetPercentage = targets[assetClass]?.trim() ?? '';
      return targetPercentage === '' || targetPercentage === '0'
        ? []
        : [{ assetClass, targetPercentage }];
    });
    if (
      !percentagesTotalOneHundred(
        configuredTargets.map((x) => x.targetPercentage),
      )
    ) {
      setValidationMessage('Targets must add up to exactly 100%.');
      return;
    }
    const overrides = allocation.classifications.flatMap((classification) => {
      const selected = selectedClassification(classification, classifications);
      if (
        selected === undefined ||
        selected === classification.canonicalAssetClass
      ) {
        return [];
      }
      return [
        {
          provider: classification.provider,
          providerAccountId: classification.providerAccountId,
          providerInstrumentId: classification.providerInstrumentId,
          assetClass: selected,
        },
      ];
    });
    setValidationMessage(null);
    save.mutate({ targets: configuredTargets, overrides });
  }

  return (
    <section
      aria-labelledby="allocation-title"
      className="panel space-y-5 p-5 sm:p-6"
    >
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Application-owned plan
        </p>
        <h2 className="mt-1 text-2xl font-semibold" id="allocation-title">
          Target allocation and drift
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Compare the current portfolio value with your targets. Positive drift
          is above target; negative drift is below target.
        </p>
      </div>

      {allocation.status === 'available' ? (
        <>
          <PortfolioAllocationWarnings warnings={allocation.warnings} />
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">
                Current allocation compared with configured targets
              </caption>
              <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3" scope="col">
                    Asset class
                  </th>
                  <th className="px-4 py-3 text-right" scope="col">
                    Current value
                  </th>
                  <th className="px-4 py-3 text-right" scope="col">
                    Current
                  </th>
                  <th className="px-4 py-3 text-right" scope="col">
                    Target
                  </th>
                  <th className="px-4 py-3 text-right" scope="col">
                    Drift
                  </th>
                </tr>
              </thead>
              <tbody>
                {allocation.categories.map((category) => (
                  <tr
                    className="border-t border-border"
                    key={category.assetClass}
                  >
                    <th className="px-4 py-3 capitalize" scope="row">
                      {humanize(category.assetClass)}
                      <RenderWhen condition={category.concentrated}>
                        {() => (
                          <span className="ml-2 text-xs font-normal text-warning">
                            Concentrated
                          </span>
                        )}
                      </RenderWhen>
                    </th>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatPortfolioMoney(
                        category.currentValue,
                        allocation.currency,
                      )}{' '}
                      <span className="text-xs text-muted-foreground">
                        {allocation.currency}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {category.currentPercentage}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {category.targetPercentage}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {category.driftPercentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : allocation.status === 'unavailable' ? (
        <div className="status status-warning" role="status">
          Allocation is unavailable:
          <ul className="mt-2 list-disc pl-5">
            {allocation.reasons.map((reason) => (
              <li key={reason}>{allocationUnavailableReasonMessage(reason)}</li>
            ))}
          </ul>
          <p className="mt-2">Your saved targets are retained.</p>
        </div>
      ) : (
        <div className="status status-neutral" role="status">
          Set targets below to start measuring allocation drift.
        </div>
      )}

      <details className="animated-disclosure">
        <summary className="cursor-pointer font-semibold">
          Configure allocation plan
        </summary>
        <form className="mt-4 space-y-6" onSubmit={submit}>
          <fieldset>
            <legend className="font-medium">Target percentages</legend>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter positive targets that total exactly 100%.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {targetAssetClasses.map((assetClass) => (
                <label className="text-sm" key={assetClass}>
                  <span className="mb-1 block capitalize">
                    {humanize(assetClass)}
                  </span>
                  <span className="flex items-center gap-2">
                    <input
                      className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 tabular-nums"
                      inputMode="decimal"
                      max="100"
                      min="0"
                      onChange={(event) => {
                        save.reset();
                        setValidationMessage(null);
                        setTargets((current) => ({
                          ...current,
                          [assetClass]: event.target.value,
                        }));
                      }}
                      step="0.0001"
                      type="number"
                      value={targets[assetClass] ?? ''}
                    />
                    <span aria-hidden="true">%</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <RenderWhen
            condition={
              allocation.classifications.length > 0 &&
              allocation.classifications
            }
          >
            {(availableClassifications) => (
              <fieldset>
                <legend className="font-medium">
                  Instrument classification
                </legend>
                <p className="mt-1 text-sm text-muted-foreground">
                  Correct a broker-derived asset class when necessary. Your
                  override remains application-owned.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {availableClassifications.map((classification) => {
                    const key = classificationKey(classification);
                    return (
                      <label className="text-sm" key={key}>
                        <span className="mb-1 block font-medium">
                          {classification.symbol ??
                            classification.providerInstrumentId}
                        </span>
                        <select
                          className="w-full rounded-md border border-border bg-background px-3 py-2"
                          onChange={(event) => {
                            save.reset();
                            setValidationMessage(null);
                            setClassifications((current) => ({
                              ...current,
                              [key]: event.target.value as InstrumentAssetClass,
                            }));
                          }}
                          value={
                            selectedClassification(
                              classification,
                              classifications,
                            ) ?? ''
                          }
                        >
                          <option disabled value="">
                            Select asset class
                          </option>
                          {instrumentAssetClasses.map((assetClass) => (
                            <option key={assetClass} value={assetClass}>
                              {humanize(assetClass)}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </RenderWhen>

          <RenderWhen condition={validationMessage}>
            {(message) => (
              <p className="text-sm text-warning" role="alert">
                {message}
              </p>
            )}
          </RenderWhen>
          <RenderWhen condition={save.isError}>
            {() => (
              <p className="text-sm text-warning" role="alert">
                The allocation plan could not be saved. Check the targets and
                try again.
              </p>
            )}
          </RenderWhen>
          <RenderWhen condition={save.isSuccess}>
            {() => (
              <p className="text-sm text-positive" role="status">
                Allocation plan saved.
              </p>
            )}
          </RenderWhen>
          <button
            className="button-primary inline-flex min-w-48 items-center justify-center gap-2"
            disabled={save.isPending}
            type="submit"
          >
            <RenderWhen condition={save.isPending}>
              {() => <LoadingSpinner />}
            </RenderWhen>
            {save.isPending ? 'Saving…' : 'Save allocation plan'}
          </button>
          <RenderWhen condition={allocation.status !== 'unconfigured'}>
            {() => (
              <button
                className="button-secondary ml-3"
                disabled={save.isPending}
                onClick={() => {
                  save.reset();
                  setTargets({});
                  setClassifications({});
                  setValidationMessage(null);
                  save.mutate({ targets: [], overrides: [] });
                }}
                type="button"
              >
                Clear plan
              </button>
            )}
          </RenderWhen>
        </form>
      </details>
    </section>
  );
}

function initialTargets(
  allocation: PortfolioAllocation,
): Record<string, string> {
  const targets: Record<string, string> = {};
  if (allocation.status === 'available') {
    for (const category of allocation.categories) {
      if (
        category.assetClass !== 'unclassified' &&
        category.targetPercentage !== '0'
      ) {
        targets[category.assetClass] = category.targetPercentage;
      }
    }
  } else if (allocation.status === 'unavailable') {
    for (const target of allocation.targets) {
      targets[target.assetClass] = target.targetPercentage;
    }
  }
  return targets;
}

function initialClassifications(
  allocation: PortfolioAllocation,
): Record<string, InstrumentAssetClass> {
  return Object.fromEntries(
    allocation.classifications.flatMap((classification) =>
      classification.effectiveAssetClass === 'unclassified' ||
      classification.effectiveAssetClass === 'cash'
        ? []
        : [
            [
              classificationKey(classification),
              classification.effectiveAssetClass,
            ],
          ],
    ),
  );
}

function selectedClassification(
  classification: PortfolioAllocation['classifications'][number],
  selections: Readonly<Record<string, InstrumentAssetClass>>,
): InstrumentAssetClass | undefined {
  const selected = selections[classificationKey(classification)];
  if (selected !== undefined) return selected;
  return classification.effectiveAssetClass === 'unclassified' ||
    classification.effectiveAssetClass === 'cash'
    ? undefined
    : classification.effectiveAssetClass;
}

function classificationKey(classification: {
  readonly provider: string;
  readonly providerAccountId: string;
  readonly providerInstrumentId: string;
}): string {
  return JSON.stringify([
    classification.provider,
    classification.providerAccountId,
    classification.providerInstrumentId,
  ]);
}

function percentagesTotalOneHundred(values: readonly string[]): boolean {
  try {
    return (
      values.reduce((total, value) => total + percentageUnits(value), 0n) ===
      1_000_000n
    );
  } catch {
    return false;
  }
}

function percentageUnits(value: string): bigint {
  const match = value.match(/^(\d+)(?:\.(\d{1,4}))?$/u);
  if (match === null) throw new TypeError('Invalid percentage');
  const [, whole = '0', fraction = ''] = match;
  return BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, '0'));
}
