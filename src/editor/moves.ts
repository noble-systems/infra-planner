// What the step panel does to a step's moves. Most of these change the step in place, inside edit().
import type { Area, Doc, Move, MoveKind, Step } from "../model/types";
import { travelPath, type GeomOf, type LinkIndex } from "../render/route";
import { elementName } from "../render/resolve";

export const KINDS: MoveKind[] = ["move", "pulse", "burst", "pause"];

export const KIND_NAMES: Record<MoveKind, string> = {
  move: "Travel",
  pulse: "Side trip",
  burst: "Many dots",
  pause: "Pause",
};

export const KIND_HINTS: Record<MoveKind, string> = {
  move: "The dot follows the route and stays at the end.",
  pulse: "A second dot goes to the end and comes back. The dot waits where it is.",
  burst: "A stream of dots follows the route, as when lots of requests arrive.",
  pause: "Nothing moves for a moment, while a part works on something.",
};

export interface Ctx {
  links: LinkIndex;
  geomOf: GeomOf;
  isNode: (id: string) => boolean;
}

export interface Light {
  on: Set<string>;
  links: Set<string>;
}

// The page only plays a Travel move backwards. It ignores the flag on the other kinds.
export const turned = (m: Move) => m.kind === "move" && !!m.reverse;

// The parts in the order the dot passes them
export const travelOrder = (m: Move): string[] => (turned(m) ? [...m.route].reverse() : [...m.route]);

// The parts the moves pass and the links between them
export function movesLight(step: Step, c: Ctx): Light {
  const on = new Set<string>(), links = new Set<string>();
  for (const m of step.moves) {
    if (m.kind === "pause") continue;
    for (const id of m.route) if (c.isNode(id)) on.add(id);
    if (m.route.length > 1) for (const l of travelPath(m.route, c.links, c.geomOf).links) links.add(l);
  }
  return { on, links };
}

// Whether the lit-up parts are the ones the moves pass. Null when no move has a route.
export function matchesMoves(step: Step, light: Light): boolean | null {
  if (!step.moves.some(m => m.kind !== "pause" && m.route.length)) return null;
  const same = (xs: string[], set: Set<string>) => {
    const s = new Set(xs);
    return s.size === set.size && [...s].every(x => set.has(x));
  };
  return same(step.on, light.on) && same(step.links, light.links);
}

export function lightUp(step: Step, light: Light) {
  step.on = [...light.on];
  step.links = [...light.links];
}

// Keeps the lights in step with a change to the routes: what no route passes any more goes
// off, and a link a route now needs, such as one that skips a part taken out, comes on
function syncLights(step: Step, before: Light, after: Light) {
  step.on = step.on.filter(id => !before.on.has(id) || after.on.has(id));
  step.links = step.links.filter(id => !before.links.has(id) || after.links.has(id));
  for (const l of after.links) if (!before.links.has(l) && !step.links.includes(l)) step.links.push(l);
}

// Adds a part where the dot ends up and lights it up, the same as picking it on the map
export function addPart(step: Step, i: number, id: string, c: Ctx): boolean {
  const m = step.moves[i];
  if (!m || m.kind === "pause") return false;
  const order = travelOrder(m);
  if (order[order.length - 1] === id) return false;
  if (turned(m)) m.route.unshift(id);
  else m.route.push(id);
  if (c.isNode(id) && !step.on.includes(id)) step.on.push(id);
  if (m.route.length > 1) {
    for (const l of travelPath(m.route, c.links, c.geomOf).links) if (!step.links.includes(l)) step.links.push(l);
  }
  return true;
}

// Takes out the part at place k, counting the way the dot goes
export function removePart(step: Step, i: number, k: number, c: Ctx) {
  const m = step.moves[i];
  if (!m || k < 0 || k >= m.route.length) return;
  const before = movesLight(step, c);
  m.route.splice(turned(m) ? m.route.length - 1 - k : k, 1);
  syncLights(step, before, movesLight(step, c));
}

export function removeMove(step: Step, i: number, c: Ctx) {
  if (!step.moves[i]) return;
  const before = movesLight(step, c);
  step.moves.splice(i, 1);
  syncLights(step, before, movesLight(step, c));
}

// Puts move i at place j
export function shiftMove(step: Step, i: number, j: number) {
  if (i === j || !step.moves[i] || j < 0 || j >= step.moves.length) return;
  const [m] = step.moves.splice(i, 1);
  step.moves.splice(j, 0, m);
}

export function turnAround(m: Move) {
  if (m.reverse) delete m.reverse;
  else m.reverse = true;
}

// The same route the other way, right after move i
export function addWayBack(step: Step, i: number): number {
  const m = step.moves[i];
  const back: Move = { kind: "move", route: [...m.route] };
  if (!turned(m)) back.reverse = true;
  step.moves.splice(i + 1, 0, back);
  return i + 1;
}

