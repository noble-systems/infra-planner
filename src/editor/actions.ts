import type { Doc, Pt } from "../model/types";
import { normalizeDoc } from "../model/normalize";
import { uid } from "../model/ids";
import { bakeLink, contents, copySelection, deleteElements, deleteLinks, paste, type Clip } from "./ops";
import { cut, edit, getState, openDoc, select, type Sel } from "./store";
import { sceneOf } from "./scene";

let clip: Clip | null = null;

const ids = (sel: Sel[], ...kinds: Sel["kind"][]) => new Set(sel.filter(s => kinds.includes(s.kind)).map(s => s.id));

export function deleteSelected() {
  const { sel } = getState();
  if (!sel.length) return;
  cut();
  edit(d => {
    for (const s of sel) {
      if (s.kind !== "note") continue;
      const l = d.links.find(x => x.id === s.link);
      if (l) l.notes = l.notes.filter(n => n.id !== s.id);
    }
    deleteLinks(d, ids(sel, "link"));
    deleteElements(d, ids(sel, "node", "area"));
  });
  select([]);
}

export function copySelected() {
  const { doc, sel } = getState();
  clip = copySelection(doc, ids(sel, "node", "area"));
  try { if (clip) localStorage.setItem("wb.clip", JSON.stringify(clip)); } catch { /* storage blocked */ }
}

export function pasteClip() {
  let c = clip;
  if (!c) {
    try { const raw = localStorage.getItem("wb.clip"); c = raw ? JSON.parse(raw) : null; } catch { c = null; }
  }
  if (!c) return;
  let added: string[] = [];
  cut();
  edit(d => { added = paste(d, c!); });
  const doc = getState().doc;
  select(added.map(id => ({ kind: doc.nodes.some(n => n.id === id) ? "node" : "area", id }) as Sel));
}

export function duplicateSelected() {
  copySelected();
  pasteClip();
}

export function selectAll() {
  const { doc } = getState();
  select([...doc.areas.map(a => ({ kind: "area" as const, id: a.id })), ...doc.nodes.map(n => ({ kind: "node" as const, id: n.id }))]);
}

export function nudgeSelected(dx: number, dy: number, alt = false) {
  const { sel, doc: start } = getState();
  const nodes = ids(sel, "node"), areas = ids(sel, "area");
  if (!nodes.size && !areas.size) return;
  // An area takes what's inside it along, the same as when it's dragged, unless Alt is held
  if (!alt) {
    for (const a of start.areas) {
      if (!areas.has(a.id)) continue;
      const c = contents(start, a);
      c.nodes.forEach(id => nodes.add(id));
      c.areas.forEach(id => areas.add(id));
    }
  }
  edit(d => {
    for (const n of d.nodes) if (nodes.has(n.id)) { n.x += dx; n.y += dy; }
    for (const a of d.areas) if (areas.has(a.id)) { a.x += dx; a.y += dy; }
  }, "nudge");
  // Links keep square to the parts once they've moved
  const doc = getState().doc;
  const sc = sceneOf(doc, getState().fontTick);
  edit(d => {
    for (const l of d.links) {
      const a = nodes.has(l.from.id) || areas.has(l.from.id), b = nodes.has(l.to.id) || areas.has(l.to.id);
      if (a && b) { l.points = l.points.map(([x, y]) => [x + dx, y + dy] as Pt); l.notes.forEach(n => { n.x += dx; n.y += dy; }); }
      else if (a || b) bakeLink(l, id => sc.geoms.get(id));
    }
  }, "nudge");
}

// A new walkthrough, empty or copied from another, with its own id
export function makeWalkthrough(base?: Doc): Doc {
  const doc = normalizeDoc(base ? JSON.parse(JSON.stringify(base)) : { format: "infra-planner", version: 1, title: "Untitled walkthrough" });
  doc.id = uid("w");
  doc.created = doc.updated = Date.now();
  return doc;
}

export function newWalkthrough(base?: Doc) {
  openDoc(makeWalkthrough(base));
}
