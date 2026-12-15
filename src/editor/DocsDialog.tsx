import { useEffect, useRef, useState } from "react";
import type { Doc } from "../model/types";
import { DocError, normalizeDoc } from "../model/normalize";
import { makeWalkthrough, newWalkthrough } from "./actions";
import { downloadFile } from "./exporting";
import { deleteDoc, listDocs, loadDoc, type DocInfo } from "./storage";
import { cloudDelete, cloudList, cloudLoad } from "./cloud";
import { ConfirmButton } from "./fields";
import { dropPendingSave, getState, openDoc, savedNow, setState, useStore } from "./store";

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function DocsDialog() {
  const current = useStore(s => s.doc);
  const saved = useStore(s => s.saved);
  const [docs, setDocs] = useState<DocInfo[]>(listDocs());
  const [remote, setRemote] = useState<Map<string, DocInfo>>(new Map());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // A walkthrough to open, held back while the open one isn't saved
  const [held, setHeld] = useState<Doc | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  // Numbers each load, so one that finishes after a newer one or after the dialog closes is dropped
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  const hasOpen = docs.some(d => d.id === current.id);
  const unsaved = saved === "failed";
  const canClose = hasOpen || unsaved;
  const close = () => { if (canClose) setState({ docsOpen: false }); };

  // Everything that replaces the open walkthrough comes through here, so nothing unsaved is lost
  const replace = async (load: () => Doc | null | Promise<Doc | null>, failed: string) => {
    const mine = ++request.current;
    setError("");
    setHeld(null);
    setBusy(true);
    try {
      const doc = await load();
      if (mine !== request.current) return;
      if (!doc) { setError(failed); return; }
      if (savedNow()) openDoc(doc); else setHeld(doc);
    } catch (e) {
      if (mine === request.current) setError(e instanceof DocError ? e.message : failed);
    } finally {
      if (mine === request.current) setBusy(false);
    }
  };

  // Walkthroughs saved to the viewer's claude.ai account, from this browser or another
  useEffect(() => {
    let live = true;
    cloudList().then(list => {
      if (!live || !list) return;
      setRemote(new Map(list.map(d => [d.id, d])));
      setDocs(merge(listDocs(), list));
    });
    return () => { live = false; };
  }, []);

  const fetchDoc = async (d: DocInfo): Promise<Doc | null> => {
    if (d.id === current.id) return getState().doc;
    const local = loadDoc(d.id);
    const r = remote.get(d.id);
    if (r && (!local || r.updated > local.updated)) return (await cloudLoad(d.id)) || local;
    return local;
  };

  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  // Tab stays inside the dialog while it's open
  const trapTab = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !dialog.current) return;
    const all = [...dialog.current.querySelectorAll<HTMLElement>("button, input, select, a[href]")].filter(x => !x.hasAttribute("disabled") && x.offsetParent !== null);
    if (!all.length) return;
    const first = all[0], last = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const example = () => replace(async () => {
    const mod: { default?: unknown } = await import("../../samples/starter.json");
    return makeWalkthrough((mod.default || mod) as Doc);
  }, "The example didn't load. Check the connection and try again.");

  const importFile = (f: File) => replace(async () => {
    const text = await f.text();
    // A downloaded page is the likeliest wrong file, so it gets its own message
    if (/^\s*<(!doctype html|html)/i.test(text)) throw new DocError("That's a downloaded page. The editor can't open pages, so pick the editable file (.json) instead.");
    const doc = normalizeDoc(JSON.parse(text));
    // A copy, so importing never overwrites a walkthrough already in this browser
    if (listDocs().some(d => d.id === doc.id)) doc.id = "w" + Date.now().toString(36);
    return doc;
  }, "That file couldn't be read. Pick an editable file (.json) this editor downloaded.");

  return (
    <div className="dialog-back" onPointerDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="docs-title" ref={dialog} onKeyDown={trapTab}>
        <div className="dialog-head">
          <h2 id="docs-title">Your walkthroughs</h2>
          {canClose && <button type="button" className="tip-x" aria-label="Close" onClick={close}>×</button>}
        </div>
        <p className="muted">Walkthroughs are saved in this browser as you work. Download the editable file to keep a copy or to move it to another computer.</p>
        {unsaved && (
          <div className="boxed" role="alert">
            <p className="warn">"{current.title || "Untitled walkthrough"}" isn't saved in this browser, because its storage is full or blocked. Download its editable file before you open another walkthrough, or the changes will be lost.</p>
            <div className="row">
              <button type="button" className="btn primary" onClick={() => downloadFile(getState().doc)}>Download its editable file</button>
              {held && <button type="button" className="btn danger" onClick={() => { const doc = held; setHeld(null); openDoc(doc); }}>Leave it unsaved</button>}
            </div>
          </div>
        )}
        <div className="row">
          <button type="button" className="btn primary" disabled={busy} onClick={() => replace(() => makeWalkthrough(), "")}>New walkthrough</button>
          <button type="button" className="btn" disabled={busy} onClick={example}>Start from the example</button>
          <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}>Import a file</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
        </div>
        {error && <p className="warn" role="alert">{error}</p>}
        {docs.length ? (
          <ul className="doc-list">
            {docs.map(d => (
              <li key={d.id} className={d.id === current.id ? "current" : ""}>
                <div className="grow">
                  <strong>{d.title || "Untitled walkthrough"}</strong>
                  <span className="muted">{d.id === current.id ? "Open now. " : ""}Edited {when(d.updated)}{remote.has(d.id) ? ". Saved to your claude.ai account" : ""}</span>
                </div>
                <button type="button" className="btn small" disabled={busy}
                  onClick={() => (d.id === current.id ? close() : replace(() => fetchDoc(d), "That walkthrough couldn't be loaded."))}>Open</button>
                <button type="button" className="btn small" disabled={busy} onClick={() => replace(async () => {
                  const doc = await fetchDoc(d);
                  return doc ? makeWalkthrough({ ...doc, title: doc.title + " (copy)" }) : null;
                }, "That walkthrough couldn't be loaded.")}>Make a copy</button>
                <button type="button" className="btn small" onClick={async () => { const doc = await fetchDoc(d); if (doc) downloadFile(doc); }}>Download editable file</button>
                <ConfirmButton label="Delete" ask="Select again to delete" onConfirm={() => {
                  // A load still on its way could open this walkthrough again, so it's dropped
                  request.current++;
                  setBusy(false);
                  setHeld(null);
                  // A save still waiting for this walkthrough would put it back
                  if (d.id === current.id) dropPendingSave();
                  deleteDoc(d.id);
                  cloudDelete(d.id);
                  remote.delete(d.id);
                  const rest = merge(listDocs(), [...remote.values()]);
                  setDocs(rest);
                  if (d.id === current.id) {
                    const next = rest[0] && loadDoc(rest[0].id);
                    if (next) openDoc(next); else newWalkthrough();
                    setState({ docsOpen: true });
                  }
                }} />
              </li>
            ))}
          </ul>
        ) : <p className="muted">Nothing saved yet.</p>}
      </div>
    </div>
  );
}

function merge(local: DocInfo[], remote: DocInfo[]): DocInfo[] {
  const m = new Map(local.map(d => [d.id, d]));
  for (const r of remote) { const l = m.get(r.id); if (!l || r.updated > l.updated) m.set(r.id, r); }
  return [...m.values()].sort((a, b) => b.updated - a.updated);
}
