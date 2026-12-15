import { useEffect, useState } from "react";
import type { Measure } from "../render/geometry";
import { getState, setState } from "./store";

// The icon pack is 2.5 MB of SVG, so it loads after the app does
let icons: Record<string, string> | null = null;
let loading: Promise<Record<string, string>> | null = null;
const waiting = new Set<() => void>();
const urls = new Map<string, string>();

export function loadIcons(): Promise<Record<string, string>> {
  if (icons) return Promise.resolve(icons);
  loading ||= import("../library/generated/icons.json").then(m => {
    icons = (m.default || m) as Record<string, string>;
    waiting.forEach(done => done());
    waiting.clear();
    return icons;
  }, e => {
    // Forget the failure, so the next call tries again
    loading = null;
    throw e;
  });
  return loading;
}

export function iconSvg(key: string): string | undefined {
  return icons?.[key];
}

export function iconUrl(key: string): string | undefined {
  let u = urls.get(key);
  if (!u && icons?.[key]) {
    u = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(icons[key]);
    urls.set(key, u);
  }
  return u;
}

export function useIcons(): boolean {
  const [ready, setReady] = useState(!!icons);
  useEffect(() => {
    if (ready) return;
    // They may have arrived between the render and now
    if (icons) { setReady(true); return; }
    // Any load that works, this one or a later one such as Preview's, updates this component
    const done = () => setReady(true);
    waiting.add(done);
    loadIcons().then(done, () => { /* drawn without icons until a later try works */ });
    return () => { waiting.delete(done); };
  }, [ready]);
  return ready;
}

// Text widths come from a hidden SVG text element, so they match the font the map draws with
const cache = new Map<string, number>();
let probe: SVGTextElement | null = null;

function probeText(): SVGTextElement | null {
  if (probe || typeof document === "undefined" || !document.body) return probe;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "wmap");
  svg.style.cssText = "position:absolute;left:-9999px;top:0;width:10px;height:10px;visibility:hidden";
  probe = document.createElementNS(NS, "text");
  svg.appendChild(probe);
  document.body.appendChild(svg);
  return probe;
}

export const measure: Measure = (text, size, bold) => {
  const k = `${bold ? 1 : 0}|${size}|${text}`;
  let w = cache.get(k);
  if (w === undefined) {
    const t = probeText();
    if (t) {
      t.setAttribute("font-size", String(size));
      t.style.fontWeight = bold ? "600" : "400";
      t.textContent = text;
      w = t.getComputedTextLength();
    } else {
      w = text.length * size * 0.56;
    }
    cache.set(k, w);
  }
  return w;
};

// Widths change once IBM Plex Sans arrives, so everything lays out again then.
// The font only loads when something asks for it, so ask for both weights here.
if (typeof document !== "undefined" && document.fonts) {
  const relayout = () => {
    cache.clear();
    setState({ fontTick: getState().fontTick + 1 });
  };
  Promise.all([document.fonts.load('400 17px "IBM Plex Sans"'), document.fonts.load('600 16px "IBM Plex Sans"')])
    .then(relayout, relayout);
  document.fonts.addEventListener?.("loadingdone", relayout);
}
