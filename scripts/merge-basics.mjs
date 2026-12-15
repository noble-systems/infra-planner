// Combines the explainer files in src/library/basics into src/library/generated/basics.json.
// core.json comes first; a later file can't replace a key an earlier one already set.
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("src/library/basics");
const files = fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort((a, b) => (a === "core.json" ? -1 : b === "core.json" ? 1 : a.localeCompare(b)));
const out = {};
for (const f of files) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  for (const [k, v] of Object.entries(data)) {
    if (out[k]) { console.log(`skipped ${k} from ${f}, already set`); continue; }
    if (!v.q || !v.a) { console.log(`skipped ${k} from ${f}, missing q or a`); continue; }
    out[k] = v;
  }
}
fs.writeFileSync(path.resolve("src/library/generated/basics.json"), JSON.stringify(out, null, 1) + "\n");
console.log(Object.keys(out).length, "explainers from", files.join(", "));
