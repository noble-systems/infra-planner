import { useEffect } from "react";
import { Canvas } from "./Canvas";
import { DocsDialog } from "./DocsDialog";
import { FlowsPanel, StepPanel } from "./FlowsPanel";
import { Inspector } from "./Inspector";
import { PagePanel } from "./PagePanel";
import { Palette } from "./Palette";
import { Preview } from "./Preview";
import { TopBar } from "./TopBar";
import { flushSave, getState, openDoc, redo, setState, undo, useStore } from "./store";
import { lastOpened, listDocs, loadDoc } from "./storage";
import { loadIcons } from "./assets";
import { cloudList, cloudLoad } from "./cloud";

export function App() {
  const mode = useStore(s => s.mode);
  const docsOpen = useStore(s => s.docsOpen);

  useEffect(() => {
    // Open the walkthrough from last time, or ask what to start with
    const last = lastOpened();
    const doc = (last && loadDoc(last)) || (listDocs()[0] && loadDoc(listDocs()[0].id));
    if (doc) openDoc(doc); else setState({ docsOpen: true });
    // A newer copy saved from another browser replaces this one before any edits
    cloudList().then(async list => {
      const open = getState().doc;
      const r = list?.find(d => d.id === open.id);
      if (!r || r.updated <= open.updated || getState().past.length) return;
      const newer = await cloudLoad(r.id);
      // Only if the same walkthrough is still open and untouched once the copy arrives
      if (newer && getState().doc === open && !getState().past.length) openDoc(newer);
    });
    loadIcons().catch(() => { /* the map and Preview try again when they need the icons */ });
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && !!e.target.closest("input, textarea, select");
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || typing || getState().docsOpen) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redo(); }
      else if (k === "s") { e.preventDefault(); flushSave(); }
    };
    const leave = () => { if (getState().saved === "saving") flushSave(); };
    window.addEventListener("keydown", key);
    window.addEventListener("beforeunload", leave);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("beforeunload", leave); };
  }, []);

  return (
    <div className="app">
      <TopBar />
      <div className={"work mode-" + mode} inert={docsOpen}>
        {mode === "map" && (
          <>
            <Palette />
            <Canvas mode="map" />
            <Inspector />
          </>
        )}
        {mode === "flows" && (
          <>
            <FlowsPanel />
            <Canvas mode="flows" />
            <StepPanel />
          </>
        )}
        {mode === "page" && <PagePanel />}
        {mode === "preview" && <Preview />}
      </div>
      {docsOpen && <DocsDialog />}
    </div>
  );
}
