import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingSpinner } from '@/shared/components/loading-spinner';
import { Skeleton } from '@/shared/components/skeleton';

describe('loading feedback primitives', () => {
  it('keeps decorative loading feedback out of the accessibility tree', () => {
    const { container } = render(
      <div>
        <Skeleton className="h-4" />
        <LoadingSpinner />
      </div>,
    );

    expect(container.querySelector('.skeleton')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(container.querySelector('.loading-spinner')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
