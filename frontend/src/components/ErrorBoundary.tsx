import { Component, type ReactNode } from "react";

/** Shows the real error instead of a blank page if a screen crashes while rendering. */
export default class ErrorBoundary extends Component<{ children: ReactNode; onReset?: () => void }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div role="alert" className="card m-4 border-2 border-[var(--bad)] p-5">
        <div className="mb-1 text-lg font-semibold text-[var(--bad-ink)]">This screen hit an error</div>
        <p className="mb-3 text-sm">Please send this message to get it fixed:</p>
        <pre className="mb-3 overflow-auto rounded-lg bg-[var(--surface-2)] p-3 text-xs">{String(this.state.err.stack ?? this.state.err.message)}</pre>
        <button className="rounded-xl border border-[var(--line)] px-3 py-1.5 text-sm" onClick={() => { this.setState({ err: null }); this.props.onReset?.(); }}>Try again</button>
      </div>
    );
  }
}
