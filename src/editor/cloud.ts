import type { Doc } from "../model/types";
import { normalizeDoc } from "../model/normalize";
import { errorCode, getCloud } from "./host";
import type { DocInfo } from "./storage";

// Copies of walkthroughs in the viewer's private claude.ai store, so they follow the
// viewer to another browser. Each is one document holding the walkthrough as JSON.

export type CloudState = "off" | "on" | "saving" | "failed" | "too-big";

let state: CloudState = "off";
const listeners = new Set<(s: CloudState) => void>();
const setCloud = (s: CloudState) => { state = s; listeners.forEach(l => l(s)); };
export const cloudState = () => state;
export const onCloud = (l: (s: CloudState) => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export async function cloudList(): Promise<DocInfo[] | null> {
  const c = await getCloud();
  if (!c) return null;
  try {
    const snap = await c.docs.get();
    if (state === "off") setCloud("on");
    return snap.docs.filter(d => d.exists).map(d => {
      const v = d.data() || {};
      return { id: d.id, title: String(v.title || "Untitled walkthrough"), updated: Number(v.updated) || 0 };
    });
  } catch {
    return null;
  }
}

export async function cloudLoad(id: string): Promise<Doc | null> {
  const c = await getCloud();
  if (!c) return null;
  try {
    const snap = await c.docs.doc(id).get();
    const json = snap.exists ? snap.data()?.json : null;
    return typeof json === "string" ? normalizeDoc(JSON.parse(json)) : null;
  } catch {
    return null;
  }
}

// One write at a time per walkthrough, and only the newest waiting copy gets written
const pending = new Map<string, Doc>();
const busy = new Set<string>();
const timers = new Map<string, number>();

export function cloudSave(doc: Doc) {
  pending.set(doc.id, doc);
  clearTimeout(timers.get(doc.id));
  timers.set(doc.id, window.setTimeout(() => flush(doc.id), 1500));
}

async function flush(id: string) {
  if (busy.has(id)) return;
  const doc = pending.get(id);
  if (!doc) return;
  const c = await getCloud();
  if (!c) return;
  pending.delete(id);
  busy.add(id);
  setCloud("saving");
  try {
    const json = JSON.stringify(doc);
    // The store takes documents up to 256 KiB
    if (json.length > 250_000) { setCloud("too-big"); return; }
    await c.docs.doc(id).set({ title: doc.title, updated: doc.updated, json });
    setCloud("on");
  } catch (e) {
    setCloud(errorCode(e) === "quota_exceeded" || errorCode(e) === "invalid_argument" ? "too-big" : "failed");
  } finally {
    busy.delete(id);
    if (pending.has(id)) flush(id);
  }
}

export async function cloudDelete(id: string) {
  const c = await getCloud();
  if (!c) return;
  pending.delete(id);
  try { await c.docs.doc(id).delete(); } catch { /* already gone or out of reach */ }
}
