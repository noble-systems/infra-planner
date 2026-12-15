import type { Anchor, Link, Pt, Side } from "../model/types";
import { anchorPoint, type Geom } from "./geometry";

const horizontal = (s: Side) => s === "l" || s === "r";
const outward: Record<Side, Pt> = { t: [0, -1], b: [0, 1], l: [-1, 0], r: [1, 0] };
// How far a new link runs straight out of a part before it can turn
const STUB = 24;

const same = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
const r1 = (v: number) => Math.round(v * 10) / 10;

// Drops repeated points and bends that sit on a straight run
export function simplify(pts: Pt[]): Pt[] {
  const p: Pt[] = [];
  for (const q of pts) if (!p.length || !same(p[p.length - 1], q)) p.push([r1(q[0]), r1(q[1])]);
  for (let i = p.length - 2; i >= 1; i--) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const straight = (a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1]);
    // Keep a point where the path turns back on itself
    const onward = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0;
    if (straight && onward) p.splice(i, 1);
  }
  return p;
}

// Bends for a new link, leaving each part straight out of its side
export function autoBends(S: Pt, sideS: Side, T: Pt, sideT: Side): Pt[] {
  const [dsx, dsy] = outward[sideS];
  const [dtx, dty] = outward[sideT];
  const hs = horizontal(sideS), ht = horizontal(sideT);
  if (hs && ht) {
    if (S[1] === T[1] && dsx * (T[0] - S[0]) > 0 && dtx * (S[0] - T[0]) > 0) return [];
    const facing = dsx * (T[0] - S[0]) > 2 * STUB && dtx * (S[0] - T[0]) > 0;
    if (facing) {
      const mx = Math.round((S[0] + T[0]) / 2);
      return [[mx, S[1]], [mx, T[1]]];
    }
    const x1 = dsx > 0 ? Math.max(S[0], T[0]) + STUB : Math.min(S[0], T[0]) - STUB;
    if (dsx === dtx) return [[x1, S[1]], [x1, T[1]]];
    const x2 = T[0] + dtx * STUB, my = Math.round((S[1] + T[1]) / 2);
    return [[S[0] + dsx * STUB, S[1]], [S[0] + dsx * STUB, my], [x2, my], [x2, T[1]]];
  }
  if (!hs && !ht) {
    if (S[0] === T[0] && dsy * (T[1] - S[1]) > 0 && dty * (S[1] - T[1]) > 0) return [];
    const facing = dsy * (T[1] - S[1]) > 2 * STUB && dty * (S[1] - T[1]) > 0;
    if (facing) {
      const my = Math.round((S[1] + T[1]) / 2);
      return [[S[0], my], [T[0], my]];
    }
    const y1 = dsy > 0 ? Math.max(S[1], T[1]) + STUB : Math.min(S[1], T[1]) - STUB;
    if (dsy === dty) return [[S[0], y1], [T[0], y1]];
    const y2 = T[1] + dty * STUB, mx = Math.round((S[0] + T[0]) / 2);
    return [[S[0], S[1] + dsy * STUB], [mx, S[1] + dsy * STUB], [mx, y2], [T[0], y2]];
  }
  // One horizontal end and one vertical: a single bend when each end points at the other
  const corner: Pt = hs ? [T[0], S[1]] : [S[0], T[1]];
  const okS = hs ? dsx * (corner[0] - S[0]) > 0 : dsy * (corner[1] - S[1]) > 0;
  const okT = ht ? dtx * (corner[0] - T[0]) > 0 : dty * (corner[1] - T[1]) > 0;
  if (okS && okT) return [corner];
  if (hs) {
    const x1 = S[0] + dsx * STUB, y2 = T[1] + dty * STUB;
    return [[x1, S[1]], [x1, y2], [T[0], y2]];
  }
  const y1 = S[1] + dsy * STUB, x2 = T[0] + dtx * STUB;
  return [[S[0], y1], [x2, y1], [x2, T[1]]];
}

// Keeps a stored route square to its ends after a part has moved
export function fitBends(S: Pt, sideS: Side, bends: Pt[], T: Pt, sideT: Side): Pt[] {
  const p = bends.map(b => [b[0], b[1]] as Pt);
  if (!p.length) {
    const lined = horizontal(sideS) ? S[1] === T[1] : S[0] === T[0];
    if (lined && horizontal(sideS) === horizontal(sideT)) return [];
    return autoBends(S, sideS, T, sideT);
  }
  if (p.length === 1 && horizontal(sideS) === horizontal(sideT)) {
    // One bend can't turn between two parallel ends, so split it into two
    const b = p[0];
    if (horizontal(sideS)) return S[1] === T[1] ? [] : [[b[0], S[1]], [b[0], T[1]]];
    return S[0] === T[0] ? [] : [[S[0], b[1]], [T[0], b[1]]];
  }
  if (horizontal(sideS)) p[0][1] = S[1]; else p[0][0] = S[0];
  const last = p[p.length - 1];
  if (horizontal(sideT)) last[1] = T[1]; else last[0] = T[0];
  return p;
}

export type GeomOf = (id: string) => Geom | undefined;

function endPoint(a: Anchor, geomOf: GeomOf): Pt | null {
  const g = geomOf(a.id);
  return g ? anchorPoint(g, a.side, a.at) : null;
}

