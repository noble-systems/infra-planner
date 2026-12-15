import type { Doc } from "../model/types";
import { normalizeDoc } from "../model/normalize";

// Walkthroughs live in this browser's local storage, one key per document plus an index.
// Storage can be missing or full, so every call copes with that and says so.

export interface DocInfo {
  id: string;
  title: string;
  updated: number;
}

const INDEX = "wb.index";
const key = (id: string) => "wb.doc." + id;

function readIndex(): DocInfo[] {
  try {
    const raw = localStorage.getItem(INDEX);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(d => d && typeof d.id === "string") : [];
  } catch {
    return [];
  }
}

function writeIndex(list: DocInfo[]) {
  localStorage.setItem(INDEX, JSON.stringify(list));
}

export function listDocs(): DocInfo[] {
  return readIndex().sort((a, b) => b.updated - a.updated);
}

export function loadDoc(id: string): Doc | null {
  try {
    const raw = localStorage.getItem(key(id));
    return raw ? normalizeDoc(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveDoc(doc: Doc): boolean {
  try {
    localStorage.setItem(key(doc.id), JSON.stringify(doc));
    const list = readIndex().filter(d => d.id !== doc.id);
    list.push({ id: doc.id, title: doc.title, updated: doc.updated });
    writeIndex(list);
    return true;
  } catch {
    return false;
  }
}

export function deleteDoc(id: string) {
  try {
    localStorage.removeItem(key(id));
    writeIndex(readIndex().filter(d => d.id !== id));
  } catch { /* nothing to remove */ }
}

export function lastOpened(): string | null {
  try {
    return localStorage.getItem("wb.last");
  } catch {
    return null;
  }
}
