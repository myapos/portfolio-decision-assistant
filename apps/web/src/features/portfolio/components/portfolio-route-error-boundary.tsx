import { Component, type ReactNode } from 'react';

interface PortfolioRouteErrorBoundaryProps {
  readonly children: ReactNode;
  readonly resetKey: string;
}

interface PortfolioRouteErrorBoundaryState {
  readonly hasError: boolean;
}

export class PortfolioRouteErrorBoundary extends Component<
  PortfolioRouteErrorBoundaryProps,
  PortfolioRouteErrorBoundaryState
> {
  state: PortfolioRouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): PortfolioRouteErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(previous: PortfolioRouteErrorBoundaryProps) {
    if (this.state.hasError && previous.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="panel p-6" role="alert">
        <h2 className="text-xl font-semibold">
          This portfolio section could not be loaded
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The application may have been updated or the section download may have
          been interrupted. Reload the page to try again.
        </p>
        <button
          className="button-primary mt-5"
          onClick={() => window.location.reload()}
          type="button"
        >
          Reload page
        </button>
      </div>
    );
  }
}
