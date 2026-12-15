import type { Doc } from "../model/types";
import { escapeHtml, inline, paragraphs } from "../model/richtext";
import type { Measure } from "../render/geometry";
import { compileViewer, type CompileProblem } from "../render/compile";
import { buildScene, h, markerDefs, renderMap, toSvgString, usedIcons, type VNode } from "../render/svg";
import { MAP_CSS, PAGE_CSS, TOKENS_CSS } from "./styles";

export interface ExportInput {
  doc: Doc;
  measure: Measure;
  iconSvg: (key: string) => string | undefined;
  runtime: string;
}

export interface ExportResult {
  html: string;
  problems: CompileProblem[];
  bytes: number;
}

function base64(s: string): string {
  const g = globalThis as { Buffer?: { from(s: string, e: string): { toString(e: string): string } } };
  if (g.Buffer) return g.Buffer.from(s, "utf8").toString("base64");
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function iconDefs(doc: Doc, iconSvg: ExportInput["iconSvg"]): VNode {
  const { i48, i32 } = usedIcons(doc);
  const images: VNode[] = [];
  for (const [set, size, p] of [[i48, 48, "i-"], [i32, 32, "j-"]] as const) {
    for (const k of set) {
      const svg = iconSvg(k);
      if (!svg) continue;
      images.push(h("image", { id: p + k, width: size, height: size, href: "data:image/svg+xml;base64," + base64(svg) }));
    }
  }
  return h("defs", {}, [...markerDefs(), ...images]);
}

const para = (src: string) => paragraphs(src).map(p => `<p>${p}</p>`).join("");

export function exportHtml({ doc, measure, iconSvg, runtime }: ExportInput): ExportResult {
  const scene = buildScene(doc, measure);
  const { data, problems } = compileViewer(doc, scene);
  const svg = toSvgString(renderMap(doc, scene, {
    defs: iconDefs(doc, iconSvg),
    ariaLabel: `${doc.title}. Each part with a card is a button that shows what it does.`,
  }));
  const P = doc.page;
  const flows = data.scenarios.length > 0;
  const anyDashed = doc.links.some(l => l.dashed);
  const anyQ = /class="q"/.test(svg);
  const legend = [
    `<span><svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" stroke="var(--line)" stroke-width="2"/></svg>${escapeHtml(P.legendSolid)}</span>`,
    anyDashed ? `<span><svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" stroke="var(--line)" stroke-width="2" stroke-dasharray="7 5"/></svg>${escapeHtml(P.legendDashed)}</span>` : "",
    flows ? `<span><svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="6" fill="var(--accent)" stroke="var(--packet-ring)" stroke-width="2"/></svg>${escapeHtml(P.legendDot)}</span>` : "",
    anyQ ? `<span><svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="7.5" fill="var(--surface)" stroke="var(--ink-2)" stroke-width="2"/><text x="9" y="12.9" text-anchor="middle" style="font: 700 11px var(--sans); fill: var(--ink-2)">?</text></svg>${escapeHtml(P.legendQ)}</span>` : "",
  ].filter(Boolean).join("\n          ");

  const panel = flows ? `
    <aside class="panel" aria-label="Walkthrough">
      <div>
        <h2 id="scn-title"></h2>
        <p class="scn-sum" id="scn-sum"></p>
      </div>
      <div class="controls">
        <button class="btn primary" id="btn-send" type="button">${escapeHtml(P.sendLabel)}</button>
        <button class="btn" id="btn-prev" type="button">Back</button>
        <button class="btn" id="btn-next" type="button">Next</button>
        <label class="pace" for="pace">Pace
          <select id="pace">
            <option value="read">Read along</option>
            <option value="quick">Fast</option>
          </select>
        </label>
      </div>
      <section class="stepbox" aria-live="polite" aria-atomic="true">
        <p class="count" id="step-count"></p>
        <h3 id="step-title"></h3>
        <p id="step-text"></p>
        <p class="ref" id="step-ref" hidden></p>
      </section>
      <section class="wire" id="wire" aria-label="${escapeHtml(P.detailsTitle)}" hidden>
        <h4>${escapeHtml(P.detailsTitle)}</h4>
        <dl id="wire-dl"></dl>
        <pre id="wire-msg"></pre>
        ${P.detailsNote ? `<p class="fine">${inline(P.detailsNote)}</p>` : ""}
      </section>
      <section class="steps">
        <h4>All steps</h4>
        <ol id="step-list"></ol>
      </section>
    </aside>` : "";

  const partsSection = data.groups.length ? `
  <section class="parts" aria-labelledby="parts-title">
    <h2 id="parts-title">${escapeHtml(P.partsTitle)}</h2>
    ${P.partsIntro ? `<p>${inline(P.partsIntro)}</p>` : ""}
    <div class="part-groups" id="parts"></div>
  </section>` : "";

  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(doc.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap">
<style>${TOKENS_CSS}${PAGE_CSS}${MAP_CSS}</style>
</head>
<body>
<div class="page">
  <header class="top">
    <div>
      ${P.eyebrow ? `<p class="eyebrow">${escapeHtml(P.eyebrow)}</p>` : ""}
      <h1>${escapeHtml(doc.title)}</h1>
      ${P.intro ? `<div class="lede">${para(P.intro)}</div>` : ""}
    </div>
    ${flows ? `<nav class="scenarios" id="scenarios" aria-label="Flows to follow"></nav>` : ""}
  </header>

  <main class="stage${flows ? " flows" : ""}" id="stage">
    <div class="lead" id="lead"></div>
    <figure class="mapwrap">
      <div class="maptools">
        <div class="legend" aria-label="Legend">
          ${legend}
        </div>
        <span class="spacer"></span>
        ${flows ? `<label class="toggle"><input type="checkbox" id="dim" checked> Fade parts not in this step</label>` : ""}
        <div class="zoom" role="group" aria-label="Map size">
          <button class="btn small" type="button" data-z="1" aria-pressed="true">Fit</button>
          <button class="btn small" type="button" data-z="1.5" aria-pressed="false">1.5&times;</button>
          <button class="btn small" type="button" data-z="2" aria-pressed="false">2&times;</button>
        </div>
      </div>
      <div class="mapscroll" id="mapscroll">
        <div class="mapbox" id="mapbox">
${svg}
          <div class="tip" id="tip" role="dialog" aria-labelledby="tip-name" hidden>
            <button class="tip-x" id="tip-x" type="button" aria-label="Close">&times;</button>
            <p class="tip-kind" id="tip-kind"></p>
            <div class="tip-head"><h4 id="tip-name" tabindex="-1"></h4><button class="qbtn" id="tip-q" type="button">?</button></div>
            <p id="tip-what"></p>
            <p id="tip-here"></p>
            <p class="tip-local" id="tip-local"></p>
            <div class="tip-in" id="tip-in"></div>
            <div class="tip-foot" id="tip-foot" hidden><a id="tip-more" href="#" target="_blank" rel="noopener"></a><button type="button" id="tip-back">${escapeHtml(P.backLabel)}</button></div>
          </div>
        </div>
      </div>
      ${P.caption ? `<figcaption>${inline(P.caption.replace(/\n+/g, " "))}</figcaption>` : ""}
    </figure>
${panel}
  </main>
${partsSection}
  ${P.footer ? `<footer>${para(P.footer)}</footer>` : ""}
</div>
<script type="application/json" id="wb-data">${json}</script>
<script>${runtime.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>
`;
  return { html, problems, bytes: html.length };
}
