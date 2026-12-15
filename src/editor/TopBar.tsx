import { useEffect, useRef, useState } from "react";
import { cloudState, onCloud, type CloudState } from "./cloud";
import { downloadFile, downloadPage } from "./exporting";
import { edit, getState, redo, setState, undo, useStore, type Mode } from "./store";

const TABS: { mode: Mode; name: string; hint: string }[] = [
  { mode: "map", name: "Map", hint: "Draw the parts, areas and links" },
  { mode: "flows", name: "Flows", hint: "Script the requests that move through the map" },
  { mode: "page", name: "Page", hint: "The text around the map and the parts list" },
  { mode: "preview", name: "Preview", hint: "The finished page, as readers see it" },
];

export function TopBar() {
  const doc = useStore(s => s.doc);
  const mode = useStore(s => s.mode);
  const saved = useStore(s => s.saved);
  const canUndo = useStore(s => s.past.length > 0);
  const canRedo = useStore(s => s.future.length > 0);
  const notice = useStore(s => s.notice);
  const docsOpen = useStore(s => s.docsOpen);
  const [cloud, setCloud] = useState<CloudState>(cloudState());
  useEffect(() => onCloud(setCloud), []);
  const status = saved === "failed"
    ? "Not saved: this browser's storage is full or blocked. Choose Download, then Editable file, to keep your work."
    : saved === "saving" || cloud === "saving" ? "Saving…"
      : cloud === "on" ? "Saved to your claude.ai account"
        : cloud === "too-big" ? "Saved in this browser only. It's too big for your claude.ai store, so download the editable file to keep a copy."
          : cloud === "failed" ? "Saved in this browser. Your claude.ai store couldn't be reached."
            : "Saved in this browser";

  return (
    <header className="topbar" inert={docsOpen}>
      <button type="button" className="brand" onClick={() => setState({ docsOpen: true })} title="Your walkthroughs">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="var(--accent)" /><path d="M7 22h7v-8h11" stroke="#fff" strokeWidth="3" fill="none" /><circle cx="24" cy="14" r="3.5" fill="#fff" /></svg>
        <span>Walkthroughs</span>
      </button>
      <input
        className="title-input"
        aria-label="Walkthrough title"
        value={doc.title}
        onChange={e => edit(d => { d.title = e.target.value; }, "title")}
      />
      <nav className="tabs" aria-label="Editor sections">
        {TABS.map(t => (
          <button key={t.mode} type="button" className="tab" aria-pressed={mode === t.mode} title={t.hint}
            onClick={() => setState({ mode: t.mode, pick: null })}>
            {t.name}
          </button>
        ))}
      </nav>
      <span className="spacer" />
      {notice && <span className="notice" role="alert">{notice}</span>}
      <span className={"saved " + (saved === "failed" || cloud === "too-big" ? "failed" : saved)} role="status">{status}</span>
      <button type="button" className="btn" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">Undo</button>
      <button type="button" className="btn" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">Redo</button>
      <DownloadMenu />
    </header>
  );
}

// Each item says what its file is for, so nobody keeps the page as their only copy
function DownloadMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const first = useRef<"first" | "last">("first");
  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  const show = (at: "first" | "last") => { first.current = at; setOpen(true); };
  const close = () => { setOpen(false); button.current?.focus(); };

  useEffect(() => {
    if (!open) return;
    const list = items();
    list[first.current === "last" ? list.length - 1 : 0]?.focus();
    // A press anywhere else closes it
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);

  const choose = (what: "page" | "file") => {
    close();
    const doc = getState().doc;
    if (what === "page") downloadPage(doc); else downloadFile(doc);
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key === "Tab") return; // the menu closes once the keyboard leaves it
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") list[(i + 1) % list.length]?.focus();
    else if (e.key === "ArrowUp") list[(i - 1 + list.length) % list.length]?.focus();
    else if (e.key === "Home") list[0]?.focus();
    else if (e.key === "End") list[list.length - 1]?.focus();
    else if (e.key === "Escape") close();
    else if (e.key !== "Enter" && e.key !== " ") return;
    // The map's keys stay out of the menu
    e.stopPropagation();
    if (e.key !== "Enter" && e.key !== " ") e.preventDefault();
  };

  return (
    <span className="dl-wrap">
      <button ref={button} type="button" className="btn primary" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? "dl-menu" : undefined}
        onClick={() => (open ? setOpen(false) : show("first"))}
        onKeyDown={e => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          e.stopPropagation();
          show(e.key === "ArrowUp" ? "last" : "first");
        }}>
        Download<span className="caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="dl-menu" id="dl-menu" role="menu" aria-label="Download" ref={menu} onKeyDown={onMenuKey}
          onBlur={e => {
            const to = e.relatedTarget as Node | null;
            if (to && (menu.current?.contains(to) || button.current?.contains(to))) return;
            setOpen(false);
          }}>
          <button type="button" role="menuitem" tabIndex={-1} className="dl-item" onClick={() => choose("page")}>
            <span className="dl-name">Page <span className="dl-type">.html</span></span>
            <span className="dl-what">The finished walkthrough, for readers. It opens in any browser, but the editor can't open it again.</span>
          </button>
          <button type="button" role="menuitem" tabIndex={-1} className="dl-item" onClick={() => choose("file")}>
            <span className="dl-name">Editable file <span className="dl-type">.json</span></span>
            <span className="dl-what">Your walkthrough as you're building it. Import it from Walkthroughs to keep working on it, here or on another computer.</span>
          </button>
        </div>
      )}
    </span>
  );
}
