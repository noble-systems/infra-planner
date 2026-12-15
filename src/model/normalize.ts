import type { Anchor, Area, AreaPreset, Card, Doc, Flow, Link, MapNode, Move, Note, Pt, Side, Step } from "./types";
import { AREA_COLORS, AREA_PRESETS, DEFAULT_PAGE } from "./defaults";

// Checks a walkthrough read from a file or from storage, and fills in anything missing

const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const num = (v: unknown, d = 0): number => (typeof v === "number" && isFinite(v) ? v : d);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter(x => typeof x === "string") : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const SIDES: Side[] = ["t", "r", "b", "l"];
const safeId = (v: unknown) => str(v).replace(/[^a-z0-9_-]/gi, "").slice(0, 40);

export class DocError extends Error {}

function anchor(v: unknown): Anchor | null {
  const a = obj(v);
  const id = safeId(a.id);
  const side = SIDES.includes(a.side as Side) ? (a.side as Side) : null;
  return id && side ? { id, side, at: num(a.at) } : null;
}

function pt(v: unknown): Pt | null {
  return Array.isArray(v) && v.length === 2 && v.every(n => typeof n === "number" && isFinite(n)) ? [v[0], v[1]] : null;
}

export function normalizeDoc(raw: unknown): Doc {
  const d = obj(raw);
  if (d.format !== "infra-planner") throw new DocError("This file isn't a Infra Planner document.");
  if (num(d.version, 1) > 1) throw new DocError("This file was saved by a newer version of Infra Planner.");

  // Ids only have to be unique within their own kind: a link can share a part's id
  const spaces: Record<string, Set<string>> = {};
  const freshIn = (space: string) => (id: string) => {
    const seen = (spaces[space] ||= new Set());
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  };
  const fresh = freshIn("element");

  const areas: Area[] = [];
  for (const v of Array.isArray(d.areas) ? d.areas : []) {
    const a = obj(v);
    const id = safeId(a.id);
    if (!fresh(id)) continue;
    const preset = (Object.keys(AREA_PRESETS).includes(a.preset as string) ? a.preset : "generic") as AreaPreset;
    const area: Area = { id, preset, x: num(a.x), y: num(a.y), w: Math.max(40, num(a.w, 300)), h: Math.max(30, num(a.h, 200)), label: strs(a.label) };
    // These end up in class names, an SVG attribute and the page's selectors, so only known values
    if (AREA_COLORS.some(c => c.key === a.color)) area.color = a.color as Area["color"];
    if (a.fill === "none" || a.fill === "green" || a.fill === "teal") area.fill = a.fill;
    if (typeof a.dash === "string" && /^[\d.\s,]*$/.test(a.dash)) area.dash = a.dash;
    if (typeof a.card === "string" && safeId(a.card)) area.card = safeId(a.card);
    if (typeof a.dashed === "boolean") area.dashed = a.dashed;
    if (typeof a.q === "boolean") area.q = a.q;
    if (a.icon === null || typeof a.icon === "string") area.icon = a.icon as string | null;
    areas.push(area);
  }

  const nodes: MapNode[] = [];
  for (const v of Array.isArray(d.nodes) ? d.nodes : []) {
    const n = obj(v);
    const id = safeId(n.id);
    if (!fresh(id)) continue;
    const node: MapNode = { id, icon: str(n.icon, "gen-generic-application"), x: num(n.x), y: num(n.y), label: strs(n.label) };
    if (["below", "above", "left", "right"].includes(n.labelAt as string)) node.labelAt = n.labelAt as MapNode["labelAt"];
    if (typeof n.labelDx === "number") node.labelDx = n.labelDx;
    if (typeof n.labelDy === "number") node.labelDy = n.labelDy;
    if (n.small === true) node.small = true;
    // A line number has to be a whole number, or the label code reads past the lines
    if (typeof n.q === "number" && Number.isFinite(n.q)) node.q = Math.max(0, Math.round(n.q));
    else if (n.q === "auto" || n.q === "none") node.q = n.q;
    if (typeof n.card === "string" && safeId(n.card)) node.card = safeId(n.card);
    const b = obj(n.box);
    if (n.box) {
      node.box = {
        w: Math.max(80, num(b.w, 300)), h: Math.max(110, num(b.h, 150)),
        items: (Array.isArray(b.items) ? b.items : []).map(it => ({ x: num(obj(it).x), caption: str(obj(it).caption) })),
      };
      if (typeof b.color === "string") node.box.color = b.color as NonNullable<MapNode["box"]>["color"];
    }
    nodes.push(node);
  }

  const elements = new Set([...areas.map(a => a.id), ...nodes.map(n => n.id)]);
  const links: Link[] = [];
  for (const v of Array.isArray(d.links) ? d.links : []) {
    const l = obj(v);
    const id = safeId(l.id);
    const from = anchor(l.from), to = anchor(l.to);
    if (!from || !to || !elements.has(from.id) || !elements.has(to.id) || !freshIn("link")(id)) continue;
    const notes: Note[] = [];
    for (const nv of Array.isArray(l.notes) ? l.notes : []) {
      const n = obj(nv);
      const nid = safeId(n.id);
      if (!freshIn("note")(nid)) continue;
      notes.push({ id: nid, text: str(n.text), x: num(n.x), y: num(n.y), anchor: (["start", "middle", "end"].includes(n.anchor as string) ? n.anchor : "middle") as Note["anchor"] });
    }
    const link: Link = {
      id, from, to,
      points: (Array.isArray(l.points) ? l.points : []).map(pt).filter((p): p is Pt => !!p),
      arrow: (["end", "start", "both", "none"].includes(l.arrow as string) ? l.arrow : "end") as Link["arrow"],
      notes,
    };
    if (l.dashed === true) link.dashed = true;
    if (l.hidden === true) link.hidden = true;
    links.push(link);
  }

  const cards: Record<string, Card> = {};
  for (const [k, v] of Object.entries(obj(d.cards))) {
    const c = obj(v);
    const id = safeId(k);
    if (!id) continue;
    const card: Card = { name: str(c.name), kind: str(c.kind), what: str(c.what) };
    if (typeof c.here === "string" && c.here) card.here = c.here;
    if (typeof c.note === "string" && c.note) card.note = c.note;
    if (c.basic === null || typeof c.basic === "string") card.basic = c.basic as string | null;
    cards[id] = card;
  }

  const basics: Doc["basics"] = {};
  for (const [k, v] of Object.entries(obj(d.basics))) {
    const b = obj(v);
    if (typeof b.q !== "string" || typeof b.a !== "string") continue;
    basics[k] = { q: b.q, a: b.a, ...(typeof b.more === "string" ? { more: b.more } : {}), ...(typeof b.src === "string" ? { src: b.src } : {}) };
  }

  const linkIds = new Set(links.map(l => l.id));
  const nodeIds = new Set(nodes.map(n => n.id));
  const flows: Flow[] = [];
  for (const v of Array.isArray(d.flows) ? d.flows : []) {
    const f = obj(v);
    const id = str(f.id).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!freshIn("flow")(id)) continue;
    const steps: Step[] = [];
    for (const sv of Array.isArray(f.steps) ? f.steps : []) {
      const s = obj(sv);
      const sid = safeId(s.id) || "s" + Math.random().toString(36).slice(2, 7);
      if (!freshIn("step")(sid)) continue;
      const moves: Move[] = (Array.isArray(s.moves) ? s.moves : []).map(mv => {
        const m = obj(mv);
        const kind = (["move", "pulse", "burst", "pause"].includes(m.kind as string) ? m.kind : "move") as Move["kind"];
        const move: Move = { kind, route: strs(m.route).filter(x => elements.has(x)) };
        if (m.reverse === true) move.reverse = true;
        if (m.red === true) move.red = true;
        if (m.back === true) move.back = true;
        if (typeof m.count === "number") move.count = Math.max(1, Math.min(20, Math.round(m.count)));
        if (typeof m.ms === "number") move.ms = Math.max(0, Math.min(10000, m.ms));
        return move;
      });
      const step: Step = {
        id: sid, title: str(s.title), text: str(s.text),
        on: strs(s.on).filter(x => nodeIds.has(x)),
        links: strs(s.links).filter(x => linkIds.has(x)),
        moves,
      };
      if (typeof s.at === "string" && elements.has(s.at)) step.at = s.at;
      if (s.hideDot === true) step.hideDot = true;
      const det = obj(s.details);
      if (s.details) {
        step.details = {
          rows: (Array.isArray(det.rows) ? det.rows : []).filter(r => Array.isArray(r) && r.length === 2).map(r => [str(r[0]), str(r[1])] as [string, string]),
          ...(typeof det.code === "string" && det.code ? { code: det.code } : {}),
        };
      }
      const co = obj(s.callout);
      if (s.callout) step.callout = { label: str(co.label), text: str(co.text) };
      const down = strs(s.down).filter(x => nodeIds.has(x));
      if (down.length) step.down = down;
      const rel = obj(s.relabel);
      if (Object.keys(rel).length) {
        step.relabel = {};
        for (const [k, lines] of Object.entries(rel)) if (nodeIds.has(k)) step.relabel[k] = strs(lines);
      }
      const sw = obj(s.swapCard);
      if (Object.keys(sw).length) {
        step.swapCard = {};
        for (const [k, c] of Object.entries(sw)) if (nodeIds.has(k) && typeof c === "string") step.swapCard[k] = c;
      }
      if (s.showHidden === true) step.showHidden = true;
      steps.push(step);
    }
    flows.push({
      id, name: str(f.name, "Untitled flow"), summary: str(f.summary), steps,
      ...(typeof f.verb === "string" && f.verb ? { verb: f.verb } : {}),
      ...(typeof f.again === "string" && f.again ? { again: f.again } : {}),
    });
  }

  const groups: Doc["groups"] = [];
  for (const v of Array.isArray(d.groups) ? d.groups : []) {
    const g = obj(v);
    const id = safeId(g.id);
    if (!freshIn("group")(id)) continue;
    groups.push({ id, name: str(g.name, "Parts"), cards: strs(g.cards) });
  }

  const page = { ...DEFAULT_PAGE };
  for (const [k, v] of Object.entries(obj(d.page))) if (k in page && typeof v === "string") (page as Record<string, string>)[k] = v;

  return {
    format: "infra-planner",
    version: 1,
    id: safeId(d.id) || "doc" + Date.now().toString(36),
    title: str(d.title, "Untitled walkthrough"),
    created: num(d.created, Date.now()),
    updated: num(d.updated, Date.now()),
    page, areas, nodes, links, cards, groups, basics, flows,
  };
}
