// Colours and map styles shared by the exported page and the editor's canvas

export const TOKENS_CSS = `
:root {
  --bg: #F4F6F9; --surface: #FFFFFF; --ink: #141C27; --ink-2: #3A4655; --rule: #CBD3DD;
  --accent: #1976D2; --on-accent: #FFFFFF; --hi: #E6F0FB; --danger: #C62828;
  --line: #4B5768; --code-bg: #EDF1F6; --packet-ring: #FFFFFF;
  --cloud: #232F3E; --teal: #00A4A6; --purple: #8C4FFF; --green: #7AA116; --orange: #ED7100; --grey: #7D8998;
  --red: #DD344C; --pink: #E7157B;
  --pub-fill: #F1F6E6; --priv-fill: #E5F5F6;
  --ico-l: inline; --ico-d: none;
  --sans: "IBM Plex Sans", "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif;
  --mono: "IBM Plex Mono", ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #0D1117; --surface: #151B23; --ink: #F1F3F6; --ink-2: #E0E1DD; --rule: #2E3947;
    --accent: #1976D2; --on-accent: #FFFFFF; --hi: #14263B; --danger: #EF5350;
    --line: #A4AFBD; --code-bg: #1C2430; --packet-ring: #0D1117;
    --cloud: #9BA8B8; --grey: #8F9BAA; --pub-fill: #17220E; --priv-fill: #0D2224;
    --ico-l: none; --ico-d: inline;
    color-scheme: dark;
  }
}
:root[data-theme="dark"] {
  --bg: #0D1117; --surface: #151B23; --ink: #F1F3F6; --ink-2: #E0E1DD; --rule: #2E3947;
  --accent: #1976D2; --on-accent: #FFFFFF; --hi: #14263B; --danger: #EF5350;
  --line: #A4AFBD; --code-bg: #1C2430; --packet-ring: #0D1117;
  --cloud: #9BA8B8; --grey: #8F9BAA; --pub-fill: #17220E; --priv-fill: #0D2224;
  --ico-l: none; --ico-d: inline;
  color-scheme: dark;
}
`;

