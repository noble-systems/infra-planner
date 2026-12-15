// The saved form of a walkthrough

export type Id = string;
export type Pt = [number, number];
export type Side = "t" | "r" | "b" | "l";

// Where a link attaches: a side of a part or area, and how far from that side's middle
export interface Anchor {
  id: Id;
  side: Side;
  at: number;
}

export type AreaColor = "cloud" | "teal" | "purple" | "green" | "orange" | "red" | "pink" | "grey";
export type AreaFill = "none" | "green" | "teal";
export type AreaPreset =
  | "cloud" | "account" | "region" | "az" | "vpc" | "public" | "private"
  | "security" | "autoscaling" | "datacenter" | "generic";

export interface Area {
  id: Id;
  preset: AreaPreset;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string[];
  // Overrides for what the preset sets
  color?: AreaColor;
  dashed?: boolean;
  dash?: string;
  fill?: AreaFill;
  icon?: string | null;
  // The card shown when someone selects the area's name. Defaults to the area's own id.
  card?: Id;
  // Show the ? after the name when the card has an explainer
  q?: boolean;
}

export type LabelAt = "below" | "above" | "left" | "right";

export interface BoxItem {
  x: number; // icon centre, from the box's left edge
  caption: string;
}

// A part drawn as a box with one icon per item, such as a load balancer with a node in each zone
export interface NodeBox {
  w: number;
  h: number;
  color?: AreaColor;
  items: BoxItem[];
}

export interface MapNode {
  id: Id;
  icon: string; // catalog key
  x: number; // centre of the icon, or of the box
  y: number;
  label: string[];
  labelAt?: LabelAt;
  labelDx?: number;
  labelDy?: number;
  small?: boolean;
  // Which label line the ? follows: a line number, "auto" or "none"
  q?: number | "auto" | "none";
  card?: Id;
  box?: NodeBox;
}

export interface Note {
  id: Id;
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
}

export interface Link {
  id: Id;
  from: Anchor;
  to: Anchor;
  points: Pt[]; // the bends between the two ends
  arrow: "end" | "start" | "both" | "none";
  dashed?: boolean;
  // Drawn only while a step shows hidden links
  hidden?: boolean;
  notes: Note[];
}

export interface Card {
  name: string;
  kind: string;
  what: string;
  here?: string;
  note?: string;
  // Explainer key. Missing means the one that goes with the part's icon, null means none
  basic?: string | null;
}

export interface Basic {
  q: string;
  a: string;
  more?: string;
  src?: string;
}

export interface Group {
  id: Id;
  name: string;
  cards: Id[];
}

export type MoveKind = "move" | "pulse" | "burst" | "pause";

export interface Move {
  kind: MoveKind;
  // Parts and areas the dot passes, in order. The links between them aren't stored.
  route: Id[];
  reverse?: boolean;
  red?: boolean;
  count?: number; // dots in a burst
  back?: boolean; // burst dots come back red, as when a request is refused
  ms?: number; // pause length
}

export interface StepDetails {
  rows: [string, string][];
  code?: string;
}

export interface Step {
  id: Id;
  title: string;
  text: string;
  on: Id[]; // highlighted parts
  links: Id[]; // highlighted links
  moves: Move[];
  at?: Id | null; // where the dot rests when nothing moves
  hideDot?: boolean;
  details?: StepDetails;
  callout?: { label: string; text: string };
  down?: Id[]; // parts drawn as failed
  relabel?: Record<Id, string[]>;
  swapCard?: Record<Id, Id>;
  showHidden?: boolean;
}

export interface Flow {
  id: Id;
  name: string;
  summary: string;
  verb?: string;
  again?: string;
  steps: Step[];
}

export interface PageText {
  eyebrow: string;
  intro: string;
  caption: string;
  footer: string;
  legendSolid: string;
  legendDashed: string;
  legendDot: string;
  legendQ: string;
  sendLabel: string;
  againLabel: string;
  detailsTitle: string;
  detailsNote: string;
  partsTitle: string;
  partsIntro: string;
  backLabel: string;
  docsLabel: string;
}

export interface Doc {
  format: "infra-planner";
  version: 1;
  id: Id;
  title: string;
  created: number;
  updated: number;
  page: PageText;
  areas: Area[]; // drawn in order, first at the back
  nodes: MapNode[];
  links: Link[];
  cards: Record<Id, Card>;
  groups: Group[];
  basics: Record<string, Basic>; // explainers written for this walkthrough, used before the library's
  flows: Flow[];
}

export interface CatalogEntry {
  key: string;
  name: string;
  kind: "service" | "resource" | "general" | "group";
  category: string;
  service?: string;
  dark?: string;
}
