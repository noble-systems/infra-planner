import type { Area, MapNode, Pt, Side } from "../model/types";
import { AREA_PRESETS } from "../model/defaults";

// Font sizes for part labels, small labels, line notes and area names, then the line height
export const FS = 17;
export const SMALL = 16;
export const NS = 15;
export const GS = 16;
export const LH = 18;
// The ? mark's radius and its gap from the name
export const QR = 8;
export const QGAP = 5;

export type Measure = (text: string, size: number, bold?: boolean) => number;

// Close enough for IBM Plex Sans. The page measures the real font once it loads.
export const estimate: Measure = (t, size, bold) => t.length * size * (bold ? 0.58 : 0.56);

export interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TextLine {
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  size: number;
}

export interface Placed {
  x: number;
  y: number;
}

export interface NodeGeom {
  kind: "node";
  id: string;
  cx: number;
  cy: number;
  icons: Placed[]; // top-left corners of the 48px icons
  lines: TextLine[];
  captions: TextLine[]; // under each icon of a box
  q: Placed | null;
  qLine: number;
  hit: Box;
  ring: Box;
  attach: Box;
  box: Box | null;
}

export interface AreaGeom {
  kind: "area";
  id: string;
  cx: number;
  cy: number;
  rect: Box;
  icon: Placed | null;
  lines: TextLine[];
  q: Placed | null;
  hit: Box;
  attach: Box;
}

export type Geom = NodeGeom | AreaGeom;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function autoQLine(widths: number[], anchor: TextLine["anchor"]): number {
  if (widths.length <= 1 || anchor === "end") return 0;
  // After the last line when it's as wide as the rest, otherwise after the widest
  const last = widths.length - 1;
  const max = Math.max(...widths);
  if (widths[last] >= max - 4) return last;
  return widths.indexOf(max);
}

function qAfter(line: TextLine, width: number): Placed {
  const end = line.anchor === "middle" ? line.x + width / 2 : line.anchor === "start" ? line.x + width : line.x;
  return { x: end + QGAP + QR, y: line.y - line.size * 0.35 };
}

function textBox(lines: TextLine[], widths: number[]): Box | null {
  if (!lines.length) return null;
  let x1 = Infinity, x2 = -Infinity;
  lines.forEach((l, i) => {
    const w = widths[i];
    const a = l.anchor === "middle" ? l.x - w / 2 : l.anchor === "start" ? l.x : l.x - w;
    x1 = Math.min(x1, a);
    x2 = Math.max(x2, a + w);
  });
  return { x1, y1: lines[0].y - lines[0].size, x2, y2: lines[lines.length - 1].y + 5 };
}

export function nodeGeom(n: MapNode, measure: Measure, showQ: boolean): NodeGeom {
  if (n.box) return boxGeom(n, measure, showQ);
  const size = n.small ? SMALL : FS;
  const at = n.labelAt || "below";
  const count = n.label.length;
  let anchor: TextLine["anchor"] = "middle";
  let x0 = n.x;
  let y0 = n.y + 46;
  if (at === "above") y0 = n.y - 34 - LH * (count - 1);
  if (at === "left" || at === "right") {
    anchor = at === "left" ? "end" : "start";
    x0 = at === "left" ? n.x - 32 : n.x + 32;
    y0 = n.y - (LH * (count - 1)) / 2 + size * 0.35;
  }
  x0 += n.labelDx || 0;
  y0 += n.labelDy || 0;

  const widths = n.label.map(t => measure(t, size));
  let qLine = -1;
  if (showQ && count && n.q !== "none") {
    qLine = typeof n.q === "number" ? clamp(Math.round(n.q), 0, count - 1) : autoQLine(widths, anchor);
  }
  // A right-aligned label moves left to make room for its ?
  const shift = qLine >= 0 && anchor === "end" ? QGAP + 2 * QR : 0;
  const lines: TextLine[] = n.label.map((text, i) => ({ text, x: x0 - shift, y: y0 + LH * i, anchor, size }));
  const q = qLine >= 0 ? qAfter(lines[qLine], widths[qLine]) : null;

  const lb = textBox(lines, widths);
  let x1 = n.x - 30, y1 = n.y - 30, x2 = n.x + 30, y2 = n.y + 30;
  if (lb) {
    x1 = Math.min(x1, lb.x1);
    y1 = Math.min(y1, lb.y1);
    x2 = Math.max(x2, lb.x2);
    y2 = Math.max(y2, lb.y2);
  }
  if (q) x2 = Math.max(x2, q.x + 13 - 6);
  const hit = { x1: x1 - 6, y1: y1 - 4, x2: x2 + 6, y2: y2 + 4 };

  // Lines attach to the icon, except on the side the label sits against, where they start past it
  const attach = { x1: n.x - 24, y1: n.y - 24, x2: n.x + 24, y2: n.y + 24 };
  if (lb) {
    const besideX = lb.x1 < n.x + 24 && lb.x2 > n.x - 24;
    const besideY = lb.y1 < n.y + 24 && lb.y2 > n.y - 24;
    if (at === "below" && besideX) attach.y2 = Math.max(attach.y2, lb.y2 + 4);
    if (at === "above" && besideX) attach.y1 = Math.min(attach.y1, lb.y1 - 4);
    if (at === "left" && besideY) attach.x1 = Math.min(attach.x1, lb.x1 - 4);
    if (at === "right" && besideY) attach.x2 = Math.max(attach.x2, (q ? q.x + QR : lb.x2) + 4);
  }

  return {
    kind: "node",
    id: n.id,
    cx: n.x,
    cy: n.y,
    icons: [{ x: n.x - 24, y: n.y - 24 }],
    lines,
    captions: [],
    q,
    qLine,
    hit,
    ring: { x1: n.x - 32, y1: n.y - 32, x2: n.x + 32, y2: n.y + 32 },
    attach,
    box: null,
  };
}

