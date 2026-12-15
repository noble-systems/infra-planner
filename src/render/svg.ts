import type { Doc, Pt } from "../model/types";
import { AREA_PRESETS } from "../model/defaults";
import { darkOf } from "../library";
import {
  NS, QR, areaGeom, areaIcon, nodeGeom, unionBox,
  type AreaGeom, type Box, type Geom, type Measure, type NodeGeom, type TextLine,
} from "./geometry";
import { linkPoints, pathD } from "./route";
import { explainerOf } from "./resolve";

// A tiny element tree. The export turns it into a string, the editor into React elements.
export interface VNode {
  t: string;
  a: Record<string, string | number | undefined>;
  c: (VNode | string)[];
  key?: string;
}

export const h = (t: string, a: VNode["a"] = {}, c: (VNode | string)[] = [], key?: string): VNode => ({ t, a, c, key });

const escText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string) => escText(s).replace(/"/g, "&quot;");

export function toSvgString(n: VNode | string): string {
  if (typeof n === "string") return escText(n);
  let s = `<${n.t}`;
  for (const [k, v] of Object.entries(n.a)) if (v !== undefined && v !== "") s += ` ${k}="${escAttr(String(v))}"`;
  if (!n.c.length) return s + "/>";
  return s + ">" + n.c.map(toSvgString).join("") + `</${n.t}>`;
}

export interface Scene {
  geoms: Map<string, Geom>;
  links: Map<string, Pt[]>;
  frame: Box;
}

const r = (v: number) => Math.round(v * 10) / 10;

export function buildScene(doc: Doc, measure: Measure): Scene {
  const geoms = new Map<string, Geom>();
  for (const a of doc.areas) geoms.set(a.id, areaGeom(a, measure, !!explainerOf(doc, a)));
  for (const n of doc.nodes) geoms.set(n.id, nodeGeom(n, measure, !!explainerOf(doc, n)));
  const links = new Map<string, Pt[]>();
  for (const l of doc.links) {
    const pts = linkPoints(l, id => geoms.get(id));
    if (pts) links.set(l.id, pts);
  }
  const boxes: Box[] = [];
  for (const g of geoms.values()) boxes.push(g.kind === "area" ? g.rect : g.hit);
  for (const pts of links.values()) for (const [x, y] of pts) boxes.push({ x1: x, y1: y, x2: x, y2: y });
  for (const l of doc.links) {
    for (const n of l.notes) {
      const w = measure(n.text, NS);
      const x1 = n.anchor === "middle" ? n.x - w / 2 : n.anchor === "start" ? n.x : n.x - w;
      boxes.push({ x1, y1: n.y - NS, x2: x1 + w, y2: n.y + 4 });
    }
  }
  const u = unionBox(boxes) || { x1: 0, y1: 0, x2: 800, y2: 500 };
  const pad = 24;
  const frame = { x1: Math.floor(u.x1 - pad), y1: Math.floor(u.y1 - pad), x2: Math.ceil(u.x2 + pad), y2: Math.ceil(u.y2 + pad) };
  return { geoms, links, frame };
}

export interface MapState {
  on?: Set<string>;
  links?: Set<string>;
  focus?: boolean;
  down?: Set<string>;
  showHidden?: boolean;
  relabel?: Record<string, string[]>;
}

export interface RenderOptions {
  ariaLabel?: string;
  state?: MapState;
  defs?: VNode | null;
}

function iconUse(key: string, x: number, y: number, size: 48 | 32): VNode[] {
  const p = size === 48 ? "i-" : "j-";
  const dark = darkOf(key);
  if (!dark) return [h("use", { href: `#${p}${key}`, x: r(x), y: r(y) })];
  return [
    h("use", { class: "ico-l", href: `#${p}${key}`, x: r(x), y: r(y) }),
    h("use", { class: "ico-d", href: `#${p}${dark}`, x: r(x), y: r(y) }),
  ];
}

function qMark(x: number, y: number): VNode {
  return h("g", { class: "q", "aria-hidden": "true", transform: `translate(${r(x)} ${r(y)})` }, [
    h("circle", { class: "q-hit", r: 13 }),
    h("circle", { class: "q-c", r: QR }),
    h("text", { class: "q-t", y: 4.4, "text-anchor": "middle", "font-size": 12.5 }, ["?"]),
  ]);
}

function text(l: TextLine, cls: string, id?: string, override?: string): VNode {
  return h("text", { class: cls, id, x: r(l.x), y: r(l.y), "text-anchor": l.anchor === "start" ? undefined : l.anchor, "font-size": l.size }, [override ?? l.text]);
}

// Which icons a document draws, at which size, for the page's defs
export function usedIcons(doc: Doc): { i48: Set<string>; i32: Set<string> } {
  const i48 = new Set<string>(), i32 = new Set<string>();
  const add = (set: Set<string>, k: string) => { set.add(k); const d = darkOf(k); if (d) set.add(d); };
  for (const n of doc.nodes) add(i48, n.icon);
  for (const a of doc.areas) { const k = areaIcon(a); if (k) add(i32, k); }
  return { i48, i32 };
}

export function markerDefs(): VNode[] {
  return [
    h("marker", { id: "ah", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, [
      h("path", { class: "ah", d: "M0 0L10 5L0 10z" }),
    ]),
    h("marker", { id: "ah-on", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, [
      h("path", { class: "ah-on", d: "M0 0L10 5L0 10z" }),
    ]),
  ];
}

function hasContent(doc: Doc, id: string): boolean {
  const c = doc.cards[id];
  return !!c && !!(c.what || c.here || c.note);
}

export function renderMap(doc: Doc, scene: Scene, opts: RenderOptions = {}): VNode {
  const st = opts.state || {};
  const areas: VNode[] = [];
  const edges: VNode[] = [];
  const notes: VNode[] = [];
  const comps: VNode[] = [];

  for (const a of doc.areas) {
    const g = scene.geoms.get(a.id) as AreaGeom;
    const p = AREA_PRESETS[a.preset];
    const color = a.color || p.color;
    const fill = a.fill || p.fill;
    const dashed = a.dashed ?? p.dashed;
    const dash = dashed ? a.dash || p.dash || "5 3" : undefined;
    const cls = `box s-${color}${fill !== "none" ? ` f-${fill}` : ""}${dashed ? " dash" : ""}`;
    areas.push(h("rect", { class: cls, x: a.x, y: a.y, width: a.w, height: a.h, "stroke-dasharray": dash }, [], "r-" + a.id));
    const card = a.card || a.id;
    const live = hasContent(doc, card) || !!g.q;
    const kids: VNode[] = [h("rect", { class: "hit", x: r(g.hit.x1), y: r(g.hit.y1), width: r(g.hit.x2 - g.hit.x1), height: r(g.hit.y2 - g.hit.y1), rx: 6 })];
    const icon = areaIcon(a);
    if (icon && g.icon) kids.push(...iconUse(icon, g.icon.x, g.icon.y, 32));
    // The ? goes straight after the first line, where the page looks for it
    g.lines.forEach((l, i) => {
      kids.push(text(l, "area-t"));
      if (i === 0 && g.q) kids.push(qMark(g.q.x, g.q.y));
    });
    areas.push(h("g", {
      class: "area-label", "data-k": card, "data-a": a.id,
      tabindex: live ? 0 : undefined, role: live ? "button" : undefined,
      "aria-label": live ? a.label.join(" ") || p.name : undefined,
    }, kids, "l-" + a.id));
  }

  const order = [...doc.links].sort((x, y) => Number(!!st.links?.has(x.id)) - Number(!!st.links?.has(y.id)));
  for (const l of order) {
    const pts = scene.links.get(l.id);
    if (!pts) continue;
    const on = st.links?.has(l.id);
    const mk = on ? "url(#ah-on)" : "url(#ah)";
    const cls = "edge" + (l.dashed ? " dash" : "") + (l.hidden ? " extra" : "") + (on ? " on" : "");
    edges.push(h("path", {
      class: cls, id: "e-" + l.id, d: pathD(pts),
      "marker-start": l.arrow === "start" || l.arrow === "both" ? mk : undefined,
      "marker-end": l.arrow === "end" || l.arrow === "both" ? mk : undefined,
    }, [], "e-" + l.id));
    for (const n of l.notes) {
      notes.push(h("text", {
        class: "note" + (on ? " on" : "") + (l.hidden ? " extra" : ""), "data-e": l.id, x: r(n.x), y: r(n.y),
        "text-anchor": n.anchor === "start" ? "start" : n.anchor, "font-size": NS,
      }, [n.text], "n-" + n.id));
    }
  }

  for (const n of doc.nodes) {
    const g = scene.geoms.get(n.id) as NodeGeom;
    const card = n.card || n.id;
    const live = hasContent(doc, card) || !!g.q || !!doc.cards[card];
    const ids = g.lines.map((_, i) => `t-${n.id}-${i}`).join(" ");
    const cls = "comp" + (st.on?.has(n.id) ? " on" : "") + (st.down?.has(n.id) ? " down" : "");
    const relabel = st.relabel?.[n.id];
    const kids: VNode[] = [];
    if (g.box) {
      const color = n.box!.color || "purple";
      kids.push(h("rect", { class: `box s-${color}`, x: r(g.box.x1), y: r(g.box.y1), width: r(g.box.x2 - g.box.x1), height: r(g.box.y2 - g.box.y1), rx: 6, "stroke-dasharray": "5 3" }));
      kids.push(h("rect", { class: "hit lb", x: r(g.box.x1), y: r(g.box.y1), width: r(g.box.x2 - g.box.x1), height: r(g.box.y2 - g.box.y1), rx: 6 }));
      kids.push(h("rect", { class: "ring", x: r(g.ring.x1), y: r(g.ring.y1), width: r(g.ring.x2 - g.ring.x1), height: r(g.ring.y2 - g.ring.y1), rx: 10 }));
      g.icons.forEach(p => kids.push(...iconUse(n.icon, p.x, p.y, 48)));
      g.captions.forEach(c => kids.push(text(c, "lbl sub")));
      g.lines.forEach((l, i) => kids.push(text(l, "lbl strong", `t-${n.id}-${i}`, relabel?.[i])));
    } else {
      kids.push(h("rect", { class: "hit", x: r(g.hit.x1), y: r(g.hit.y1), width: r(g.hit.x2 - g.hit.x1), height: r(g.hit.y2 - g.hit.y1), rx: 8 }));
      kids.push(h("rect", { class: "ring", x: r(g.ring.x1), y: r(g.ring.y1), width: 64, height: 64, rx: 12 }));
      g.icons.forEach(p => kids.push(...iconUse(n.icon, p.x, p.y, 48)));
      g.lines.forEach((l, i) => kids.push(text(l, "lbl", `t-${n.id}-${i}`, relabel?.[i])));
    }
    if (g.q && g.qLine >= 0) {
      // The ? goes right after its line, where the page's script looks for it
      const qv = qMark(g.q.x, g.q.y);
      const at = kids.findIndex(k => k.a.id === `t-${n.id}-${g.qLine}`);
      kids.splice(at + 1, 0, qv);
    }
    if (st.down?.has(n.id) && !g.box) {
      const x = g.cx, y = g.cy;
      kids.push(h("path", { class: "xmark", d: `M${x - 16} ${y - 16} L${x + 16} ${y + 16} M${x + 16} ${y - 16} L${x - 16} ${y + 16}` }));
    }
    comps.push(h("g", {
      class: cls, id: "c-" + n.id, "data-k": card,
      tabindex: live ? 0 : undefined, role: live ? "button" : undefined,
      "aria-labelledby": live && !g.box && ids ? ids : undefined,
      "aria-label": live && (g.box || !ids) ? n.label.join(" ") || "Part" : undefined,
    }, kids, "c-" + n.id));
  }

  const f = scene.frame;
  const svgCls = "wmap" + (st.focus ? " focus" : "") + (st.showHidden ? " show-extra" : "");
  return h("svg", {
    id: "map", class: svgCls, xmlns: "http://www.w3.org/2000/svg",
    viewBox: `${f.x1} ${f.y1} ${f.x2 - f.x1} ${f.y2 - f.y1}`,
    role: "group", "aria-label": opts.ariaLabel,
  }, [
    ...(opts.defs ? [opts.defs] : []),
    h("g", { id: "areas" }, areas),
    h("g", { id: "edges" }, edges),
    h("g", { id: "notes" }, notes),
    h("g", { id: "comps" }, comps),
    h("g", { id: "fx", "aria-hidden": "true" }),
  ]);
}