export const MAP_CSS = `
.wmap { font-family: var(--sans); }
.wmap .box { fill: none; stroke-width: 2; }
.wmap .box.f-green { fill: var(--pub-fill); }
.wmap .box.f-teal { fill: var(--priv-fill); }
.wmap .s-cloud { stroke: var(--cloud); } .wmap .s-teal { stroke: var(--teal); } .wmap .s-purple { stroke: var(--purple); }
.wmap .s-green { stroke: var(--green); } .wmap .s-grey { stroke: var(--grey); } .wmap .s-orange { stroke: var(--orange); }
.wmap .s-red { stroke: var(--red); } .wmap .s-pink { stroke: var(--pink); }
.wmap .area-t { fill: var(--ink); font-weight: 600; }
.wmap .lbl { fill: var(--ink); }
.wmap .lbl.sub { fill: var(--ink-2); }
.wmap .lbl.strong { font-weight: 600; }
.wmap .note { fill: var(--ink-2); transition: opacity .25s; }
.wmap .edge { fill: none; stroke: var(--line); stroke-width: 2; transition: opacity .25s; }
.wmap .edge.dash { stroke-dasharray: 7 5; }
.wmap .edge.extra { display: none; }
.wmap .note.extra { display: none; }
.wmap.show-extra .edge.extra, .wmap.show-extra .note.extra { display: inline; }
.wmap .ah { fill: var(--line); }
.wmap .ah-on { fill: var(--accent); }
.wmap .hit { fill: transparent; }
.wmap .ring { fill: none; stroke: var(--accent); stroke-width: 3; opacity: 0; transition: opacity .2s; }
.wmap .comp[role], .wmap .area-label[role] { cursor: pointer; outline: none; }
.wmap .comp use { transition: opacity .25s; }
.wmap .comp[role]:hover .ring, .wmap .comp:focus-visible .ring { opacity: .5; }
.wmap .comp.on .ring { opacity: 1; }
.wmap .area-label:focus-visible .hit, .wmap .comp:focus-visible .hit { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 4 3; }
.wmap .ico-l { display: var(--ico-l); }
.wmap .ico-d { display: var(--ico-d); }
/* Fading dims the icons and lines of parts not in the step; their labels stay readable */
.wmap.focus .comp:not(.on) use { opacity: .32; }
.wmap.focus .comp:not(.on) .lbl { fill: var(--ink-2); }
.wmap.focus .edge:not(.on) { opacity: .3; }
.wmap .comp.on .lbl { font-weight: 600; }
.wmap .comp[role]:hover use, .wmap .comp:focus-visible use,
.wmap.focus .comp:not(.on)[role]:hover use, .wmap.focus .comp:not(.on):focus-visible use { opacity: 1; }
.wmap .edge.on { stroke: var(--accent); stroke-width: 3; opacity: 1; }
.wmap .note.on { fill: var(--ink); font-weight: 600; opacity: 1; }
.wmap .comp.down use { filter: grayscale(1); opacity: .45; }
.wmap .comp.down .ring { stroke: var(--danger); opacity: 1; }
.wmap .xmark { stroke: var(--danger); stroke-width: 5; stroke-linecap: round; }
.wmap .geo { fill: none; stroke: none; }
.wmap .packet { fill: var(--accent); stroke: var(--packet-ring); stroke-width: 3; }
.wmap .packet.bad { fill: var(--danger); }
.wmap .pulse { fill: var(--accent); stroke: var(--packet-ring); stroke-width: 2; }
.wmap .q-hit { fill: transparent; }
.wmap .q-c { fill: var(--surface); stroke: var(--ink-2); stroke-width: 2; }
.wmap .q-t { fill: var(--ink-2); font-weight: 700; }
.wmap .q:hover .q-c, .wmap .q.on .q-c { fill: var(--accent); stroke: var(--accent); }
.wmap .q:hover .q-t, .wmap .q.on .q-t { fill: var(--on-accent); }
@media (prefers-reduced-motion: reduce) { .wmap * { transition: none !important; } }
`;

