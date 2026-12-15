// Exports a saved walkthrough file as a page, without the editor.
// Usage: npx tsx scripts/export.ts samples/starter.json out.html
import fs from "node:fs";
import { build } from "esbuild";
import { normalizeDoc } from "../src/model/normalize";
import { estimate } from "../src/render/geometry";
import { exportHtml } from "../src/viewer/page";

const [inPath, outPath] = process.argv.slice(2);
const doc = normalizeDoc(JSON.parse(fs.readFileSync(inPath, "utf8")));
const icons = JSON.parse(fs.readFileSync("src/library/generated/icons.json", "utf8")) as Record<string, string>;
const rt = await build({ entryPoints: ["src/viewer/runtime.ts"], bundle: true, write: false, format: "iife", minify: true, target: "es2020" });
const { html, problems } = exportHtml({ doc, measure: estimate, iconSvg: k => icons[k], runtime: rt.outputFiles[0].text });
fs.writeFileSync(outPath, html);
console.log(`wrote ${outPath} (${Math.round(html.length / 1024)} KB)`);
for (const p of problems) console.log(`  ${p.flow}, step ${p.step}: ${p.message}`);
