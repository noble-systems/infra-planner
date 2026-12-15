// Short ids like "n4k2x". They end up in SVG ids and CSS selectors, so only a-z and 0-9.
export function uid(prefix: string, taken?: (id: string) => boolean): string {
  for (;;) {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    let s = prefix;
    for (const b of bytes) s += (b % 36).toString(36);
    if (!taken || !taken(s)) return s;
  }
}

// Turns a name into an id, such as "Load the feed" into "loadthefeed"
export function slugId(name: string, taken: (id: string) => boolean, fallback = "flow"): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24) || fallback;
  if (!taken(base)) return base;
  for (let i = 2; ; i++) if (!taken(base + i)) return base + i;
}
