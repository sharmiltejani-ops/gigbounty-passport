import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen cutting-mat-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#f9f6ef] p-7 border border-[#1b2d5a]/20 shadow-xl text-center">
            <h1 className="font-display text-2xl font-extrabold text-[#12192c]">
              Passport View Interrupted
            </h1>
            <p className="mt-2 text-sm text-[#4a556f] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 rounded-lg bg-[#183c94] text-white text-sm font-semibold cursor-pointer"
            >
              Reload Passport
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
