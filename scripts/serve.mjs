// Serves a build folder the way Cloudflare Pages would, with the headers from its _headers file.
// Usage: node scripts/serve.mjs [folder] [port]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.resolve(process.argv[2] || "dist");
const port = Number(process.argv[3] || 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

// Reads only what this project's _headers uses: a path with an optional *, then indented headers
function readRules() {
  const file = path.join(root, "_headers");
  if (!fs.existsSync(file)) return [];
  const rules = [];
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      const re = new RegExp("^" + line.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
      rules.push({ re, headers: [] });
    } else if (rules.length) {
      const i = line.indexOf(":");
      rules[rules.length - 1].headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    }
  }
  return rules;
}

http.createServer((req, res) => {
  let url, rel;
  try {
    url = new URL(req.url, "http://localhost");
    rel = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { "content-type": "text/plain" });
    res.end("Bad request");
    return;
  }
  if (rel === "/_headers") rel = "/missing";
  const file = path.join(root, rel === "/" ? "index.html" : rel);
  // Stay inside the folder. path.relative, not startsWith, so a sibling like dist-other doesn't pass.
  const inside = path.relative(root, file);
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
    return;
  }
  const headers = { "content-type": TYPES[path.extname(file)] || "application/octet-stream" };
  for (const r of readRules()) {
    if (!r.re.test(url.pathname)) continue;
    for (const [k, v] of r.headers) headers[k.toLowerCase()] = headers[k.toLowerCase()] && k.toLowerCase() !== "content-type" ? headers[k.toLowerCase()] + ", " + v : v;
  }
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Serving ${root} at http://localhost:${port}/`));
