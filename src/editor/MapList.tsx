import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { wordsOf } from "../library";
import { deleteSelected } from "./actions";
import { Section } from "./fields";
import { AreaSwatch, Icon } from "./Icon";
import { findRows, linkRows, outline, placeOf } from "./outline";
import { getState, select, setState, useStore, type Sel, type SelKind } from "./store";
import { reveal } from "./view";

interface Item {
  kind: SelKind;
  id: string;
  name: string;
  sub: string[];
  depth: number;
  icon: ReactNode;
}

const same = (s: Sel, it: Item) => s.kind === it.kind && s.id === it.id;
const isOn = (it: Item) => getState().sel.some(s => same(s, it));

// Enter goes on to the panel on the right, as it does on the map
function toPanel(kind: SelKind) {
  if (kind === "node" || kind === "area") { setState({ focus: "label" }); return; }
  // A link's panel has no Label field, so its first control takes the keyboard
  requestAnimationFrame(() => {
    const p = document.querySelector(".inspector");
    p?.querySelector<HTMLElement>(".sec-body :is(button, input, select, textarea)")?.focus();
  });
}

// The left panel's "On the map" view: every part, area and link, to select from
export function MapList({ q, onAddParts }: { q: string; onAddParts: () => void }) {
  const doc = useStore(s => s.doc);
  const rows = useMemo(() => outline(doc), [doc]);
  const searching = wordsOf(q).length > 0;
  const found = useMemo(() => findRows(rows, q), [rows, q]);
  const links = useMemo(() => linkRows(doc, rows), [doc, rows]);

  if (!rows.length) {
    return (
      <div className="side-body map-list">
        <p className="muted">Nothing on the map yet.</p>
        <div className="row"><button type="button" className="btn small" onClick={onAddParts}>Add parts</button></div>
      </div>
    );
  }

  const nodes = new Map(doc.nodes.map(n => [n.id, n]));
  const areas = new Map(doc.areas.map(a => [a.id, a]));
  const items: Item[] = found.map(r => {
    const a = areas.get(r.id), place = searching ? placeOf(r) : "";
    return {
      kind: r.kind, id: r.id, name: r.name, depth: searching ? 0 : r.depth, sub: place ? [place] : [],
      icon: a ? <AreaSwatch preset={a.preset} area={a} size={22} /> : <Icon k={nodes.get(r.id)!.icon} size={22} />,
    };
  });
  const linkItems: Item[] = links.map(l => ({
    kind: "link", id: l.id, name: l.name, depth: 0, icon: null,
    sub: [l.labels.map(t => `“${t}”`).join(", "), l.hidden ? "Hidden until a step shows it" : ""].filter(Boolean),
  }));

  return (
    <div className="side-body map-list">
      {searching && <h3 className="side-h">{found.length ? `${found.length} ${found.length === 1 ? "match" : "matches"}` : "Nothing matches"}</h3>}
      {items.length > 0 && <Rows items={items} label={searching ? "Matches on the map" : "Parts and areas on the map"} />}
      <Section title="Links" id="map-links" open={false} sum={String(links.length)}>
        {linkItems.length ? <Rows items={linkItems} label="Links" /> : <p className="muted">No links yet.</p>}
      </Section>
    </div>
  );
}

function Rows({ items, label }: { items: Item[]; label: string }) {
  const sel = useStore(s => s.sel);
  const list = useRef<HTMLUListElement>(null);
  const last = useRef<string | null>(null); // the row the keyboard was last on
  const refocus = useRef<number | null>(null); // where the keyboard goes once a delete has gone through
  const tabStop = items.find(it => sel.some(s => same(s, it)))?.id
    ?? (items.some(it => it.id === last.current) ? last.current : items[0]?.id);

  // Selecting on the map scrolls its row into view
  useEffect(() => {
    const el = list.current;
    if (!el || el.contains(document.activeElement)) return;
    el.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  // After Delete the keyboard stays in the list, on the row that took the deleted one's place
  useEffect(() => {
    if (refocus.current === null) return;
    const els = list.current?.querySelectorAll<HTMLElement>("[data-row]");
    if (els?.length) els[Math.min(refocus.current, els.length - 1)].focus();
    refocus.current = null;
  });

  const pick = (it: Item, add: boolean) => {
    last.current = it.id;
    const cur = getState().sel;
    if (!add) select([{ kind: it.kind, id: it.id }]);
    else if (isOn(it)) { select(cur.filter(s => !same(s, it))); return; }
    else select([...cur, { kind: it.kind, id: it.id }]);
    reveal(it.id);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const els = [...(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const go = (j: number) => {
      const k = Math.max(0, Math.min(items.length - 1, j));
      const it = items[k];
      els[k].focus();
      // Shift adds the row to what's selected instead of starting again
      if (e.shiftKey) { if (!isOn(it)) pick(it, true); else last.current = it.id; }
      else pick(it, false);
    };
    switch (e.key) {
      case "ArrowDown": go(i + 1); break;
      case "ArrowUp": go(i - 1); break;
      case "Home": go(0); break;
      case "End": go(items.length - 1); break;
      // Kept here, or they'd nudge what's selected on the map
      case "ArrowLeft": case "ArrowRight": break;
      case "Delete": case "Backspace": refocus.current = i; deleteSelected(); break;
      case "Enter": {
        const it = items[i];
        if (!(getState().sel.length === 1 && isOn(it))) pick(it, false);
        toPanel(it.kind);
        break;
      }
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <ul className="ol-list" role="listbox" aria-label={label} aria-multiselectable="true" ref={list} onKeyDown={onKey}>
      {items.map(it => (
        <li key={it.kind + ":" + it.id} role="none">
          <button type="button" role="option" data-row={it.id} aria-selected={sel.some(s => same(s, it))}
            tabIndex={it.id === tabStop ? 0 : -1}
            className={"ol-row" + (it.kind === "area" ? " area" : it.kind === "link" ? " link" : "")}
            style={it.depth ? { paddingLeft: 6 + it.depth * 16 } : undefined}
            onFocus={() => { last.current = it.id; }}
            onClick={e => pick(it, e.shiftKey)}>
            {it.icon}
            <span className="ol-name">{it.name}{it.sub.map((s, k) => <span key={k} className="pal-sub">{s}</span>)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
