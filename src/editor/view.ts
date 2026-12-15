import type { Pt } from "../model/types";

// The middle of the visible map, where parts added from the palette go
let centre: Pt = [400, 300];
export const viewCentre = (): Pt => centre;
export const setViewCentre = (p: Pt) => { centre = p; };

// Moves the map so a part, area or link picked in a panel is in view
let revealer: ((id: string) => void) | null = null;
export const setRevealer = (f: ((id: string) => void) | null) => { revealer = f; };
export const reveal = (id: string) => revealer?.(id);
