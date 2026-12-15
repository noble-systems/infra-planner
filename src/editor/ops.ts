import type { Draft } from "immer";
import type { Area, AreaPreset, Doc, Link, MapNode, Pt, Side } from "../model/types";
import { AREA_PRESETS } from "../model/defaults";
import { uid } from "../model/ids";
import { entry } from "../library";
import { anchorPoint, nearestAnchor, type Geom } from "../render/geometry";
import { autoBends, routeBends, simplify } from "../render/route";
import type { Scene } from "../render/svg";
import { cardIdOf, defaultBasicKey, defaultCard, type Element } from "../render/resolve";

export const GRID = 5;
export const snap = (v: number) => Math.round(v / GRID) * GRID;

// New ids are unique across parts, areas, links, notes and cards, though old files can
// repeat one across kinds
export function takenIn(doc: Doc) {
  const ids = new Set<string>();
  for (const n of doc.nodes) ids.add(n.id);
  for (const a of doc.areas) ids.add(a.id);
  for (const l of doc.links) { ids.add(l.id); for (const n of l.notes) ids.add(n.id); }
  for (const k of Object.keys(doc.cards)) ids.add(k);
  return (id: string) => ids.has(id);
}

// Shorter names people use on diagrams
const SHORT: Record<string, string> = {
  "svc-amazon-simple-storage-service": "Amazon S3",
  "res-amazon-simple-storage-service-bucket": "S3 bucket",
  "svc-amazon-simple-queue-service": "Amazon SQS",
  "res-amazon-simple-queue-service-queue": "SQS queue",
  "svc-amazon-simple-notification-service": "Amazon SNS",
  "res-amazon-simple-notification-service-topic": "SNS topic",
  "svc-amazon-simple-email-service": "Amazon SES",
  "svc-amazon-elastic-container-service": "Amazon ECS",
  "res-amazon-elastic-container-service-task": "ECS task",
  "svc-amazon-elastic-container-registry": "Amazon ECR",
  "svc-amazon-elastic-kubernetes-service": "Amazon EKS",
  "svc-amazon-elastic-block-store": "Amazon EBS",
  "svc-aws-identity-and-access-management": "AWS IAM",
  "svc-aws-key-management-service": "AWS KMS",
  "svc-aws-certificate-manager": "AWS Certificate Manager",
  "svc-amazon-virtual-private-cloud": "Amazon VPC",
  "res-elastic-load-balancing-application-load-balancer": "Application Load Balancer",
  "res-elastic-load-balancing-network-load-balancer": "Network Load Balancer",
  "res-amazon-ec2-instance": "EC2 instance",
  "res-aws-lambda-lambda-function": "Lambda function",
  "res-amazon-dynamodb-table": "DynamoDB table",
  "res-aws-systems-manager-parameter-store": "Parameter Store",
  "svc-amazon-managed-streaming-for-apache-kafka": "Amazon MSK",
  "gen-mobile-client": "Mobile app",
  "gen-client": "Browser",
  "gen-generic-application": "App",
};

// Splits a long name over two lines at the space nearest its middle
function labelFor(iconKey: string): string[] {
  const e = entry(iconKey);
  let name = SHORT[iconKey] || e?.name || "Part";
  if (e?.kind === "resource" && !SHORT[iconKey] && e.service && name.length < 10) name = `${e.service.replace(/^(Amazon|AWS) /, "")} ${name}`;
  if (name.length <= 18) return [name];
  const mid = name.length / 2;
  let best = -1;
  for (let i = 0; i < name.length; i++) if (name[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best > 0 ? [name.slice(0, best), name.slice(best + 1)] : [name];
}

export function addNode(d: Draft<Doc>, icon: string, x: number, y: number): string {
  const id = uid("n", takenIn(d as Doc));
  d.nodes.push({ id, icon, x: snap(x), y: snap(y), label: labelFor(icon) });
  return id;
}

// The nearest spot to (x, y) where a new part won't sit on another part or its label
export function freeSpot(nodes: MapNode[], x: number, y: number): [number, number] {
  const STEP_X = 140, STEP_Y = 130;
  const clear = (px: number, py: number) => nodes.every(n => {
    const w = n.box ? n.box.w / 2 + 70 : 130, h = n.box ? n.box.h / 2 + 65 : 115;
    return Math.abs(n.x - px) >= w || Math.abs(n.y - py) >= h;
  });
  const spots: [number, number][] = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) spots.push([i, j]);
  // Closest first, and to the right of or below the middle before left or above
  spots.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || (b[0] + b[1]) - (a[0] + a[1]));
  for (const [i, j] of spots) if (clear(x + i * STEP_X, y + j * STEP_Y)) return [x + i * STEP_X, y + j * STEP_Y];
  return [x, y];
}

