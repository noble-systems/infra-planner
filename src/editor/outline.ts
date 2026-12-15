import type { Area, Doc } from "../model/types";
import { startsWords, wordsOf } from "../library";
import { elementName } from "../render/resolve";
import { holds, holdsArea } from "./ops";

export interface Row {
  kind: "node" | "area";
  id: string;
  name: string;
  depth: number;
  parent: Row | null;
}

export interface LinkRow {
  id: string;
  name: string;
  labels: string[];
  hidden: boolean;
}

// Things within this many map units of each other, top to bottom, count as one row
const ROW = 40;

// Reading order: rows top to bottom, then left to right
function reading<T>(list: T[], top: (t: T) => number, left: (t: T) => number): T[] {
  const rows: T[][] = [];
  for (const t of [...list].sort((a, b) => top(a) - top(b))) {
    const row = rows.find(r => Math.abs(top(r[0]) - top(t)) < ROW);
    if (row) row.push(t); else rows.push([t]);
  }
  return rows.flatMap(r => r.sort((a, b) => left(a) - left(b)));
}

// Everything on the map, nested the way it's drawn. Under each area come the parts in it,
// then the areas in it, so the list reads from the outside in.
export function outline(doc: Doc): Row[] {
  const size = (a: Area) => a.w * a.h;
  const order = new Map(doc.areas.map((a, i) => [a.id, i]));
  // Of two areas the same size and place, the one drawn later counts as inside the other
  const within = (a: Area, b: Area) => holdsArea(b, a) && (size(a) < size(b) || (size(a) === size(b) && order.get(a.id)! > order.get(b.id)!));
  const innermost = (list: Area[]) => list.sort((a, b) => size(a) - size(b) || order.get(b.id)! - order.get(a.id)!)[0] || null;

  const parent = new Map<string, Area | null>();
  for (const n of doc.nodes) parent.set(n.id, innermost(doc.areas.filter(a => holds(a, n.x, n.y))));
  for (const a of doc.areas) parent.set(a.id, innermost(doc.areas.filter(b => within(a, b))));

  const rows: Row[] = [];
  const walk = (area: Area | null, up: Row | null, depth: number) => {
    const nodes = doc.nodes.filter(n => parent.get(n.id) === area);
    const areas = doc.areas.filter(a => parent.get(a.id) === area);
    for (const n of reading(nodes, n => n.y, n => n.x)) rows.push({ kind: "node", id: n.id, name: elementName(doc, n.id), depth, parent: up });
    for (const a of reading(areas, a => a.y, a => a.x)) {
      const row: Row = { kind: "area", id: a.id, name: elementName(doc, a.id), depth, parent: up };
      rows.push(row);
      walk(a, row, depth + 1);
    }
  };
  walk(null, null, 0);
  return rows;
}

// The two areas nearest a row, to say where a search result sits
export function placeOf(row: Row): string {
  const names: string[] = [];
  for (let p = row.parent; p && names.length < 2; p = p.parent) names.push(p.name);
  return names.join(", ");
}

// Names that tell two parts with the same name apart, such as "App server in Availability Zone A"
export function namer(rows: Row[]): (id: string) => string | undefined {
  const byId = new Map(rows.map(r => [r.id, r]));
  const chain = (r: Row) => { const c: string[] = []; for (let p = r.parent; p; p = p.parent) c.push(p.name); return c; };
  return id => {
    const r = byId.get(id);
    if (!r) return undefined;
    const twins = rows.filter(t => t !== r && t.name === r.name).map(chain);
    if (!twins.length) return r.name;
    const mine = chain(r);
    for (let k = 0; k < mine.length; k++) if (twins.every(c => c[k] !== mine[k])) return `${r.name} in ${mine[k]}`;
    return r.name;
  };
}

export function linkRows(doc: Doc, rows: Row[]): LinkRow[] {
  const name = namer(rows);
  const end = (id: string) => name(id) ?? elementName(doc, id);
  return doc.links.map(l => ({
    id: l.id,
    name: `${end(l.from.id)} to ${end(l.to.id)}`,
    labels: l.notes.map(n => n.text.trim()).filter(Boolean),
    hidden: !!l.hidden,
  }));
}

// Each word typed has to start a word of the name, as in the parts search. Whole words come
// first, so "app" puts App server before Application Load Balancer.
export function findRows(rows: Row[], query: string): Row[] {
  const words = wordsOf(query);
  if (!words.length) return rows;
  const whole = (r: Row) => { const w = wordsOf(r.name); return words.every(q => w.includes(q)) ? 0 : 1; };
  return rows.filter(r => startsWords(r.name, words)).sort((a, b) => whole(a) - whole(b));
}
