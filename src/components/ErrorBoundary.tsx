import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected display error.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error captured and displayed via clean fallback UI
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#060608] px-6 text-center text-[#F8FAFC]">
          <p className="font-display text-3xl font-bold tracking-wide text-white">Mayor Motors</p>
          <p className="mt-3 max-w-md text-sm text-zinc-300">
            Something interrupted the page from loading cleanly. Please reload to continue.
          </p>
          <p className="mt-2 max-w-md font-mono text-xs text-zinc-500">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-6 rounded-lg bg-[#DC2626] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C]"
          >
            Reload Showroom
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
