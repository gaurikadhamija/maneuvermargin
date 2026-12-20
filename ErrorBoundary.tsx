import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ManeuverMargin ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#100F0E] text-[#F4E9DD] flex items-center justify-center p-6">
          <div className="max-w-md w-full mm-panel-deep p-8 space-y-4 text-center">
            <div className="font-display text-xs tracking-[0.18em] text-[#D99A65] uppercase">
              ManeuverMargin
            </div>
            <h1 className="font-display text-xl font-semibold">
              Something interrupted the view
            </h1>
            <p className="text-xs text-[#A47753] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
