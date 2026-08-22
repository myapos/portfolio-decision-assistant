export type ValueProvenance =
  'broker-reported' | 'derived' | 'externally-sourced';

export type UnavailableReason =
  'not-reported' | 'not-applicable' | 'insufficient-data';

export type AvailableObservedValue<T> = Readonly<{
  status: 'available';
  value: T;
  provenance: ValueProvenance;
}>;

export type UnavailableObservedValue = Readonly<{
  status: 'unavailable';
  reason: UnavailableReason;
}>;

export type ObservedValue<T> =
  AvailableObservedValue<T> | UnavailableObservedValue;

export function brokerReported<T>(value: T): AvailableObservedValue<T> {
  return Object.freeze({
    status: 'available',
    value,
    provenance: 'broker-reported' as const,
  });
}

export function derived<T>(value: T): AvailableObservedValue<T> {
  return Object.freeze({
    status: 'available',
    value,
    provenance: 'derived' as const,
  });
}

export function externallySourced<T>(value: T): AvailableObservedValue<T> {
  return Object.freeze({
    status: 'available',
    value,
    provenance: 'externally-sourced' as const,
  });
}

export function unavailable(
  reason: UnavailableReason,
): UnavailableObservedValue {
  return Object.freeze({
    status: 'unavailable',
    reason,
  });
}