const AREA_SIZE: Partial<Record<AreaPreset, [number, number]>> = {
  cloud: [1000, 700], account: [960, 660], region: [880, 600], vpc: [700, 500], az: [400, 440],
  public: [360, 200], private: [360, 200], security: [240, 170], autoscaling: [360, 200], datacenter: [300, 260], generic: [300, 200],
};

export function addArea(d: Draft<Doc>, preset: AreaPreset, cx: number, cy: number): string {
  const id = uid("a", takenIn(d as Doc));
  const [w, h] = AREA_SIZE[preset] || [300, 200];
  d.areas.push({ id, preset, x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, label: [AREA_PRESETS[preset].name] });
  return id;
}

export function addLink(d: Draft<Doc>, scene: Scene, fromId: string, fromSide: Side, toId: string, drop?: Pt): string | null {
  const ga = scene.geoms.get(fromId), gb = scene.geoms.get(toId);
  if (!ga || !gb || fromId === toId) return null;
  const S = anchorPoint(ga, fromSide, 0);
  let toSide: Side;
  let at = 0;
  if (gb.kind === "area" && drop) {
    const n = nearestAnchor(gb, drop);
    toSide = n.side;
    at = snap(n.at);
  } else {
    const dx = gb.cx - S[0], dy = gb.cy - S[1];
    toSide = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "l" : "r") : dy > 0 ? "t" : "b";
  }
  const T = anchorPoint(gb, toSide, at);
  const id = uid("e", takenIn(d as Doc));
  d.links.push({
    id,
    from: { id: fromId, side: fromSide, at: 0 },
    to: { id: toId, side: toSide, at },
    points: autoBends(S, fromSide, T, toSide),
    arrow: "end",
    notes: [],
  });
  return id;
}

// Stores the route a link is drawn with, once a drag has moved one of its ends
export function bakeLink(l: Draft<Link>, geomOf: (id: string) => Geom | undefined) {
  const ga = geomOf(l.from.id), gb = geomOf(l.to.id);
  if (!ga || !gb) return;
  const S = anchorPoint(ga, l.from.side, l.from.at), T = anchorPoint(gb, l.to.side, l.to.at);
  l.points = simplify([S, ...routeBends(S, l.from.side, l.points as Pt[], T, l.to.side), T]).slice(1, -1);
}

// Whether a point is inside an area. A part on the edge counts, like an internet gateway on a VPC's.
export const holds = (area: Area, x: number, y: number) => x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h;
export const holdsArea = (area: Area, a: Area) => a.id !== area.id && holds(area, a.x, a.y) && holds(area, a.x + a.w, a.y + a.h);

// Everything inside an area that moves along with it
export function contents(doc: Doc, area: Area): { nodes: string[]; areas: string[] } {
  return {
    nodes: doc.nodes.filter(n => holds(area, n.x, n.y)).map(n => n.id),
    areas: doc.areas.filter(a => holdsArea(area, a)).map(a => a.id),
  };
}

// Removes parts and areas, their links, and every mention of them in the flows
export function deleteElements(d: Draft<Doc>, ids: Set<string>) {
  if (!ids.size) return;
  const doc = d as Doc;
  const gone: Element[] = [...doc.nodes.filter(n => ids.has(n.id)), ...doc.areas.filter(a => ids.has(a.id))];
  d.nodes = d.nodes.filter(n => !ids.has(n.id));
  d.areas = d.areas.filter(a => !ids.has(a.id));
  const deadLinks = new Set(doc.links.filter(l => ids.has(l.from.id) || ids.has(l.to.id)).map(l => l.id));
  deleteLinks(d, deadLinks);
  for (const f of d.flows) {
    for (const s of f.steps) {
      s.on = s.on.filter(x => !ids.has(x));
      for (const m of s.moves) m.route = m.route.filter(x => !ids.has(x));
      if (s.at && ids.has(s.at)) delete s.at;
      if (s.down) s.down = s.down.filter(x => !ids.has(x));
      for (const k of Object.keys(s.relabel || {})) if (ids.has(k)) delete s.relabel![k];
      for (const k of Object.keys(s.swapCard || {})) if (ids.has(k)) delete s.swapCard![k];
    }
  }
  // A card goes with its part unless another part still shows it
  const still = new Set([...doc.nodes, ...doc.areas].map(cardIdOf));
  for (const el of gone) {
    const c = cardIdOf(el);
    if (still.has(c)) continue;
    delete d.cards[c];
    for (const g of d.groups) g.cards = g.cards.filter(x => x !== c);
  }
}