export const PAGE_CSS = `
[hidden] { display: none !important; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); font-size: 15.5px; line-height: 1.55; }
button, select { font: inherit; color: inherit; }
code, pre, kbd { font-family: var(--mono); }
code { font-size: .92em; background: var(--code-bg); padding: .05em .3em; border-radius: 4px; }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
a { color: var(--ink); text-decoration-color: var(--accent); text-decoration-thickness: 2px; text-underline-offset: 3px; }

.page { max-width: 1760px; margin: 0 auto; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); padding-block: 22px 56px; }
.top { display: grid; gap: 14px; margin-bottom: 16px; }
.eyebrow { margin: 0; font-size: 12.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-2); }
h1 { margin: 2px 0 0; font-size: clamp(26px, 3vw, 34px); line-height: 1.15; font-weight: 700; text-wrap: balance; }
.lede { margin: 6px 0 0; max-width: 78ch; color: var(--ink-2); }
.lede p { margin: 0 0 8px; }
.lede p:last-child { margin-bottom: 0; }
.scenarios { display: flex; flex-wrap: wrap; gap: 8px; }
.scn { border: 2px solid var(--rule); background: var(--surface); border-radius: 8px; padding: 7px 13px; font-weight: 500; cursor: pointer; }
.scn:hover { border-color: var(--line); }
.scn[aria-pressed="true"] { border-color: var(--accent); background: var(--hi); font-weight: 600; }

.stage { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; align-items: start; }
@media (min-width: 1180px) { .stage.flows { grid-template-columns: minmax(0, 1fr) 370px; } }
.mapwrap { margin: 0; min-width: 0; }
.maptools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; margin-bottom: 8px; font-size: 13.5px; color: var(--ink-2); }
.legend { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend svg { flex: none; }
.maptools .spacer { flex: 1 1 auto; }
.toggle { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.toggle input { width: 16px; height: 16px; accent-color: var(--accent); margin: 0; }
.btn { border: 2px solid var(--rule); background: var(--surface); border-radius: 8px; padding: 6px 12px; font-weight: 500; cursor: pointer; }
.btn:hover:not(:disabled) { border-color: var(--line); }
.btn:disabled { opacity: .45; cursor: default; }
.btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 600; }
.btn.small { padding: 4px 10px; font-size: 13.5px; }
.zoom { display: inline-flex; gap: 4px; }
.zoom .btn[aria-pressed="true"] { border-color: var(--accent); background: var(--hi); font-weight: 600; }
.mapscroll { overflow-x: auto; overscroll-behavior: contain; border-radius: 10px; }
.mapscroll.zoomed { overflow: auto; max-height: min(78vh, 980px); border: 2px solid var(--rule); }
.mapbox { position: relative; width: calc(100% * var(--z, 1)); }
#map { display: block; width: 100%; height: auto; }
@media (max-width: 760px) { .mapbox { width: calc(900px * var(--z, 1)); } }
/* Under 1180px the step text and controls move above the map, and the map scrolls in a window */
.lead { display: grid; gap: 12px; min-width: 0; }
.lead:empty { display: none; }
@media (max-width: 1179px) {
  .lead .controls { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 4; background: var(--bg); padding-block: 8px; }
  .stage.flows .mapscroll { overflow: auto; max-height: 62vh; border: 2px solid var(--rule); }
}
body::before { content: ""; position: fixed; inset: 0 0 auto; height: env(safe-area-inset-top, 0px); z-index: 10; background: var(--bg); }
figcaption { margin-top: 8px; font-size: 13.5px; color: var(--ink-2); max-width: 100ch; }

/* Hover card */
.tip { position: absolute; z-index: 5; width: min(340px, calc(100% - 16px)); background: var(--surface); color: var(--ink); border: 2px solid var(--line); border-radius: 10px; padding: 12px 14px 12px; box-shadow: 0 6px 22px rgba(10, 20, 35, .18); font-size: 14.5px; line-height: 1.5; }
.tip-kind { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-2); }
.tip-head { display: flex; align-items: flex-start; gap: 8px; margin: 2px 26px 6px 0; }
.tip h4 { margin: 0; font-size: 17px; line-height: 1.25; }
#tip-name:focus { outline: none; }
/* The ? buttons in the card and the reference list, drawn like the ? marks on the map */
.qbtn { flex: none; display: inline-grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 2px solid var(--ink-2); border-radius: 50%; background: var(--surface); color: var(--ink-2); font: 700 12.5px/1 var(--sans); cursor: pointer; }
.qbtn:hover, .qbtn[aria-expanded="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.tip-foot { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin-top: 2px; font-size: 13.5px; }
.tip-foot button { border: 2px solid var(--rule); background: var(--surface); border-radius: 6px; padding: 1px 8px; font-size: 13px; cursor: pointer; }
.tip p { margin: 0 0 7px; }
.tip .tip-local { color: var(--ink-2); }
.tip .tip-in { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 13px; color: var(--ink-2); }
.tip .tip-in button { border: 2px solid var(--rule); background: var(--surface); border-radius: 6px; padding: 1px 8px; font-size: 13px; cursor: pointer; }
.tip.sheet { position: fixed; top: auto; left: max(8px, env(safe-area-inset-left, 0px)); right: max(8px, env(safe-area-inset-right, 0px)); bottom: calc(8px + env(safe-area-inset-bottom, 0px)); width: auto; max-height: 55vh; overflow-y: auto; z-index: 20; }
.tip-x { position: absolute; top: 6px; right: 6px; width: 30px; height: 30px; border: 0; background: transparent; border-radius: 6px; font-size: 20px; line-height: 1; cursor: pointer; color: var(--ink-2); }
.tip-x:hover { background: var(--code-bg); }

/* Walkthrough panel */
.panel { display: grid; gap: 16px; align-content: start; min-width: 0; }
@media (min-width: 1180px) {
  .panel { position: sticky; top: calc(env(safe-area-inset-top, 0px) + 12px); max-height: calc(100vh - 24px); overflow-y: auto; padding-right: 4px; }
}
.panel h2 { margin: 0; font-size: 21px; line-height: 1.25; }
.scn-sum { margin: 4px 0 0; color: var(--ink-2); }
.controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.pace { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; color: var(--ink-2); margin-left: auto; }
.pace select { border: 2px solid var(--rule); border-radius: 8px; background: var(--surface); padding: 4px 6px; font-size: 13.5px; }
.stepbox { border-top: 2px solid var(--rule); padding-top: 12px; }
.count { margin: 0; font-size: 12.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.stepbox h3 { margin: 3px 0 6px; font-size: 19px; line-height: 1.3; text-wrap: balance; }
.stepbox p { margin: 0 0 8px; }
.ref { font-size: 14px; color: var(--ink-2); }
.ref strong { color: var(--ink); }
.wire { border-top: 2px solid var(--rule); padding-top: 12px; }
.wire h4, .steps h4 { margin: 0 0 8px; font-size: 13px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-2); }
.wire dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; margin: 0 0 10px; font-size: 14px; }
.wire dl:empty { display: none; }
.wire dt { color: var(--ink-2); }
.wire dd { margin: 0; min-width: 0; }
.wire pre { margin: 0; padding: 10px 12px; background: var(--code-bg); border-radius: 8px; font-size: 12.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.fine { margin: 6px 0 0; font-size: 12.5px; color: var(--ink-2); }
.steps { border-top: 2px solid var(--rule); padding-top: 12px; }
.steps ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; counter-reset: s; }
.steps li { counter-increment: s; }
.steps li button { width: 100%; display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 8px; align-items: baseline; text-align: left; border: 0; background: transparent; padding: 5px 6px; border-radius: 6px; cursor: pointer; font-size: 14.5px; line-height: 1.35; }
.steps li button::before { content: counter(s); font-variant-numeric: tabular-nums; font-weight: 600; color: var(--ink-2); text-align: right; }
.steps li button:hover { background: var(--code-bg); }
.steps li button[aria-current="step"] { background: var(--hi); font-weight: 600; }
.steps li button[aria-current="step"]::before { color: var(--ink); }

/* Reference */
.parts { margin-top: 44px; border-top: 2px solid var(--rule); padding-top: 18px; }
.parts > h2 { margin: 0; font-size: 24px; }
.parts > p { margin: 6px 0 18px; color: var(--ink-2); max-width: 80ch; }
.part-groups { column-width: 400px; column-gap: 36px; }
.part-group { break-inside: avoid; margin-bottom: 26px; }
.part-group h3 { margin: 0 0 8px; font-size: 16px; padding-bottom: 6px; border-bottom: 2px solid var(--rule); }
.part-group dl { margin: 0; display: grid; gap: 12px; }
.part-group dt { font-weight: 600; }
.part-group dt button[data-find] { border: 0; background: none; padding: 0; font-weight: 600; cursor: pointer; text-align: left; text-decoration: underline; text-decoration-color: var(--accent); text-decoration-thickness: 2px; text-underline-offset: 3px; }
.part-group dt .kind { font-weight: 400; color: var(--ink-2); font-size: 13.5px; margin-left: 6px; }
.part-group dt .qbtn { margin-left: 6px; }
.part-group .bx { margin: 4px 0 8px; }
.part-group dd { margin: 2px 0 0; font-size: 14.5px; }
.part-group dd .local { color: var(--ink-2); }
footer { margin-top: 40px; border-top: 2px solid var(--rule); padding-top: 14px; font-size: 13.5px; color: var(--ink-2); }
footer p { margin: 0 0 8px; max-width: 110ch; }
@media (prefers-reduced-motion: reduce) { .tip { transition: none !important; } }
`;
