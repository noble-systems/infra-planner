import { useEffect, useState } from "react";
import type { CompileProblem } from "../render/compile";
import { buildPage, downloadPage } from "./exporting";
import { inArtifact } from "./host";
import { setState, useStore } from "./store";

type Theme = "system" | "light" | "dark";

export function Preview() {
  const doc = useStore(s => s.doc);
  const [html, setHtml] = useState("");
  const [problems, setProblems] = useState<CompileProblem[]>([]);
  const [size, setSize] = useState(0);
  const [theme, setTheme] = useState<Theme>("system");
  const [phone, setPhone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    buildPage(doc).then(r => {
      if (!live) return;
      const themed = theme === "system" ? r.html : r.html.replace('<html lang="en">', `<html lang="en" data-theme="${theme}">`);
      setHtml(themed);
      setProblems(r.problems);
      setSize(r.bytes);
      setFailed(false);
    }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [doc, theme, attempt]);

  const openTab = () => {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  return (
    <div className="preview">
      <div className="preview-bar">
        <div className="segs" role="group" aria-label="Colours">
          {(["system", "light", "dark"] as Theme[]).map(t => (
            <button key={t} type="button" className="seg" aria-pressed={theme === t} onClick={() => setTheme(t)}>
              {t === "system" ? "System colours" : t === "light" ? "Light" : "Dark"}
            </button>
          ))}
        </div>
        <div className="segs" role="group" aria-label="Width">
          <button type="button" className="seg" aria-pressed={!phone} onClick={() => setPhone(false)}>Full width</button>
          <button type="button" className="seg" aria-pressed={phone} onClick={() => setPhone(true)}>Phone</button>
        </div>
        <span className="spacer" />
        {failed ? (
          <span className="warn" role="alert">
            The page couldn't be built, because the icons didn't load. <button type="button" className="btn small" onClick={() => setAttempt(a => a + 1)}>Try again</button>
          </span>
        ) : <span className="muted">{size ? `${Math.round(size / 1024)} KB, one file` : "Building…"}</span>}
        {!inArtifact() && <button type="button" className="btn" onClick={openTab} disabled={!html}>Open in a new tab</button>}
        <button type="button" className="btn primary" onClick={() => downloadPage(doc)} title="The finished walkthrough, for readers. The editor can't open it again.">Download page</button>
      </div>
      {problems.length > 0 && (
        <div className="problems" role="status">
          <strong>{problems.length === 1 ? "One thing to check:" : `${problems.length} things to check:`}</strong>
          <ul>
            {problems.slice(0, 8).map((p, i) => (
              <li key={i}>
                <button type="button" className="linkish" onClick={() => {
                  const f = doc.flows.find(x => x.name === p.flow);
                  if (f) setState({ mode: "flows", flow: f.id, step: f.steps[p.step - 1]?.id || null });
                }}>{p.flow}, step {p.step}</button>: {p.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className={"preview-stage" + (phone ? " phone" : "")}>
        <iframe title="Preview of the finished page" srcDoc={html} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" />
      </div>
    </div>
  );
}
