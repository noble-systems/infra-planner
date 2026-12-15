import type { Area, Basic, Card, Doc, MapNode } from "../model/types";
import { AREA_PRESETS } from "../model/defaults";
import { LIBRARY_BASICS, entry, explainerKey } from "../library";

export type Element = MapNode | Area;

export const cardIdOf = (el: Element): string => el.card || el.id;

export function isArea(el: Element): el is Area {
  return (el as Area).preset !== undefined;
}

function findElement(doc: Doc, id: string): Element | undefined {
  return doc.nodes.find(n => n.id === id) || doc.areas.find(a => a.id === id);
}

// The explainer an element gets unless its card names another
export function defaultBasicKey(el: Element): string | null {
  if (isArea(el)) {
    if (el.icon && el.icon !== AREA_PRESETS[el.preset].icon) return explainerKey(el.icon);
    return AREA_PRESETS[el.preset].basic;
  }
  return explainerKey(el.icon);
}

export function basicFor(doc: Doc, key: string | null | undefined): Basic | undefined {
  if (!key) return undefined;
  return doc.basics[key] || LIBRARY_BASICS[key];
}

export function basicKeyOfCard(doc: Doc, cardId: string): string | null {
  const c = doc.cards[cardId];
  if (c && c.basic !== undefined) return c.basic;
  const el = doc.nodes.find(n => cardIdOf(n) === cardId) || doc.areas.find(a => cardIdOf(a) === cardId);
  return el ? defaultBasicKey(el) : null;
}

export function explainerOf(doc: Doc, el: Element): Basic | undefined {
  return basicFor(doc, basicKeyOfCard(doc, cardIdOf(el)));
}

// The card a part shows before anyone writes one. Kind is left empty when the name already says it.
export function defaultCard(el: Element): Card {
  const kind = isArea(el) ? AREA_PRESETS[el.preset].name : entry(el.icon)?.name || "";
  const name = el.label.join(" ").trim() || kind || "Part";
  return { name, kind: kind === name ? "" : kind, what: "" };
}

export function cardOf(doc: Doc, el: Element): Card {
  return doc.cards[cardIdOf(el)] || defaultCard(el);
}

export function elementName(doc: Doc, id: string): string {
  const el = findElement(doc, id);
  if (!el) return "(removed)";
  const label = el.label.join(" ").trim();
  if (label) return label;
  return isArea(el) ? AREA_PRESETS[el.preset].name : entry(el.icon)?.name || "Part";
}