// Changing the kind keeps the route reading the same way, even where the flag stops counting
export function setKind(m: Move, kind: MoveKind) {
  if (m.kind === kind) return;
  const order = travelOrder(m);
  m.kind = kind;
  m.route = order;
  delete m.reverse;
}

// A new move starts where the dot is after the step's other moves
export function newMove(step: Step): Move {
  let at: string | undefined = step.at || undefined;
  for (const m of step.moves) {
    if (m.kind === "pause" || !m.route.length) continue;
    const o = travelOrder(m);
    if (m.kind === "move") at = o[o.length - 1];
    else at ??= o[0];
  }
  return { kind: "move", route: at ? [at] : [] };
}

// For Add a part: parts linked to where the route ends, leaving it first, then everything else
export function partChoices(doc: Doc, last: string | undefined, showHidden: boolean) {
  const out: string[] = [], into: string[] = [];
  if (last) {
    for (const l of doc.links) {
      if (l.hidden && !showHidden) continue;
      if (l.from.id === last && l.to.id !== last) out.push(l.to.id);
      else if (l.to.id === last && l.from.id !== last) into.push(l.from.id);
    }
  }
  const linked = [...new Set([...out, ...into])];
  const byName = (a: string, b: string) => elementName(doc, a).localeCompare(elementName(doc, b));
  const rest = (ids: string[]) => ids.filter(id => id !== last && !linked.includes(id)).sort(byName);
  return { linked, others: [...rest(doc.nodes.map(n => n.id)), ...rest(doc.areas.map(a => a.id))] };
}

// The areas around a part or an area, smallest first
function areasAround(doc: Doc, id: string): string[] {
  const n = doc.nodes.find(x => x.id === id);
  const b = n ? undefined : doc.areas.find(x => x.id === id);
  const holds = (a: Area) => n
    ? n.x >= a.x && n.x <= a.x + a.w && n.y >= a.y && n.y <= a.y + a.h
    : !!b && a.id !== b.id && b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
  return doc.areas.filter(holds).sort((p, q) => p.w * p.h - q.w * q.h).map(a => a.id);
}

// Names for a list, where two parts can share a name, such as an app server in each zone.
// A shared name gets the smallest area around it that the others aren't in.
export function menuNames(doc: Doc): Map<string, string> {
  const ids = [...doc.nodes.map(n => n.id), ...doc.areas.map(a => a.id)];
  const names = new Map(ids.map(id => [id, elementName(doc, id)]));
  const groups = new Map<string, string[]>();
  for (const [id, name] of names) groups.set(name, [...(groups.get(name) || []), id]);
  for (const [name, same] of groups) {
    if (same.length < 2) continue;
    const chains = new Map(same.map(id => [id, areasAround(doc, id).map(a => elementName(doc, a))]));
    for (const id of same) {
      const others = same.filter(x => x !== id).flatMap(x => chains.get(x)!);
      const where = chains.get(id)!.find(a => !others.includes(a));
      if (where) names.set(id, `${name} in ${where}`);
    }
  }
  return names;
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);

// What each section holds, for its header while it's closed
export function stepSums(step: Step) {
  const rows = step.details?.rows.length || 0, code = !!step.details?.code;
  const details = rows || code ? cap(and([rows ? plural(rows, "row") : "", code ? "code" : ""].filter(Boolean))) : "Not used";
  const note = step.callout ? step.callout.label.trim() || "Used" : "Not used";
  const ch: string[] = [];
  if (step.down?.length) ch.push(plural(step.down.length, "part") + " failed");
  const renamed = Object.keys(step.relabel || {}).length;
  if (renamed) ch.push(plural(renamed, "part") + " renamed");
  const swapped = Object.keys(step.swapCard || {}).length;
  if (swapped) ch.push(plural(swapped, "other card"));
  if (step.showHidden) ch.push("hidden links shown");
  const lit = [step.on.length ? plural(step.on.length, "part") : "", step.links.length ? plural(step.links.length, "link") : ""].filter(Boolean);
  return {
    moves: step.moves.length ? plural(step.moves.length, "move") : "Nothing moves",
    lit: lit.length ? and(lit) : "Nothing",
    details,
    note,
    changes: ch.length ? cap(ch.join(", ")) : "Not used",
  };
}

export function litText(doc: Doc, step: Step): string {
  const parts = step.on.map(id => elementName(doc, id));
  const n = step.links.length;
  if (!parts.length && !n) return "Nothing is lit up, so the whole map stays as it is.";
  const ls = n === 1 ? "the link" : `the ${n} links`;
  if (!parts.length) return `${cap(ls)} ${n === 1 ? "lights" : "light"} up. The rest of the map fades.`;
  return `${and(parts)} ${parts.length === 1 ? "lights" : "light"} up${n ? `, with ${ls} between them` : ""}. The rest of the map fades.`;
}
