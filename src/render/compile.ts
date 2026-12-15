import type { Doc, Move, Pt } from "../model/types";
import { inline, toHtml, webUrl } from "../model/richtext";
import { entry } from "../library";
import { nested } from "./geometry";
import { indexLinks, pathD, travelPath } from "./route";
import { basicFor, basicKeyOfCard, cardIdOf, cardOf, defaultCard, isArea, type Element } from "./resolve";
import type { Scene } from "./svg";

export interface ViewerPart {
  name: string;
  kind: string;
  what: string;
  here?: string;
  note?: string;
  basic?: string;
}

export interface ViewerMotion {
  type: Move["kind"];
  path?: string;
  reverse?: boolean;
  bad?: boolean;
  count?: number;
  back?: string;
  ms?: number;
}

export interface ViewerStep {
  title: string;
  text: string;
  on: string[];
  edges: string[];
  at?: Pt;
  motion: ViewerMotion[];
  ref?: [string, string];
  details?: { rows: [string, string][]; msg?: string };
  state?: { labels?: Record<string, string>; down?: string[]; cards?: Record<string, string>; extra?: boolean };
  hidePacket?: boolean;
  bad?: boolean;
}

export interface ViewerScenario {
  id: string;
  name: string;
  summary: string;
  verb?: string;
  again?: string;
  steps: ViewerStep[];
}

export interface ViewerData {
  page: { backLabel: string; docsLabel: string; sendLabel: string; againLabel: string };
  paths: Record<string, string>;
  parts: Record<string, ViewerPart>;
  basics: Record<string, { q: string; a: string; more?: string; src?: string }>;
  groups: { name: string; keys: string[] }[];
  xmarks: Record<string, Pt>;
  scenarios: ViewerScenario[];
}

export interface CompileProblem {
  flow: string;
  step: number;
  message: string;
}

