import { useMemo, useRef, useState } from "react";
import type { AreaPreset, CatalogEntry } from "../model/types";
import { AREA_ORDER, AREA_PRESETS } from "../model/defaults";
import { CATEGORIES, COMMON, catalog, entry, lifecycle, lifecycleShort, search, searchAreas } from "../library";
import { useIcons } from "./assets";
import { AreaSwatch, Icon } from "./Icon";
import { MapList } from "./MapList";
import { addArea, addNode, freeSpot } from "./ops";
import { edit, getState, select } from "./store";
import { viewCentre } from "./view";

function drag(e: React.DragEvent, type: "node" | "area", key: string) {
  e.dataTransfer.setData("application/x-walkthrough", JSON.stringify({ type, key }));
  e.dataTransfer.effectAllowed = "copy";
}

function placeNode(key: string) {
  const [x, y] = freeSpot(getState().doc.nodes, ...viewCentre());
  let id = "";
  edit(d => { id = addNode(d, key, x, y); });
  select([{ kind: "node", id }]);
}

function placeArea(preset: AreaPreset) {
  const [x, y] = viewCentre();
  let id = "";
  edit(d => { id = addArea(d, preset, x, y); });
  select([{ kind: "area", id }]);
}

function AreaItem({ p }: { p: AreaPreset }) {
  const s = AREA_PRESETS[p];
  return (
    <li>
      <button type="button" className="pal-item" draggable onDragStart={ev => drag(ev, "area", p)} onClick={() => placeArea(p)}
        title={`${s.name}. Drag onto the map, or select to add it in the middle.`}>
        <AreaSwatch preset={p} size={28} />
        <span className="pal-name">{s.name}</span>
      </button>
    </li>
  );
}

function Item({ e }: { e: CatalogEntry }) {
  const life = lifecycle(e.key);
  return (
    <li>
      <button type="button" className="pal-item" draggable onDragStart={ev => drag(ev, "node", e.key)} onClick={() => placeNode(e.key)}
        title={`${e.name}${e.service ? ` (${e.service})` : ""}. Drag onto the map, or select to add it in the middle.`}>
        <Icon k={e.key} size={28} />
        <span className="pal-name">
          {e.name}
          {e.service && <span className="pal-sub">{e.service}</span>}
          {life && <span className="pal-sub pal-life">{lifecycleShort(life)}</span>}
        </span>
      </button>
    </li>
  );
}

function Parts({ q, open, setOpen }: { q: string; open: string | null; setOpen: (c: string | null) => void }) {
  const hits = useMemo(() => search(q), [q]);
  const areaHits = useMemo(() => searchAreas(q), [q]);
  const byCat = useMemo(() => {
    const m = new Map<string, CatalogEntry[]>();
    for (const c of CATEGORIES) m.set(c, []);
    for (const e of catalog) if (e.kind !== "group") m.get(e.category)?.push(e);
    // Services AWS has retired or closed go last in their category
    const gone = (e: CatalogEntry) => { const l = lifecycle(e.key); return l && l.status !== "ending" ? 1 : 0; };
    for (const list of m.values()) list.sort((a, b) => gone(a) - gone(b) || (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "service" ? -1 : 1));
    return m;
  }, []);

  return (
    <div className="side-body">
      {q ? (
        <>
          {areaHits.length > 0 && (
            <>
              <h3 className="side-h">Areas</h3>
              <ul className="pal-list">{areaHits.map(p => <AreaItem key={p} p={p} />)}</ul>
            </>
          )}
          <h3 className="side-h">
            {!hits.length ? (areaHits.length ? "No services match" : "Nothing matches")
              : areaHits.length ? "Services and parts"
                : `${hits.length}${hits.length === 80 ? "+" : ""} ${hits.length === 1 ? "match" : "matches"}`}
          </h3>
          <ul className="pal-list">{hits.map(e => <Item key={e.key} e={e} />)}</ul>
        </>
      ) : (
        <>
          <h3 className="side-h">Areas</h3>
          <ul className="pal-list">{AREA_ORDER.map(p => <AreaItem key={p} p={p} />)}</ul>
          <h3 className="side-h">Common parts</h3>
          <ul className="pal-list">{COMMON.map(k => { const e = entry(k); return e ? <Item key={k} e={e} /> : null; })}</ul>
          <h3 className="side-h">Every service</h3>
          {CATEGORIES.map(c => (
            <div key={c} className="pal-cat">
              <button type="button" className="pal-cat-btn" aria-expanded={open === c} onClick={() => setOpen(open === c ? null : c)}>
                <span>{c}</span><span className="pal-count">{byCat.get(c)!.length}</span>
              </button>
              {open === c && <ul className="pal-list">{byCat.get(c)!.map(e => <Item key={e.key} e={e} />)}</ul>}
            </div>
          ))}
          <p className="side-fine">Icons are the official AWS Architecture Icons.</p>
        </>
      )}
    </div>
  );
}

type View = "add" | "map";

// The left panel on the Map tab: the parts to add, or a list of what's already on the map
export function Palette() {
  useIcons();
  const [view, setView] = useState<View>(() => { try { return localStorage.getItem("wb.left") === "map" ? "map" : "add"; } catch { return "add"; } });
  const [q, setQ] = useState("");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const show = (v: View) => {
    setView(v);
    panel.current?.scrollTo(0, 0);
    try { localStorage.setItem("wb.left", v); } catch { /* storage blocked */ }
  };

  return (
    <aside className="side palette" ref={panel} aria-label={view === "map" ? "On the map" : "Parts to add"}>
      <div className="side-head">
        <div className="segs view-switch" role="group" aria-label="Left panel">
          <button type="button" className="seg" aria-pressed={view === "add"} onClick={() => show("add")}>Add parts</button>
          <button type="button" className="seg" aria-pressed={view === "map"} onClick={() => show("map")}>On the map</button>
        </div>
        {view === "add" ? (
          <input type="search" className="field" placeholder="Search AWS services" value={q} onChange={e => setQ(e.target.value)} aria-label="Search AWS services" />
        ) : (
          <input type="search" className="field" placeholder="Find on the map" value={find} onChange={e => setFind(e.target.value)} aria-label="Find on the map"
            onKeyDown={e => {
              // Down goes into the list and selects the first row
              if (e.key !== "ArrowDown") return;
              const first = e.currentTarget.closest(".palette")?.querySelector<HTMLElement>('[role="listbox"] [data-row]');
              if (!first) return;
              e.preventDefault();
              first.focus();
              first.click();
            }} />
        )}
      </div>
      {view === "add" ? <Parts q={q} open={open} setOpen={setOpen} /> : <MapList q={find} onAddParts={() => show("add")} />}
    </aside>
  );
}
