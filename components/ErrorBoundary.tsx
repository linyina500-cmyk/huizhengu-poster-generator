
import React, { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-red-50 p-8">
          <div className="bg-white p-6 rounded-lg shadow-xl border border-red-200 max-w-lg w-full">
            <div className="text-red-600 text-4xl mb-4">⚠️</div>
            <h1 className="text-xl font-bold text-red-700 mb-2">程序发生错误</h1>
            <div className="bg-slate-900 text-red-300 p-4 rounded-md font-mono text-xs overflow-auto max-h-60 mb-4">
              <pre>{this.state.error?.stack || this.state.error?.toString()}</pre>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors font-medium"
            >
              刷新页面
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