export function deleteLinks(d: Draft<Doc>, ids: Set<string>) {
  if (!ids.size) return;
  d.links = d.links.filter(l => !ids.has(l.id));
  for (const f of d.flows) for (const s of f.steps) s.links = s.links.filter(x => !ids.has(x));
}

export interface Clip {
  nodes: MapNode[];
  areas: Area[];
  links: Link[];
  cards: Doc["cards"];
  basics?: Doc["basics"]; // explainers written for the walkthrough the copy came from
}

export function copySelection(doc: Doc, ids: Set<string>): Clip | null {
  const nodes = doc.nodes.filter(n => ids.has(n.id));
  const areas = doc.areas.filter(a => ids.has(a.id));
  if (!nodes.length && !areas.length) return null;
  const all = new Set([...nodes, ...areas].map(e => e.id));
  const links = doc.links.filter(l => all.has(l.from.id) && all.has(l.to.id));
  const cards: Doc["cards"] = {}, basics: Doc["basics"] = {};
  for (const e of [...nodes, ...areas]) {
    const k = cardIdOf(e), c = doc.cards[k];
    if (c) cards[k] = c;
    const b = c && c.basic !== undefined ? c.basic : defaultBasicKey(e);
    if (b && doc.basics[b]) basics[b] = doc.basics[b];
  }
  return JSON.parse(JSON.stringify({ nodes, areas, links, cards, basics }));
}

// Adds a copy, shifted so it doesn't sit exactly on top of the original. The cards and
// explainers it uses come along, under new keys where this walkthrough has different ones.
export function paste(d: Draft<Doc>, clip: Clip, dx = 40, dy = 40): string[] {
  const taken = takenIn(d as Doc);
  const used = new Set<string>();
  const fresh = (prefix: string) => { const id = uid(prefix, s => taken(s) || used.has(s) || !!d.basics[s]); used.add(id); return id; };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  const basicKey = new Map<string, string>();
  for (const [k, b] of Object.entries(clip.basics || {})) {
    if (!d.basics[k]) d.basics[k] = b;
    else if (!same(d.basics[k], b)) { const nk = fresh("x"); d.basics[nk] = b; basicKey.set(k, nk); }
  }
  const withBasic = (c: Doc["cards"][string]) => (c.basic && basicKey.has(c.basic) ? { ...c, basic: basicKey.get(c.basic)! } : c);
  // A part here shows the card under its own id even before anyone writes it
  const shown = new Set([...d.nodes, ...d.areas].map(e => e.card || e.id));
  const cardKey = new Map<string, string>();
  const sharedCard = (k: string) => {
    if (cardKey.has(k)) return cardKey.get(k)!;
    const c = withBasic(clip.cards[k]);
    let key = k;
    if (d.cards[k] ? !same(d.cards[k], c) : shown.has(k)) key = fresh("k");
    if (!d.cards[key]) d.cards[key] = c;
    cardKey.set(k, key);
    return key;
  };

  // Its own map, since an old file can give a link the same id as a part
  const elementId = new Map<string, string>();
  const added: string[] = [];
  const place = <T extends MapNode | Area>(el: T, prefix: string): T => {
    const id = fresh(prefix);
    elementId.set(el.id, id);
    added.push(id);
    const copy = { ...el, id, x: el.x + dx, y: el.y + dy };
    const k = el.card || el.id;
    const card = clip.cards[k];
    // A part that inherits an explainer this walkthrough has a different version of needs
    // a card of its own that names the copied version
    const inherited = !card || card.basic === undefined;
    const moved = inherited ? basicKey.get(defaultBasicKey(el) || "") : undefined;
    if (moved) { d.cards[id] = { ...(card ? withBasic(card) : defaultCard(el)), basic: moved }; delete copy.card; }
    else if (card && k === el.id) { d.cards[id] = withBasic(card); delete copy.card; }
    else if (card) copy.card = sharedCard(k);
    return copy;
  };
  for (const a of clip.areas) d.areas.push(place(a, "a"));
  for (const n of clip.nodes) d.nodes.push(place(n, "n"));
  for (const l of clip.links) {
    const from = elementId.get(l.from.id), to = elementId.get(l.to.id);
    if (!from || !to) continue;
    d.links.push({
      ...l, id: fresh("e"),
      from: { ...l.from, id: from },
      to: { ...l.to, id: to },
      points: l.points.map(([x, y]) => [x + dx, y + dy] as Pt),
      notes: l.notes.map(n => ({ ...n, id: fresh("t"), x: n.x + dx, y: n.y + dy })),
    });
  }
  return added;
}