export function compileViewer(doc: Doc, scene: Scene): { data: ViewerData; problems: CompileProblem[] } {
  const problems: CompileProblem[] = [];
  const geomOf = (id: string) => scene.geoms.get(id);
  const links = indexLinks(doc.links);
  const paths: Record<string, string> = {};
  const pathIds = new Map<string, string>();
  const pathFor = (d: string) => {
    let id = pathIds.get(d);
    if (!id) {
      id = "p" + pathIds.size;
      pathIds.set(d, id);
      paths[id] = d;
    }
    return id;
  };

  // Cards, with the explainer each one uses
  const parts: ViewerData["parts"] = {};
  const basics: ViewerData["basics"] = {};
  const addPart = (cardId: string, el?: Element) => {
    if (parts[cardId]) return;
    const c = doc.cards[cardId] || (el ? defaultCard(el) : null);
    if (!c) return;
    const p: ViewerPart = { name: c.name, kind: c.kind, what: toHtml(c.what) };
    if (c.here) p.here = toHtml(c.here);
    if (c.note) p.note = toHtml(c.note);
    const key = basicKeyOfCard(doc, cardId);
    const b = basicFor(doc, key);
    if (key && b) {
      p.basic = key;
      const more = b.more ? webUrl(b.more) : null;
      basics[key] = { q: b.q, a: toHtml(b.a), ...(more ? { more } : {}), ...(b.src ? { src: b.src } : {}) };
    }
    parts[cardId] = p;
  };
  const elements: Element[] = [...doc.nodes, ...doc.areas];
  for (const el of elements) {
    const id = cardIdOf(el);
    const c = doc.cards[id];
    if (c || basicFor(doc, basicKeyOfCard(doc, id))) addPart(id, el);
  }
  for (const id of Object.keys(doc.cards)) addPart(id);

  // The parts list under the map
  const groups: ViewerData["groups"] = doc.groups.length
    ? doc.groups.map(g => ({ name: g.name, keys: g.cards.filter(k => parts[k]) })).filter(g => g.keys.length)
    : autoGroups(doc, k => !!parts[k]);

  const xmarks: ViewerData["xmarks"] = {};
  for (const n of doc.nodes) {
    const g = geomOf(n.id);
    if (g && g.kind === "node" && !g.box) xmarks[n.id] = [g.cx, g.cy];
  }

  const nodeIds = new Set(doc.nodes.map(n => n.id));
  const scenarios: ViewerScenario[] = doc.flows.map(f => ({
    id: f.id,
    name: f.name,
    summary: f.summary,
    ...(f.verb ? { verb: f.verb } : {}),
    ...(f.again ? { again: f.again } : {}),
    steps: f.steps.map((s, si) => {
      const motion: ViewerMotion[] = [];
      for (const m of s.moves) {
        if (m.kind === "pause") { motion.push({ type: "pause", ms: m.ms || 500 }); continue; }
        if (m.route.length < 2) continue;
        const t = travelPath(m.route, links, geomOf);
        for (const [a, b] of t.gaps) {
          const ga = geomOf(a), gb = geomOf(b);
          // A part and the area around it need no link: the dot crosses over
          if (!(ga && gb && nested(ga, gb))) problems.push({ flow: f.name, step: si + 1, message: `No link between ${label(doc, a)} and ${label(doc, b)}, so the dot cuts straight across.` });
        }
        if (t.points.length < 2) continue;
        const d = pathD(t.points);
        const vm: ViewerMotion = { type: m.kind, path: pathFor(d) };
        if (m.reverse) vm.reverse = true;
        if (m.red) vm.bad = true;
        if (m.kind === "burst") {
          vm.count = m.count || 5;
          if (m.back) vm.back = pathFor(pathD([...t.points].reverse()));
        }
        motion.push(vm);
      }
      const step: ViewerStep = {
        title: s.title,
        text: toHtml(s.text),
        on: s.on.filter(id => nodeIds.has(id)),
        edges: s.links.filter(id => doc.links.some(l => l.id === id)),
        motion,
      };
      if (s.at) {
        const g = geomOf(s.at);
        if (g) step.at = [g.cx, g.cy];
      }
      if (s.hideDot) step.hidePacket = true;
      const firstMove = s.moves.find(m => m.kind !== "pause");
      if (firstMove?.red) step.bad = true;
      if (s.callout && (s.callout.label || s.callout.text)) step.ref = [s.callout.label, inline(s.callout.text)];
      if (s.details && (s.details.rows.some(r => r[1]) || s.details.code)) {
        step.details = { rows: s.details.rows.filter(r => r[0] && r[1]).map(([k, v]) => [k, inline(v)]) };
        if (s.details.code) step.details.msg = s.details.code;
      }
      const state: NonNullable<ViewerStep["state"]> = {};
      if (s.relabel && Object.keys(s.relabel).length) {
        state.labels = {};
        for (const [id, lines] of Object.entries(s.relabel)) {
          const n = doc.nodes.find(x => x.id === id);
          if (!n) continue;
          n.label.forEach((_, i) => { state.labels![`t-${id}-${i}`] = lines[i] ?? ""; });
        }
      }
      if (s.down?.length) state.down = s.down.filter(id => nodeIds.has(id));
      if (s.swapCard && Object.keys(s.swapCard).length) {
        state.cards = {};
        for (const [id, card] of Object.entries(s.swapCard)) if (parts[card]) state.cards["c-" + id] = card;
      }
      if (s.showHidden) state.extra = true;
      if (Object.keys(state).length) step.state = state;
      return step;
    }),
  })).filter(sc => sc.steps.length);

  return {
    data: {
      page: { backLabel: doc.page.backLabel, docsLabel: doc.page.docsLabel, sendLabel: doc.page.sendLabel, againLabel: doc.page.againLabel },
      paths, parts, basics, groups, xmarks, scenarios,
    },
    problems,
  };
}

// Whether a card makes it into the parts list: it's written, or its part has an explainer
export function inPartsList(doc: Doc, cardId: string): boolean {
  return !!doc.cards[cardId] || !!basicFor(doc, basicKeyOfCard(doc, cardId));
}

// Groups for the parts list when nobody has arranged them. A card that only stands in for
// another one in a step is left out.
export function autoGroups(doc: Doc, keep: (cardId: string) => boolean): { name: string; keys: string[] }[] {
  const swapOnly = new Set<string>();
  for (const f of doc.flows) for (const s of f.steps) for (const v of Object.values(s.swapCard || {})) swapOnly.add(v);
  for (const el of [...doc.nodes, ...doc.areas]) swapOnly.delete(cardIdOf(el));
  const by = new Map<string, string[]>();
  const seen = new Set<string>();
  const put = (name: string, k: string) => {
    if (seen.has(k) || !keep(k)) return;
    seen.add(k);
    if (!by.has(name)) by.set(name, []);
    by.get(name)!.push(k);
  };
  for (const n of doc.nodes) {
    const e = entry(n.icon);
    put(e?.kind === "general" ? "Outside AWS" : e?.category || "Other", cardIdOf(n));
  }
  for (const a of doc.areas) put("The network and its areas", cardIdOf(a));
  for (const k of Object.keys(doc.cards)) if (!swapOnly.has(k)) put("Not drawn on the map", k);
  return [...by.entries()].map(([name, keys]) => ({ name, keys }));
}

function label(doc: Doc, id: string): string {
  const el = doc.nodes.find(n => n.id === id) || doc.areas.find(a => a.id === id);
  if (!el) return "a removed part";
  const name = el.label.join(" ").trim();
  return name || (isArea(el) ? "an area" : cardOf(doc, el).name);
}