function boxGeom(n: MapNode, measure: Measure, showQ: boolean): NodeGeom {
  const b = n.box!;
  const x = n.x - b.w / 2, y = n.y - b.h / 2;
  const rect = { x1: x, y1: y, x2: x + b.w, y2: y + b.h };
  const count = n.label.length;
  const y0 = y + b.h - 13 - LH * (count - 1) + (n.labelDy || 0);
  const x0 = n.x + (n.labelDx || 0);
  const lines: TextLine[] = n.label.map((text, i) => ({ text, x: x0, y: y0 + LH * i, anchor: "middle", size: GS }));
  const widths = n.label.map(t => measure(t, GS, true));
  let qLine = -1;
  if (showQ && count && n.q !== "none") qLine = typeof n.q === "number" ? clamp(Math.round(n.q), 0, count - 1) : autoQLine(widths, "middle");
  return {
    kind: "node",
    id: n.id,
    cx: n.x,
    cy: n.y,
    icons: b.items.map(it => ({ x: x + it.x - 24, y: y + 26 })),
    lines,
    captions: b.items.map(it => ({ text: it.caption, x: x + it.x, y: y + 94, anchor: "middle" as const, size: NS })),
    q: qLine >= 0 ? qAfter(lines[qLine], widths[qLine]) : null,
    qLine,
    hit: rect,
    ring: { x1: x - 4, y1: y - 4, x2: x + b.w + 4, y2: y + b.h + 4 },
    attach: rect,
    box: rect,
  };
}

export function areaIcon(a: Area): string | null {
  return a.icon === undefined ? AREA_PRESETS[a.preset].icon : a.icon;
}

export function areaGeom(a: Area, measure: Measure, showQ: boolean): AreaGeom {
  const icon = areaIcon(a);
  const tx = a.x + (icon ? 40 : 10), ty = a.y + 22;
  const lines: TextLine[] = a.label.map((text, i) => ({ text, x: tx, y: ty + LH * i, anchor: "start", size: GS }));
  const widths = a.label.map(t => measure(t, GS, true));
  const q = showQ && lines.length && a.q !== false ? qAfter(lines[0], widths[0]) : null;
  const lb = textBox(lines, widths);
  const right = Math.max(lb ? lb.x2 : tx, q ? q.x + 13 - 6 : 0);
  const bottom = lb ? lb.y2 : ty;
  const rect = { x1: a.x, y1: a.y, x2: a.x + a.w, y2: a.y + a.h };
  return {
    kind: "area",
    id: a.id,
    cx: a.x + a.w / 2,
    cy: a.y + a.h / 2,
    rect,
    icon: icon ? { x: a.x, y: a.y } : null,
    lines,
    q,
    hit: { x1: a.x + 2, y1: a.y + 2, x2: right + 6, y2: Math.max(a.y + 34, bottom + 2) },
    attach: rect,
  };
}

export function anchorPoint(g: Geom, side: Side, at: number): Pt {
  const b = g.attach;
  switch (side) {
    case "t": return [clamp(g.cx + at, b.x1, b.x2), b.y1];
    case "b": return [clamp(g.cx + at, b.x1, b.x2), b.y2];
    case "l": return [b.x1, clamp(g.cy + at, b.y1, b.y2)];
    default: return [b.x2, clamp(g.cy + at, b.y1, b.y2)];
  }
}

// The side and offset of the attach point nearest to a spot on the map
export function nearestAnchor(g: Geom, p: Pt): { side: Side; at: number } {
  const b = g.attach;
  const [x, y] = p;
  const cands: { side: Side; d: number; at: number }[] = [
    { side: "t", d: Math.abs(y - b.y1) + Math.max(0, b.x1 - x, x - b.x2), at: clamp(x, b.x1, b.x2) - g.cx },
    { side: "b", d: Math.abs(y - b.y2) + Math.max(0, b.x1 - x, x - b.x2), at: clamp(x, b.x1, b.x2) - g.cx },
    { side: "l", d: Math.abs(x - b.x1) + Math.max(0, b.y1 - y, y - b.y2), at: clamp(y, b.y1, b.y2) - g.cy },
    { side: "r", d: Math.abs(x - b.x2) + Math.max(0, b.y1 - y, y - b.y2), at: clamp(y, b.y1, b.y2) - g.cy },
  ];
  cands.sort((a, c) => a.d - c.d);
  return { side: cands[0].side, at: Math.round(cands[0].at) };
}

export function inside(b: Box, x: number, y: number, pad = 0): boolean {
  return x >= b.x1 - pad && x <= b.x2 + pad && y >= b.y1 - pad && y <= b.y2 + pad;
}

// Whether one of the two is an area the other sits in. A route can cross between those
// without a link, such as from a task into the cluster it runs in.
export function nested(a: Geom, b: Geom): boolean {
  const holds = (outer: Geom, inner: Geom) => outer.kind === "area" && (inner.kind === "area"
    ? inner.rect.x1 >= outer.rect.x1 && inner.rect.y1 >= outer.rect.y1 && inner.rect.x2 <= outer.rect.x2 && inner.rect.y2 <= outer.rect.y2
    : inside(outer.rect, inner.cx, inner.cy));
  return holds(a, b) || holds(b, a);
}

export function unionBox(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  return boxes.reduce((u, b) => ({
    x1: Math.min(u.x1, b.x1),
    y1: Math.min(u.y1, b.y1),
    x2: Math.max(u.x2, b.x2),
    y2: Math.max(u.y2, b.y2),
  }));
}
