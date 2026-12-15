import { produce, type Draft } from "immer";
import { useSyncExternalStore } from "react";
import type { Doc, Step } from "../model/types";
import { newDoc } from "../model/defaults";
import { uid } from "../model/ids";
import { listDocs, saveDoc } from "./storage";
import { cloudSave } from "./cloud";

export type Mode = "map" | "flows" | "page" | "preview";
export type SelKind = "node" | "area" | "link" | "note";

export interface Sel {
  kind: SelKind;
  id: string;
  link?: string; // the link a note belongs to
}

// What a click on the map does while the flow editor waits for one
export type Pick =
  | { kind: "route"; flow: string; step: string; move: number }
  | { kind: "light"; flow: string; step: string }
  | null;

export interface State {
  doc: Doc;
  mode: Mode;
  sel: Sel[];
  flow: string | null;
  step: string | null;
  pick: Pick;
  open: { step: string; move: number } | null; // the move open in the step panel
  past: Doc[];
  future: Doc[];
  lastKey: string | null;
  lastTime: number;
  saved: "saved" | "saving" | "failed";
  focus: string | null; // inspector field to put the cursor in next
  fontTick: number;
  docsOpen: boolean;
  notice: string; // a short message in the top bar, such as a refused download
}

const blank = newDoc(uid("w"));

let state: State = {
  doc: blank,
  mode: "map",
  sel: [],
  flow: null,
  step: null,
  pick: null,
  open: null,
  past: [],
  future: [],
  lastKey: null,
  lastTime: 0,
  saved: "saved",
  focus: null,
  fontTick: 0,
  docsOpen: false,
  notice: "",
};

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const getState = () => state;

export function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
}

export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state));
}

let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  if (state.saved !== "saving") setState({ saved: "saving" });
  saveTimer = window.setTimeout(() => {
    setState({ saved: saveDoc(state.doc) ? "saved" : "failed" });
    cloudSave(state.doc);
  }, 500);
}

export function flushSave() {
  clearTimeout(saveTimer);
  setState({ saved: saveDoc(state.doc) ? "saved" : "failed" });
  cloudSave(state.doc);
}

// Changes the document. Calls with the same key close together become one undo step,
// so a drag or a run of typing undoes in one go.
export function edit(recipe: (d: Draft<Doc>) => void, key?: string) {
  const prev = state.doc;
  const next = produce(prev, recipe);
  if (next === prev) return;
  const now = Date.now();
  const merge = !!key && key === state.lastKey && now - state.lastTime < 2000;
  const past = merge ? state.past : [...state.past, prev].slice(-300);
  setState({ doc: { ...next, updated: now }, past, future: [], lastKey: key || null, lastTime: now });
  scheduleSave();
}

// Ends the current run of merged edits, so the next change gets its own undo step
export function cut() {
  if (state.lastKey) setState({ lastKey: null });
}

function tidySelection(doc: Doc) {
  const ok = (s: Sel) =>
    s.kind === "node" ? doc.nodes.some(n => n.id === s.id)
      : s.kind === "area" ? doc.areas.some(a => a.id === s.id)
        : s.kind === "link" ? doc.links.some(l => l.id === s.id)
          : doc.links.some(l => l.id === s.link && l.notes.some(n => n.id === s.id));
  return state.sel.filter(ok);
}

// Undo and redo can take away the flow or step on screen, or the move being picked
function tidyView(doc: Doc): Partial<State> {
  const flow = doc.flows.find(f => f.id === state.flow) || doc.flows[0];
  const step = flow?.steps.find(s => s.id === state.step) || flow?.steps[0];
  const p = state.pick;
  const pickOk = !p || (p.flow === flow?.id && p.step === step?.id && (p.kind === "light" || !!step?.moves[p.move]));
  return { sel: tidySelection(doc), flow: flow?.id || null, step: step?.id || null, pick: pickOk ? p : null };
}

export function undo() {
  const past = state.past;
  if (!past.length) return;
  // A fresh time, so the undone version counts as the newest copy wherever it's saved
  const doc = { ...past[past.length - 1], updated: Date.now() };
  setState({ doc, past: past.slice(0, -1), future: [state.doc, ...state.future], lastKey: null });
  setState(tidyView(doc));
  scheduleSave();
}

export function redo() {
  const [next, ...rest] = state.future;
  if (!next) return;
  const doc = { ...next, updated: Date.now() };
  setState({ doc, future: rest, past: [...state.past, state.doc], lastKey: null });
  setState(tidyView(doc));
  scheduleSave();
}

// Saves a change that's still waiting, and says whether the open walkthrough is stored safely
export function savedNow(): boolean {
  if (state.saved === "saving") flushSave();
  return state.saved !== "failed";
}

// For a walkthrough that's being deleted, so a save still waiting doesn't bring it back
export function dropPendingSave() {
  clearTimeout(saveTimer);
  if (state.saved === "saving") setState({ saved: "saved" });
}

export function openDoc(doc: Doc) {
  if (state.saved === "saving") flushSave();
  setState({
    doc, past: [], future: [], sel: [], pick: null, open: null, lastKey: null,
    flow: doc.flows[0]?.id || null, step: doc.flows[0]?.steps[0]?.id || null,
    saved: "saved", docsOpen: false,
  });
  try { localStorage.setItem("wb.last", doc.id); } catch { /* storage blocked */ }
  // A walkthrough that was just made goes into the list straight away, edited or not,
  // and so does a newer copy than the one this browser has
  const stored = listDocs().find(d => d.id === doc.id);
  if (!stored || stored.updated < doc.updated) {
    setState({ saved: saveDoc(doc) ? "saved" : "failed" });
    cloudSave(doc);
  }
}

// The move open in the step panel. A step opens on its first move, and -1 means it has none.
export function openMoveOf(open: State["open"], step: Step | null | undefined): number {
  if (!step || !step.moves.length) return -1;
  const i = open && open.step === step.id ? open.move : 0;
  return Math.max(0, Math.min(step.moves.length - 1, i));
}

export const select = (sel: Sel[]) => setState({ sel });
export const isSelected = (kind: SelKind, id: string) => state.sel.some(s => s.kind === kind && s.id === id);

let noticeTimer = 0;
export function notify(text: string) {
  clearTimeout(noticeTimer);
  setState({ notice: text });
  noticeTimer = window.setTimeout(() => setState({ notice: "" }), 6000);
}
