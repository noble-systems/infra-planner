import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPE } from "react";
import type { Area, Doc, MapNode, Pt, Side, Step } from "../model/types";
import { anchorPoint, inside, nearestAnchor, type AreaGeom, type Box, type Geom, type NodeGeom } from "../render/geometry";
import { indexLinks, pathD, simplify, travelPath } from "../render/route";
import { markerDefs, renderMap, usedIcons, type MapState } from "../render/svg";
import { iconUrl, useIcons } from "./assets";
import { toReact } from "./react-svg";
import { useScene } from "./scene";
import { cut, edit, getState, isSelected, openMoveOf, select, setState, useStore, type Sel } from "./store";
import { GRID, addArea, addLink, addNode, bakeLink, contents, snap } from "./ops";
import { addPart, removePart, travelOrder, turned, type Ctx } from "./moves";
import { deleteSelected, duplicateSelected, nudgeSelected, copySelected, pasteClip, selectAll } from "./actions";
import { setRevealer, setViewCentre } from "./view";

type Gesture =
  | { t: "pan"; sx: number; sy: number; vx: number; vy: number }
  | { t: "marquee"; x0: number; y0: number; x1: number; y1: number; add: boolean; base: Sel[] }
  | {
    t: "move"; x0: number; y0: number; key: string; moved: boolean; start: Doc;
    nodes: Map<string, Pt>; areas: Map<string, Pt>; both: Set<string>; touched: Set<string>; primary: string | null;
  }
  | { t: "resize"; id: string; kind: "area" | "box"; dir: string; x0: number; y0: number; orig: Box; key: string }
  | { t: "end"; link: string; which: "from" | "to"; key: string }
  | { t: "seg"; link: string; i: number; x0: number; y0: number; pts: Pt[]; from: number; to: number; horiz: boolean; key: string }
  | { t: "label"; id: string; x0: number; y0: number; dx0: number; dy0: number; key: string }
  | { t: "note"; link: string; id: string; x0: number; y0: number; nx: number; ny: number; key: string }
  | { t: "connect"; from: string; side: Side; x: number; y: number; target: string | null };

interface View { x: number; y: number; z: number }

const DIRS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

let gestureN = 0;

