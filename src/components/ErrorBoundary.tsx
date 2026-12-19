import { Component, type ReactNode } from 'react';

/** Shows a way out instead of a blank page if the app ever fails to draw. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-3xl space-y-6 px-4 py-20">
        <h1 className="font-display text-4xl font-extrabold">Something broke on this page</h1>
        <p className="text-xl">Your notes were never saved anywhere. Reload to start again.</p>
        <button
          type="button"
          className="min-h-11 cursor-pointer border-2 border-amber bg-amber px-6 py-3 text-lg font-bold text-night"
          onClick={() => window.location.reload()}
        >
          Reload Jugnu
        </button>
      </div>
    );
  }
}
