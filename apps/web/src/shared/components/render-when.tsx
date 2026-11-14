import type { ReactNode } from 'react';

type RenderWhenProps<T> = {
  readonly condition: T | false | null | undefined;
  readonly children: (value: T) => ReactNode;
};

export function RenderWhen<T>({
  condition,
  children,
}: RenderWhenProps<T>): ReactNode {
  if (condition === false || condition === null || condition === undefined) {
    return null;
  }

  return children(condition);
}
