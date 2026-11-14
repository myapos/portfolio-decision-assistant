import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RenderWhen } from '@/shared/components/render-when';

describe('RenderWhen', () => {
  it('does not evaluate or render its child when the condition is false', () => {
    const renderChild = vi.fn(() => <p>Hidden content</p>);

    render(<RenderWhen condition={false}>{renderChild}</RenderWhen>);

    expect(renderChild).not.toHaveBeenCalled();
    expect(screen.queryByText('Hidden content')).not.toBeInTheDocument();
  });

  it('passes a satisfied condition value to its rendered child', () => {
    const result = { message: 'Visible content' };

    render(
      <RenderWhen condition={result}>
        {(value) => <p>{value.message}</p>}
      </RenderWhen>,
    );

    expect(screen.getByText('Visible content')).toBeInTheDocument();
  });
});