// True when a route leaves its start or reaches its end going the wrong way, as happens
// after a part is dragged past the bends
function turnsBack(pts: Pt[], sideS: Side, sideT: Side): boolean {
  if (pts.length < 2) return false;
  const [a, b] = [pts[0], pts[1]];
  const [y, z] = [pts[pts.length - 2], pts[pts.length - 1]];
  const os = outward[sideS], ot = outward[sideT];
  return (b[0] - a[0]) * os[0] + (b[1] - a[1]) * os[1] < 0 || (z[0] - y[0]) * ot[0] + (z[1] - y[1]) * ot[1] > 0;
}

export function routeBends(S: Pt, sideS: Side, bends: Pt[], T: Pt, sideT: Side): Pt[] {
  const fitted = simplify([S, ...fitBends(S, sideS, bends, T, sideT), T]);
  if (!turnsBack(fitted, sideS, sideT)) return fitted.slice(1, -1);
  return autoBends(S, sideS, T, sideT);
}

// Every point of a link from start to end, or null when one end's part is gone
export function linkPoints(link: Link, geomOf: GeomOf): Pt[] | null {
  const S = endPoint(link.from, geomOf), T = endPoint(link.to, geomOf);
  if (!S || !T) return null;
  return simplify([S, ...routeBends(S, link.from.side, link.points, T, link.to.side), T]);
}

export function pathD(pts: Pt[]): string {
  if (!pts.length) return "";
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i], [px, py] = pts[i - 1];
    if (y === py) d += ` H${r1(x)}`;
    else if (x === px) d += ` V${r1(y)}`;
    else d += ` L${r1(x)} ${r1(y)}`;
  }
  return d;
}

// The middle of a link's longest run, where a new label goes
export function labelSpot(pts: Pt[]): { x: number; y: number; along: "h" | "v" } {
  let best = 0, bi = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (L > best) { best = L; bi = i; }
  }
  if (!bi) return { x: pts[0]?.[0] || 0, y: pts[0]?.[1] || 0, along: "h" };
  const [a, b] = [pts[bi - 1], pts[bi]];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, along: a[1] === b[1] ? "h" : "v" };
}

// Two straight runs from p to q
function elbow(p: Pt, q: Pt, verticalFirst: boolean): Pt[] {
  if (same(p, q)) return [];
  if (p[0] === q[0] || p[1] === q[1]) return [q];
  return verticalFirst ? [[p[0], q[1]], q] : [[q[0], p[1]], q];
}

const isVertical = (a: Pt, b: Pt) => a[0] === b[0] && a[1] !== b[1];

export interface LinkIndex {
  between(a: string, b: string): { link: Link; forward: boolean } | null;
}

export function indexLinks(links: Link[]): LinkIndex {
  const m = new Map<string, Link>();
  for (const l of links) {
    const k = `${l.from.id}>${l.to.id}`;
    const had = m.get(k);
    // When two links join the same parts, the dot follows the one readers can see
    if (!had || (had.hidden && !l.hidden)) m.set(k, l);
  }
  return {
    between(a, b) {
      const f = m.get(`${a}>${b}`), r = m.get(`${b}>${a}`);
      if (f && (!f.hidden || !r || r.hidden)) return { link: f, forward: true };
      return r ? { link: r, forward: false } : null;
    },
  };
}

export interface Travel {
  points: Pt[];
  links: string[];
  gaps: [string, string][]; // neighbours on the route with no link between them
}

// The path the dot takes along a route of parts. It starts and ends on an icon's centre,
// or on the edge of a box or an area, and follows the links between them.
export function travelPath(route: string[], links: LinkIndex, geomOf: GeomOf): Travel {
  const pts: Pt[] = [];
  const used: string[] = [];
  const gaps: [string, string][] = [];
  const centre = (id: string): Pt | null => {
    const g = geomOf(id);
    if (!g || g.kind === "area" || g.box) return null;
    return [g.cx, g.cy];
  };
  const push = (seq: Pt[]) => { for (const q of seq) if (!pts.length || !same(pts[pts.length - 1], q)) pts.push(q); };
  // Leaving an icon the dot goes up or down first, out of the row the icon sits in.
  // Otherwise it carries on the way it was going before it turns.
  let atCentre = false;
  const turnVertical = () => atCentre || (pts.length >= 2 ? isVertical(pts[pts.length - 2], pts[pts.length - 1]) : true);

  const first = route[0] && centre(route[0]);
  if (first) { pts.push(first); atCentre = true; }
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i], b = route[i + 1];
    const hit = links.between(a, b);
    let seg: Pt[] | null = null;
    if (hit) {
      const lp = linkPoints(hit.link, geomOf);
      if (lp) seg = hit.forward ? lp : [...lp].reverse();
    }
    if (seg && seg.length) {
      used.push(hit!.link.id);
      if (!pts.length) pts.push(seg[0]);
      else push(elbow(pts[pts.length - 1], seg[0], turnVertical()));
      push(seg.slice(1));
      atCentre = false;
    } else {
      gaps.push([a, b]);
      const gb = geomOf(b);
      if (!gb) continue;
      // Into the area around a part: head straight for the next link instead of the area's middle
      if (!centre(b) && i + 2 < route.length) continue;
      const target: Pt = centre(b) || [gb.cx, gb.cy];
      if (!pts.length) {
        const ga = geomOf(a);
        if (ga) { pts.push([ga.cx, ga.cy]); atCentre = true; }
      }
      push(elbow(pts[pts.length - 1] || target, target, turnVertical()));
      atCentre = !!centre(b);
    }
  }
  const lastId = route[route.length - 1];
  const end = lastId && route.length > 1 ? centre(lastId) : null;
  if (end && pts.length && !atCentre) push(elbow(pts[pts.length - 1], end, turnVertical()));
  return { points: simplify(pts.length ? pts : first ? [first] : []), links: used, gaps };
}
