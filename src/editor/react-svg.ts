import { createElement, type ReactNode } from "react";
import type { VNode } from "../render/svg";

const RENAME: Record<string, string> = { class: "className", tabindex: "tabIndex" };
const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

// The map's element tree as React elements. The editor's copy isn't keyboard-focusable.
// The exported page's copy is, since there every part is a button.
export function toReact(v: VNode | string, key?: string | number): ReactNode {
  if (typeof v === "string") return v;
  const props: Record<string, unknown> = { key: v.key ?? key };
  for (const [k, val] of Object.entries(v.a)) {
    if (val === undefined || val === "") continue;
    if (k === "tabindex" || k === "role" || k.startsWith("aria-")) continue;
    props[RENAME[k] || (k.startsWith("data-") ? k : camel(k))] = val;
  }
  return createElement(v.t, props, ...v.c.map((c, i) => toReact(c, i)));
}