export function Canvas({ mode }: { mode: "map" | "flows" }) {
  const doc = useStore(s => s.doc);
  const sel = useStore(s => s.sel);
  const pick = useStore(s => s.pick);
  const flowId = useStore(s => s.flow);
  const stepId = useStore(s => s.step);
  const openAt = useStore(s => s.open);
  const scene = useScene();
  const icons = useIcons();
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 40, y: 40, z: 0.6 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const gesture = useRef<Gesture | null>(null);
  const [g, setG] = useState<Gesture | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const space = useRef(false);
  const fitted = useRef<string | null>(null);

  const step: Step | null = useMemo(() => {
    if (mode !== "flows") return null;
    const f = doc.flows.find(x => x.id === flowId);
    return f?.steps.find(s => s.id === stepId) || null;
  }, [doc, flowId, stepId, mode]);
  const open = openMoveOf(openAt, step);

  const geomOf = useCallback((id: string) => scene.geoms.get(id), [scene]);
  const ctx = useMemo<Ctx>(() => {
    const nodeIds = new Set(doc.nodes.map(n => n.id));
    return { links: indexLinks(doc.links), geomOf, isNode: id => nodeIds.has(id) };
  }, [doc.nodes, doc.links, geomOf]);

  // Fit the map into the window the first time a document is shown
  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const f = scene.frame;
    const w = el.clientWidth, h = el.clientHeight;
    const z = Math.min(1.25, Math.max(0.1, Math.min(w / (f.x2 - f.x1), h / (f.y2 - f.y1)) * 0.96));
    setView({ z, x: (w - (f.x2 - f.x1) * z) / 2 - f.x1 * z, y: (h - (f.y2 - f.y1) * z) / 2 - f.y1 * z });
  }, [scene]);
  useLayoutEffect(() => {
    if (fitted.current !== doc.id) { fitted.current = doc.id; fit(); }
  }, [doc.id, fit]);
  useEffect(() => {
    const el = box.current;
    if (el) setViewCentre([(el.clientWidth / 2 - view.x) / view.z, (el.clientHeight / 2 - view.y) / view.z]);
  }, [view]);

  // Moves something picked in the list on the left into view
  useEffect(() => {
    if (mode !== "map") return;
    setRevealer(id => {
      const el = box.current;
      const gg = scene.geoms.get(id);
      const pts = scene.links.get(id);
      const b: Box | null = gg ? (gg.kind === "area" ? gg.rect : gg.hit)
        : pts ? { x1: Math.min(...pts.map(p => p[0])), y1: Math.min(...pts.map(p => p[1])), x2: Math.max(...pts.map(p => p[0])), y2: Math.max(...pts.map(p => p[1])) }
          : null;
      if (!el || !b) return;
      const M = 40;
      setView(v => {
        const axis = (lo: number, hi: number, pos: number, room: number) => {
          const a = lo * v.z + pos, c = hi * v.z + pos;
          if (a >= M && c <= room - M) return pos;
          // Centred, or from its top or left edge when it's bigger than the map
          return (c - a) <= room - 2 * M ? (room - (hi - lo) * v.z) / 2 - lo * v.z : M - lo * v.z;
        };
        const x = axis(b.x1, b.x2, v.x, el.clientWidth), y = axis(b.y1, b.y2, v.y, el.clientHeight);
        return x === v.x && y === v.y ? v : { ...v, x, y };
      });
    });
    return () => setRevealer(null);
  }, [mode, scene]);

  const toMap = useCallback((cx: number, cy: number): Pt => {
    const r = box.current!.getBoundingClientRect();
    const v = viewRef.current;
    return [(cx - r.left - v.x) / v.z, (cy - r.top - v.y) / v.z];
  }, []);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = cx ?? r.left + r.width / 2, py = cy ?? r.top + r.height / 2;
    setView(v => {
      const z = Math.min(4, Math.max(0.08, v.z * factor));
      const mx = (px - r.left - v.x) / v.z, my = (py - r.top - v.y) / v.z;
      return { z, x: px - r.left - mx * z, y: py - r.top - my * z };
    });
  }, []);

  // The wheel scrolls the map. With Ctrl, or a pinch, it zooms.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
      else setView(v => ({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // Keyboard, while focus isn't in a field
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest("input, textarea, select, [contenteditable]");
    const down = (e: KeyboardEvent) => {
      // Keys belong to the Walkthroughs dialog while it's open
      if (getState().docsOpen) return;
      if (e.key === " " && !typing(e.target)) space.current = true;
      if (typing(e.target) || getState().mode !== mode) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (getState().pick) setState({ pick: null }); else select([]);
        return;
      }
      if (mode !== "map") return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); deleteSelected(); }
      else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); duplicateSelected(); }
      else if (mod && e.key.toLowerCase() === "c") { copySelected(); }
      else if (mod && e.key.toLowerCase() === "v") { e.preventDefault(); pasteClip(); }
      else if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); selectAll(); }
      else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const s = e.shiftKey ? 20 : GRID;
        const [dx, dy] = e.key === "ArrowLeft" ? [-s, 0] : e.key === "ArrowRight" ? [s, 0] : e.key === "ArrowUp" ? [0, -s] : [0, s];
        nudgeSelected(dx, dy, e.altKey);
      } else if (e.key === "Enter" && getState().sel.length === 1 && !(e.target instanceof HTMLElement && e.target.closest("button, a[href]"))) {
        // On a button, Enter only presses the button
        setState({ focus: "label" });
      }
    };
    const up = (e: KeyboardEvent) => { if (e.key === " ") space.current = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [mode, scene]);

  // What's under the pointer, from the hit shapes drawn over the map
  const hitOf = (t: EventTarget | null): { kind: string; id: string; extra?: string } | null => {
    const el = (t as Element)?.closest?.("[data-hit]");
    if (!el) return null;
    const [kind, id, extra] = el.getAttribute("data-hit")!.split(":");
    return { kind, id, extra };
  };
  const handleOf = (t: EventTarget | null) => (t as Element)?.closest?.("[data-handle]")?.getAttribute("data-handle")?.split(":") || null;

  // The part or area a dragged link end lands on
  const elementAt = (p: Pt, except?: string): Geom | null => {
    for (let i = doc.nodes.length - 1; i >= 0; i--) {
      const n = doc.nodes[i];
      const gg = scene.geoms.get(n.id)!;
      if (n.id !== except && inside(gg.hit, p[0], p[1], 6)) return gg;
    }
    for (let i = doc.areas.length - 1; i >= 0; i--) {
      const a = doc.areas[i];
      const gg = scene.geoms.get(a.id)!;
      if (a.id !== except && inside((gg as AreaGeom).rect, p[0], p[1], 8)) return gg;
    }
    return null;
  };

  const startMove = (x0: number, y0: number, ids: Sel[], primary: string | null, alt: boolean) => {
    const start = getState().doc;
    const nodes = new Map<string, Pt>(), areas = new Map<string, Pt>();
    for (const s of ids) {
      if (s.kind === "node") { const n = start.nodes.find(x => x.id === s.id); if (n) nodes.set(n.id, [n.x, n.y]); }
      if (s.kind === "area") {
        const a = start.areas.find(x => x.id === s.id);
        if (!a) continue;
        areas.set(a.id, [a.x, a.y]);
        // An area takes what's inside it along, unless Alt is held
        if (!alt) {
          const c = contents(start, a);
          for (const id of c.nodes) { const n = start.nodes.find(x => x.id === id)!; nodes.set(id, [n.x, n.y]); }
          for (const id of c.areas) { const b = start.areas.find(x => x.id === id)!; areas.set(id, [b.x, b.y]); }
        }
      }
    }
    const moving = new Set([...nodes.keys(), ...areas.keys()]);
    const both = new Set<string>(), touched = new Set<string>();
    for (const l of start.links) {
      const a = moving.has(l.from.id), b = moving.has(l.to.id);
      if (a && b) both.add(l.id); else if (a || b) touched.add(l.id);
    }
    return { t: "move" as const, x0, y0, key: "move" + ++gestureN, moved: false, start, nodes, areas, both, touched, primary };
  };

  const onDown = (e: RPE<HTMLDivElement>) => {
    if (e.button === 2) return;
    const [mx, my] = toMap(e.clientX, e.clientY);
    const v = viewRef.current;
    box.current!.setPointerCapture(e.pointerId);
    if (e.button === 1 || space.current) {
      gesture.current = { t: "pan", sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y };
      setG(gesture.current);
      return;
    }
    const hit = hitOf(e.target);

    // The flow editor only picks parts and links
    if (mode === "flows") {
      if (pick && hit) pickElement(hit.kind, hit.id);
      else gesture.current = { t: "pan", sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y };
      setG(gesture.current);
      return;
    }

    const h = handleOf(e.target);
    if (h) {
      const [type, id, extra] = h;
      cut();
      if (type === "resize" || type === "boxsize") {
        const el = type === "resize" ? doc.areas.find(a => a.id === id)! : doc.nodes.find(n => n.id === id)!;
        const orig = type === "resize"
          ? { x1: (el as Area).x, y1: (el as Area).y, x2: (el as Area).x + (el as Area).w, y2: (el as Area).y + (el as Area).h }
          : { x1: (el as MapNode).x - (el as MapNode).box!.w / 2, y1: (el as MapNode).y - (el as MapNode).box!.h / 2, x2: (el as MapNode).x + (el as MapNode).box!.w / 2, y2: (el as MapNode).y + (el as MapNode).box!.h / 2 };
        gesture.current = { t: "resize", id, kind: type === "resize" ? "area" : "box", dir: extra, x0: mx, y0: my, orig, key: "resize" + ++gestureN };
      } else if (type === "end") {
        gesture.current = { t: "end", link: id, which: extra as "from" | "to", key: "end" + ++gestureN };
      } else if (type === "seg") {
        const l = doc.links.find(x => x.id === id)!;
        const pts = scene.links.get(id)!;
        const i = +extra;
        gesture.current = { t: "seg", link: id, i, x0: mx, y0: my, pts: pts.map(p => [p[0], p[1]] as Pt), from: l.from.at, to: l.to.at, horiz: pts[i][1] === pts[i + 1][1], key: "seg" + ++gestureN };
      } else if (type === "label") {
        const n = doc.nodes.find(x => x.id === id)!;
        gesture.current = { t: "label", id, x0: mx, y0: my, dx0: n.labelDx || 0, dy0: n.labelDy || 0, key: "label" + ++gestureN };
      } else if (type === "connect") {
        gesture.current = { t: "connect", from: id, side: extra as Side, x: mx, y: my, target: null };
      }
      setG(gesture.current);
      return;
    }

    if (hit) {
      cut();
      if (hit.kind === "note") {
        const l = doc.links.find(x => x.id === hit.id)!;
        const n = l.notes.find(x => x.id === hit.extra)!;
        select([{ kind: "note", id: n.id, link: l.id }]);
        gesture.current = { t: "note", link: l.id, id: n.id, x0: mx, y0: my, nx: n.x, ny: n.y, key: "note" + ++gestureN };
      } else if (hit.kind === "link") {
        select(e.shiftKey ? [...sel, { kind: "link", id: hit.id }] : [{ kind: "link", id: hit.id }]);
        gesture.current = null;
      } else {
        const kind = hit.kind as "node" | "area";
        const already = isSelected(kind, hit.id);
        let next = sel;
        if (e.shiftKey) next = already ? sel.filter(s => !(s.kind === kind && s.id === hit.id)) : [...sel, { kind, id: hit.id }];
        else if (!already) next = [{ kind, id: hit.id }];
        select(next);
        // Shift-selecting a selected part takes it out of the selection, so there's nothing to drag
        const kept = next.some(s => s.kind === kind && s.id === hit.id);
        const movable = next.filter(s => s.kind === "node" || s.kind === "area");
        gesture.current = kept ? startMove(mx, my, movable, kind === "node" ? hit.id : null, e.altKey) : null;
      }
      setG(gesture.current);
      return;
    }
    // Empty map: drag a box to select
    gesture.current = { t: "marquee", x0: mx, y0: my, x1: mx, y1: my, add: e.shiftKey, base: e.shiftKey ? sel : [] };
    if (!e.shiftKey) select([]);
    setG(gesture.current);
  };

  const onMove = (e: RPE<HTMLDivElement>) => {
    const gs = gesture.current;
    const [mx, my] = toMap(e.clientX, e.clientY);
    if (!gs) {
      if (mode === "map") {
        const hit = hitOf(e.target);
        const h = handleOf(e.target);
        const id = hit && (hit.kind === "node" || hit.kind === "area") ? hit.id : h && h[0] === "connect" ? h[1] : null;
        if (id !== hover) setHover(id);
      } else if (pick) {
        const hit = hitOf(e.target);
        const id = hit ? hit.id : null;
        if (id !== hover) setHover(id);
      }
      return;
    }
    switch (gs.t) {
      case "pan":
        setView(v => ({ ...v, x: gs.vx + e.clientX - gs.sx, y: gs.vy + e.clientY - gs.sy }));
        break;
      case "marquee": {
        gs.x1 = mx; gs.y1 = my;
        const b = { x1: Math.min(gs.x0, mx), y1: Math.min(gs.y0, my), x2: Math.max(gs.x0, mx), y2: Math.max(gs.y0, my) };
        const within = (bb: Box) => bb.x1 >= b.x1 && bb.x2 <= b.x2 && bb.y1 >= b.y1 && bb.y2 <= b.y2;
        const picked: Sel[] = [];
        for (const n of doc.nodes) if (within((scene.geoms.get(n.id) as NodeGeom).ring)) picked.push({ kind: "node", id: n.id });
        for (const a of doc.areas) if (within((scene.geoms.get(a.id) as { rect: Box }).rect)) picked.push({ kind: "area", id: a.id });
        for (const l of doc.links) {
          const pts = scene.links.get(l.id);
          if (pts && pts.every(p => p[0] >= b.x1 && p[0] <= b.x2 && p[1] >= b.y1 && p[1] <= b.y2)) picked.push({ kind: "link", id: l.id });
        }
        select([...gs.base, ...picked.filter(p => !gs.base.some(s => s.kind === p.kind && s.id === p.id))]);
        setG({ ...gs });
        break;
      }
      case "move": {
        let dx = snap(mx - gs.x0), dy = snap(my - gs.y0);
        if (!gs.moved && Math.hypot(mx - gs.x0, my - gs.y0) * viewRef.current.z < 4) return;
        gs.moved = true;
        // Line a single dragged part up with the parts around it
        const gd: { x?: number; y?: number } = {};
        if (gs.primary && !e.altKey) {
          const [px, py] = gs.nodes.get(gs.primary)!;
          const tol = 7 / viewRef.current.z;
          let bx = tol, by = tol;
          for (const n of gs.start.nodes) {
            if (gs.nodes.has(n.id)) continue;
            if (Math.abs(n.x - (px + dx)) < bx) { bx = Math.abs(n.x - (px + dx)); gd.x = n.x; }
            if (Math.abs(n.y - (py + dy)) < by) { by = Math.abs(n.y - (py + dy)); gd.y = n.y; }
          }
          if (gd.x !== undefined) dx = gd.x - px;
          if (gd.y !== undefined) dy = gd.y - py;
        }
        setGuides(gd);
        edit(d => {
          for (const n of d.nodes) { const o = gs.nodes.get(n.id); if (o) { n.x = o[0] + dx; n.y = o[1] + dy; } }
          for (const a of d.areas) { const o = gs.areas.get(a.id); if (o) { a.x = o[0] + dx; a.y = o[1] + dy; } }
          for (const l of d.links) {
            if (!gs.both.has(l.id)) continue;
            const o = gs.start.links.find(x => x.id === l.id)!;
            l.points = o.points.map(([x, y]) => [x + dx, y + dy] as Pt);
            l.notes.forEach((n, i) => { n.x = o.notes[i].x + dx; n.y = o.notes[i].y + dy; });
          }
        }, gs.key);
        break;
      }
      case "resize": {
        const dx = snap(mx - gs.x0), dy = snap(my - gs.y0);
        const o = gs.orig;
        let { x1, y1, x2, y2 } = o;
        const min = gs.kind === "box" ? 110 : 40;
        if (gs.dir.includes("w")) x1 = Math.min(o.x1 + dx, o.x2 - min);
        if (gs.dir.includes("e")) x2 = Math.max(o.x2 + dx, o.x1 + min);
        if (gs.dir.includes("n")) y1 = Math.min(o.y1 + dy, o.y2 - (gs.kind === "box" ? 120 : 30));
        if (gs.dir.includes("s")) y2 = Math.max(o.y2 + dy, o.y1 + (gs.kind === "box" ? 120 : 30));
        edit(d => {
          if (gs.kind === "area") {
            const a = d.areas.find(x => x.id === gs.id)!;
            a.x = x1; a.y = y1; a.w = x2 - x1; a.h = y2 - y1;
          } else {
            const n = d.nodes.find(x => x.id === gs.id)!;
            const oldLeft = n.x - n.box!.w / 2;
            n.x = (x1 + x2) / 2; n.y = (y1 + y2) / 2; n.box!.w = x2 - x1; n.box!.h = y2 - y1;
            // Icons keep their place on the map when the left edge moves
            const shift = oldLeft - x1;
            if (shift) n.box!.items.forEach(it => { it.x += shift; });
          }
        }, gs.key);
        break;
      }
      case "end": {
        const l = doc.links.find(x => x.id === gs.link);
        if (!l) break;
        const other = gs.which === "from" ? l.to.id : l.from.id;
        const target = elementAt([mx, my], other) || scene.geoms.get(gs.which === "from" ? l.from.id : l.to.id)!;
        const na = nearestAnchor(target, [mx, my]);
        edit(d => {
          const dl = d.links.find(x => x.id === gs.link)!;
          const end = dl[gs.which];
          const changed = end.id !== target.id || (end.side === "l" || end.side === "r") !== (na.side === "l" || na.side === "r");
          end.id = target.id; end.side = na.side; end.at = snap(na.at);
          if (changed) dl.points = [];
        }, gs.key);
        break;
      }
      case "seg": {
        const delta = snap(gs.horiz ? my - gs.y0 : mx - gs.x0);
        const n = gs.pts.length - 1; // index of the end point
        edit(d => {
          const dl = d.links.find(x => x.id === gs.link)!;
          const bends = gs.pts.slice(1, -1).map(p => [p[0], p[1]] as Pt);
          const shiftPt = (p: Pt) => { if (gs.horiz) p[1] += delta; else p[0] += delta; };
          if (n === 1) {
            dl.from.at = gs.from + delta;
            dl.to.at = gs.to + delta;
          } else {
            if (gs.i === 0) dl.from.at = gs.from + delta; else shiftPt(bends[gs.i - 1]);
            if (gs.i + 1 === n) dl.to.at = gs.to + delta; else shiftPt(bends[gs.i]);
          }
          dl.points = bends;
        }, gs.key);
        break;
      }
      case "label": {
        edit(d => {
          const n = d.nodes.find(x => x.id === gs.id)!;
          n.labelDx = Math.round(gs.dx0 + mx - gs.x0);
          n.labelDy = Math.round(gs.dy0 + my - gs.y0);
        }, gs.key);
        break;
      }
      case "note": {
        edit(d => {
          const n = d.links.find(x => x.id === gs.link)!.notes.find(x => x.id === gs.id)!;
          n.x = Math.round(gs.nx + mx - gs.x0);
          n.y = Math.round(gs.ny + my - gs.y0);
        }, gs.key);
        break;
      }
      case "connect": {
        const t = elementAt([mx, my], gs.from);
        gesture.current = { ...gs, x: mx, y: my, target: t ? t.id : null };
        setG(gesture.current);
        break;
      }
    }
  };

  const onUp = (e: RPE<HTMLDivElement>) => {
    const gs = gesture.current;
    gesture.current = null;
    setG(null);
    setGuides({});
    try { box.current?.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    if (!gs) return;
    const [mx, my] = toMap(e.clientX, e.clientY);
    if (gs.t === "move" && gs.moved) {
      edit(d => { for (const l of d.links) if (gs.touched.has(l.id)) bakeLink(l, id => scene.geoms.get(id)); }, gs.key);
      cut();
    } else if (gs.t === "end" || gs.t === "seg") {
      edit(d => {
        const l = d.links.find(x => x.id === gs.link);
        if (l) bakeLink(l, id => scene.geoms.get(id));
      }, gs.key);
      cut();
    } else if (gs.t === "connect") {
      const t = elementAt([mx, my], gs.from);
      if (t) {
        let id: string | null = null;
        edit(d => { id = addLink(d, scene, gs.from, gs.side, t.id, [mx, my]); });
        if (id) select([{ kind: "link", id }]);
      }
    } else {
      cut();
    }
  };

  const onDouble = (e: React.MouseEvent) => {
    if (mode !== "map") return;
    const hit = hitOf(e.target);
    const h = handleOf(e.target);
    if (h && h[0] === "seg") {
      // A double-click on a straight run adds a step to it that can be dragged out
      const [, id, si] = h;
      const pts = scene.links.get(id)!;
      const i = +si;
      const [a, b] = [pts[i], pts[i + 1]];
      const horiz = a[1] === b[1];
      const t1 = 1 / 3, t2 = 2 / 3;
      const m1: Pt = [snap(a[0] + (b[0] - a[0]) * t1), snap(a[1] + (b[1] - a[1]) * t1)];
      const m2: Pt = [snap(a[0] + (b[0] - a[0]) * t2), snap(a[1] + (b[1] - a[1]) * t2)];
      const off = 20;
      const bump: Pt[] = horiz
        ? [[m1[0], a[1]], [m1[0], a[1] - off], [m2[0], a[1] - off], [m2[0], a[1]]]
        : [[a[0], m1[1]], [a[0] - off, m1[1]], [a[0] - off, m2[1]], [a[0], m2[1]]];
      edit(d => {
        const l = d.links.find(x => x.id === id)!;
        const bends = pts.slice(1, -1).map(p => [p[0], p[1]] as Pt);
        bends.splice(i, 0, ...bump);
        l.points = bends;
      });
      return;
    }
    if (hit && (hit.kind === "node" || hit.kind === "area")) {
      select([{ kind: hit.kind, id: hit.id }]);
      setState({ focus: "label" });
    }
    if (hit && hit.kind === "note") setState({ focus: "note:" + hit.extra });
  };

  // Parts dropped from the palette
  const onDrop = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData("application/x-walkthrough");
    if (!raw) return;
    e.preventDefault();
    const item = JSON.parse(raw) as { type: "node" | "area"; key: string };
    const [mx, my] = toMap(e.clientX, e.clientY);
    let id = "";
    edit(d => { id = item.type === "node" ? addNode(d, item.key, mx, my) : addArea(d, item.key as Area["preset"], mx, my); });
    select([{ kind: item.type, id }]);
  };

  function pickElement(kind: string, id: string) {
    const p = getState().pick;
    if (!p) return;
    edit(d => {
      const s = d.flows.find(f => f.id === p.flow)?.steps.find(x => x.id === p.step);
      if (!s) return;
      if (p.kind === "route") {
        // Lights up what the dot passes too, the way a reader would expect
        if (kind === "node" || kind === "area") addPart(s as Step, p.move, id, ctx);
      } else {
        if (kind === "node") s.on = s.on.includes(id) ? s.on.filter(x => x !== id) : [...s.on, id];
        if (kind === "link") s.links = s.links.includes(id) ? s.links.filter(x => x !== id) : [...s.links, id];
      }
    }, "pick-" + p.step);
  }

  function undoPart() {
    const p = getState().pick;
    if (p?.kind !== "route") return;
    edit(d => {
      const s = d.flows.find(f => f.id === p.flow)?.steps.find(x => x.id === p.step);
      const m = s?.moves[p.move];
      if (s && m?.route.length) removePart(s as Step, p.move, m.route.length - 1, ctx);
    });
  }

  // What a step changes on the map, for the flow editor's preview
  const state: MapState | undefined = useMemo(() => {
    if (!step) return undefined;
    return {
      on: new Set(step.on), links: new Set(step.links), focus: step.on.length > 0 || step.links.length > 0,
      down: new Set(step.down || []), showHidden: !!step.showHidden, relabel: step.relabel,
    };
  }, [step]);

  const map = useMemo(() => renderMap(doc, scene, { state }), [doc, scene, state]);
  const { i48, i32 } = useMemo(() => usedIcons(doc), [doc]);
  const z = view.z;

  // Route previews for the step being edited
  const routes = useMemo(() => {
    if (!step) return [];
    const idx = indexLinks(doc.links);
    return step.moves.map((m, i) => ({ i, m, t: m.route.length > 1 ? travelPath(m.route, idx, geomOf) : null }));
  }, [step, doc.links, geomOf]);

  // The flow editor doesn't show what's selected on the Map tab
  const shown = mode === "map" ? sel : [];
  const selNodes = shown.filter(s => s.kind === "node").map(s => s.id);
  const selAreas = shown.filter(s => s.kind === "area").map(s => s.id);
  const selLinks = shown.filter(s => s.kind === "link").map(s => s.id);
  const selNote = shown.find(s => s.kind === "note");
  const hs = 9 / z; // handle size

  const cursor = g?.t === "pan" ? "grabbing" : space.current ? "grab" : pick ? "crosshair" : undefined;

  return (
    <div
      className={`canvas mode-${mode}${pick ? " picking" : ""}`}
      ref={box}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onDoubleClick={onDouble}
      onDragOver={e => { if (e.dataTransfer.types.includes("application/x-walkthrough")) e.preventDefault(); }}
      onDrop={onDrop}
      onContextMenu={e => e.preventDefault()}
      style={{ cursor }}
      data-testid="canvas"
    >
      <svg className="canvas-svg" aria-label="Map editor">
        <defs>
          {markerDefs().map((m, i) => toReact(m, i))}
          <pattern id="grid" width={20} height={20} patternUnits="userSpaceOnUse">
            <circle cx={0} cy={0} r={1.1} className="grid-dot" />
          </pattern>
          {icons && [...i48].map(k => <image key={"i" + k} id={"i-" + k} width={48} height={48} href={iconUrl(k)} />)}
          {icons && [...i32].map(k => <image key={"j" + k} id={"j-" + k} width={32} height={32} href={iconUrl(k)} />)}
          <marker id="ah-pick" viewBox="0 0 10 10" refX={8} refY={5} markerWidth={5} markerHeight={5} orient="auto">
            <path d="M0 0L10 5L0 10z" className="ah-pick" />
          </marker>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${z})`}>
          <rect x={-20000} y={-20000} width={40000} height={40000} fill="url(#grid)" className="grid" />
          <rect className="frame" x={scene.frame.x1} y={scene.frame.y1} width={scene.frame.x2 - scene.frame.x1} height={scene.frame.y2 - scene.frame.y1} />
          <g className={map.a.class as string}>{map.c.map((c, i) => toReact(c, i))}</g>

          <g className="hits">
            {doc.areas.map(a => {
              const ag = scene.geoms.get(a.id) as { hit: Box } & { rect: Box };
              const b = 10 / z;
              return (
                <g key={a.id} data-hit={"area:" + a.id}>
                  <rect className="hit-area" x={a.x - b / 2} y={a.y - b / 2} width={a.w + b} height={b} />
                  <rect className="hit-area" x={a.x - b / 2} y={a.y + a.h - b / 2} width={a.w + b} height={b} />
                  <rect className="hit-area" x={a.x - b / 2} y={a.y - b / 2} width={b} height={a.h + b} />
                  <rect className="hit-area" x={a.x + a.w - b / 2} y={a.y - b / 2} width={b} height={a.h + b} />
                  <rect className="hit-area" x={ag.hit.x1} y={ag.hit.y1} width={ag.hit.x2 - ag.hit.x1} height={ag.hit.y2 - ag.hit.y1} />
                </g>
              );
            })}
            {doc.links.map(l => {
              const pts = scene.links.get(l.id);
              return pts ? <path key={l.id} data-hit={"link:" + l.id} className="hit-line" d={pathD(pts)} strokeWidth={14 / z} /> : null;
            })}
            {mode === "map" && doc.links.map(l => l.notes.map(n => {
              const w = Math.max(20, n.text.length * 15 * 0.56);
              const x1 = n.anchor === "middle" ? n.x - w / 2 : n.anchor === "start" ? n.x : n.x - w;
              return <rect key={n.id} data-hit={`note:${l.id}:${n.id}`} className="hit-area" x={x1 - 3} y={n.y - 16} width={w + 6} height={21} />;
            }))}
            {doc.nodes.map(n => {
              const ng = scene.geoms.get(n.id)!;
              return <rect key={n.id} data-hit={"node:" + n.id} className="hit-area" x={ng.hit.x1} y={ng.hit.y1} width={ng.hit.x2 - ng.hit.x1} height={ng.hit.y2 - ng.hit.y1} />;
            })}
          </g>

          <g className="overlay">
            {/* Selected areas and boxes, with handles to resize them */}
            {selAreas.map(id => {
              const a = doc.areas.find(x => x.id === id);
              if (!a) return null;
              return <Handles key={id} b={{ x1: a.x, y1: a.y, x2: a.x + a.w, y2: a.y + a.h }} hs={hs} type="resize" id={id} z={z} />;
            })}
            {selNodes.map(id => {
              const n = doc.nodes.find(x => x.id === id);
              const ng = scene.geoms.get(id);
              if (!n || !ng || ng.kind !== "node") return null;
              if (ng.box) return <Handles key={id} b={ng.box} hs={hs} type="boxsize" id={id} z={z} />;
              const lb = ng.lines.length ? ng.lines : null;
              return (
                <g key={id}>
                  <rect className="sel-box" x={ng.hit.x1} y={ng.hit.y1} width={ng.hit.x2 - ng.hit.x1} height={ng.hit.y2 - ng.hit.y1} strokeWidth={2 / z} />
                  {lb && selNodes.length === 1 && (
                    <g data-handle={"label:" + id} className="label-handle">
                      <title>Drag to move the label</title>
                      <rect x={lb[0].x - (lb[0].anchor === "middle" ? 6 : lb[0].anchor === "end" ? 10 : -2) / z - hs / 2} y={lb[0].y - lb[0].size - hs - 2 / z} width={hs * 1.4} height={hs * 1.4} rx={2 / z} strokeWidth={2 / z} />
                    </g>
                  )}
                </g>
              );
            })}
            {selLinks.map(id => {
              const pts = scene.links.get(id);
              if (!pts) return null;
              return (
                <g key={id}>
                  <path className="sel-line" d={pathD(pts)} strokeWidth={4 / z} />
                  {pts.slice(0, -1).map((p, i) => {
                    const q = pts[i + 1];
                    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
                    if (L * z < 18) return null;
                    const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2;
                    const horiz = p[1] === q[1];
                    return (
                      <g key={i} data-handle={`seg:${id}:${i}`} className={"seg-handle " + (horiz ? "h" : "v")}>
                        <title>Drag to move this stretch. Double-click to add a step to it.</title>
                        <rect x={cx - (horiz ? hs : hs / 2)} y={cy - (horiz ? hs / 2 : hs)} width={horiz ? hs * 2 : hs} height={horiz ? hs : hs * 2} rx={2 / z} strokeWidth={2 / z} />
                      </g>
                    );
                  })}
                  {(["from", "to"] as const).map((w, i) => {
                    const p = i === 0 ? pts[0] : pts[pts.length - 1];
                    return (
                      <g key={w} data-handle={`end:${id}:${w}`} className="end-handle">
                        <title>Drag to attach this end somewhere else</title>
                        <circle cx={p[0]} cy={p[1]} r={hs * 0.75} strokeWidth={2 / z} />
                      </g>
                    );
                  })}
                </g>
              );
            })}
            {selNote && (() => {
              const n = doc.links.find(l => l.id === selNote.link)?.notes.find(x => x.id === selNote.id);
              if (!n) return null;
              const w = Math.max(20, n.text.length * 15 * 0.56);
              const x1 = n.anchor === "middle" ? n.x - w / 2 : n.anchor === "start" ? n.x : n.x - w;
              return <rect className="sel-box" x={x1 - 4} y={n.y - 17} width={w + 8} height={23} strokeWidth={2 / z} />;
            })()}

            {/* Dots for drawing a new link out of the part under the pointer */}
            {mode === "map" && !g && hover && (() => {
              const hg = scene.geoms.get(hover);
              if (!hg) return null;
              const pts: [Side, Pt][] = (["t", "r", "b", "l"] as Side[]).map(s => {
                const p = anchorPoint(hg, s, 0);
                const o = 12 / z;
                return [s, s === "t" ? [p[0], p[1] - o] : s === "b" ? [p[0], p[1] + o] : s === "l" ? [p[0] - o, p[1]] : [p[0] + o, p[1]]];
              });
              return (
                <g className="connectors">
                  {pts.map(([s, p]) => (
                    <g key={s} data-handle={`connect:${hover}:${s}`} className="connector">
                      <title>Drag to another part to link them</title>
                      <circle cx={p[0]} cy={p[1]} r={hs * 1.2} className="connector-hit" />
                      <circle cx={p[0]} cy={p[1]} r={hs * 0.6} strokeWidth={2 / z} />
                    </g>
                  ))}
                </g>
              );
            })()}
            {g?.t === "connect" && (() => {
              const sg = scene.geoms.get(g.from)!;
              const p = anchorPoint(sg, g.side, 0);
              const tg = g.target ? scene.geoms.get(g.target) : null;
              return (
                <g>
                  {tg && <rect className="drop-target" x={tg.kind === "area" ? tg.rect.x1 : tg.hit.x1} y={tg.kind === "area" ? tg.rect.y1 : tg.hit.y1} width={(tg.kind === "area" ? tg.rect.x2 - tg.rect.x1 : tg.hit.x2 - tg.hit.x1)} height={(tg.kind === "area" ? tg.rect.y2 - tg.rect.y1 : tg.hit.y2 - tg.hit.y1)} strokeWidth={3 / z} />}
                  <path className="connect-line" d={`M${p[0]} ${p[1]} L${g.x} ${g.y}`} strokeWidth={2 / z} />
                </g>
              );
            })()}
            {g?.t === "marquee" && (
              <rect className="marquee" x={Math.min(g.x0, g.x1)} y={Math.min(g.y0, g.y1)} width={Math.abs(g.x1 - g.x0)} height={Math.abs(g.y1 - g.y0)} strokeWidth={1.5 / z} />
            )}
            {guides.x !== undefined && <line className="guide" x1={guides.x} x2={guides.x} y1={-20000} y2={20000} strokeWidth={1.5 / z} />}
            {guides.y !== undefined && <line className="guide" y1={guides.y} y2={guides.y} x1={-20000} x2={20000} strokeWidth={1.5 / z} />}

            {/* The step's moves, drawn the way the dot goes. The move open in the panel is bolder. */}
            {routes.map(({ i, t, m }) => {
              if (!t || t.points.length < 2) return null;
              const pts = simplify(turned(m) ? [...t.points].reverse() : t.points);
              const on = i === open;
              return (
                <g key={i} className={"route" + (on ? " active" : " faint")}>
                  <path d={pathD(pts)} strokeWidth={(on ? 4.5 : 3) / z} strokeDasharray={`${8 / z} ${6 / z}`} markerEnd="url(#ah-pick)" />
                  <circle cx={pts[0][0]} cy={pts[0][1]} r={11 / z} />
                  <text x={pts[0][0]} y={pts[0][1] + 4.5 / z} fontSize={13 / z} textAnchor="middle">{i + 1}</text>
                  {m.kind === "pulse" && <title>Goes and comes back</title>}
                </g>
              );
            })}
            {step && !step.hideDot && !routes.some(r => r.t && r.t.points.length > 1) && step.at && scene.geoms.get(step.at) && (() => {
              const ag = scene.geoms.get(step.at!)!;
              return <circle className="rest-dot" cx={ag.cx} cy={ag.cy} r={10} />;
            })()}
            {pick && hover && (() => {
              const hg = scene.geoms.get(hover);
              if (!hg) return null;
              const b = hg.kind === "area" ? hg.rect : hg.hit;
              return <rect className="pick-hover" x={b.x1} y={b.y1} width={b.x2 - b.x1} height={b.y2 - b.y1} strokeWidth={3 / z} />;
            })()}
            {pick?.kind === "route" && (() => {
              const m = step?.moves[pick.move];
              if (!m) return null;
              return travelOrder(m).map((id, i) => {
                const hg = scene.geoms.get(id);
                if (!hg) return null;
                const b = hg.kind === "area" ? hg.hit : hg.ring;
                return (
                  <g key={i} className="route-badge">
                    <circle cx={b.x1} cy={b.y1} r={11 / z} />
                    <text x={b.x1} y={b.y1 + 4.5 / z} fontSize={12.5 / z} textAnchor="middle">{i + 1}</text>
                  </g>
                );
              });
            })()}
          </g>
        </g>
      </svg>
      {mode === "flows" && pick && step && (
        <div className="map-bar" role="status" onPointerDown={e => e.stopPropagation()}>
          {pick.kind === "route" ? (
            <>
              <p><strong>Move {pick.move + 1}:</strong> select the parts the dot passes, in order. Areas count too.</p>
              <button type="button" className="btn small" disabled={!step.moves[pick.move]?.route.length} onClick={undoPart}>Undo last part</button>
            </>
          ) : <p>Select parts and links to light them up or turn them off.</p>}
          <button type="button" className="btn small primary" onClick={() => setState({ pick: null })}>Done</button>
        </div>
      )}
      <div className="zoombar" onPointerDown={e => e.stopPropagation()}>
        <button type="button" className="btn small" onClick={() => zoomAt(1 / 1.25)} aria-label="Zoom out">−</button>
        <span className="zoomval">{Math.round(z * 100)}%</span>
        <button type="button" className="btn small" onClick={() => zoomAt(1.25)} aria-label="Zoom in">+</button>
        <button type="button" className="btn small" onClick={fit}>Fit</button>
      </div>
      {mode === "map" && !doc.nodes.length && !doc.areas.length && (
        <div className="empty-hint">
          <p><strong>Start with the parts.</strong> Drag a service or an area from the left onto the map, or select one to drop it in the middle.</p>
          <p>Hover over a part to see four dots around it. Drag a dot onto another part to link them.</p>
        </div>
      )}
    </div>
  );
}

function Handles({ b, hs, type, id, z }: { b: Box; hs: number; type: string; id: string; z: number }) {
  const pos: Record<string, Pt> = {
    nw: [b.x1, b.y1], n: [(b.x1 + b.x2) / 2, b.y1], ne: [b.x2, b.y1], e: [b.x2, (b.y1 + b.y2) / 2],
    se: [b.x2, b.y2], s: [(b.x1 + b.x2) / 2, b.y2], sw: [b.x1, b.y2], w: [b.x1, (b.y1 + b.y2) / 2],
  };
  return (
    <g>
      <rect className="sel-area" x={b.x1} y={b.y1} width={b.x2 - b.x1} height={b.y2 - b.y1} strokeWidth={2.5 / z} />
      {DIRS.map(d => (
        <rect key={d} data-handle={`${type}:${id}:${d}`} className={`resize-handle r-${d}`} x={pos[d][0] - hs / 2} y={pos[d][1] - hs / 2} width={hs} height={hs} strokeWidth={2 / z} />
      ))}
    </g>
  );
}
