import { Component, type ReactNode } from "react";
import { downloadFile } from "./exporting";
import { flushSave, getState } from "./store";

// Shown instead of a blank page when part of the editor throws
export class Crash extends Component<{ children: ReactNode }, { error: Error | null; saved: boolean }> {
  state: { error: Error | null; saved: boolean } = { error: null, saved: true };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch() {
    try { flushSave(); } catch { /* storage can fail too */ }
    this.setState({ saved: getState().saved === "saved" });
  }

  render() {
    const { error, saved } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>Something went wrong in the editor</h1>
        <p>
          {saved
            ? "Your walkthrough is saved in this browser up to the last change. Download its editable file to keep a copy, then reload the editor."
            : "Your latest changes couldn't be saved in this browser. Download the editable file now to keep them, then reload the editor."}
        </p>
        <div className="row">
          <button type="button" className="btn primary" onClick={() => downloadFile(getState().doc)}>Download the editable file</button>
          <button type="button" className="btn" onClick={() => location.reload()}>Reload the editor</button>
        </div>
        <p className="muted">What went wrong: {error.message || String(error)}</p>
      </div>
    );
  }
}
