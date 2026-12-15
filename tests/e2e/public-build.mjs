// Checks the build in dist/: nothing internal in it, and the editor, the preview and a page opened
// in a new tab all work under its headers. Run npm run build first.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
let failures = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failures++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

// What's in the folder
const files = [];
const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(p); } };
walk("dist");
const text = files.filter(f => /\.(html|js|css|json)$/.test(f)).map(f => fs.readFileSync(f, "utf8")).join("\n");
check(files.some(f => path.basename(f) === "_headers"), "the build has a _headers file");
check(!text.includes("__wb"), "the test hook isn't in the build");
check(!files.some(f => f.endsWith(".map")), "no source maps are published");

const server = spawn(process.execPath, ["scripts/serve.mjs", "dist", String(PORT)], { stdio: "ignore" });
await wait(600);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });
try {
  const page = await browser.newPage();
  const problems = [];
  const watch = p => {
    p.on("pageerror", e => problems.push("pageerror: " + e.message));
    p.on("console", m => { if (m.type() === "error" || /Content Security Policy|Refused to/i.test(m.text())) problems.push(m.type() + ": " + m.text()); });
  };
  watch(page);
  await page.setViewport({ width: 1500, height: 950 });
  const res = await page.goto(URL, { waitUntil: "networkidle0" });
  const h = res.headers();
  check(/script-src 'self' 'sha256-/.test(h["content-security-policy"] || ""), "the page is served with its content security policy");
  check(h["x-content-type-options"] === "nosniff" && /no-cache/.test(h["cache-control"] || ""), "the page has its other headers and isn't cached");
  const asset = await page.evaluate(() => document.querySelector('script[type="module"]').getAttribute("src"));
  const ares = await fetch(new globalThis.URL(asset, URL));
  check(/immutable/.test(ares.headers.get("cache-control") || ""), "scripts are cached for good, since their names change with their content");

  const clickText = async (sel, t) => page.evaluate((sel, t) => { const b = [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === t); b?.click(); return !!b; }, sel, t);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle0" });
  check(await clickText("button", "Start from the example"), "the starter example opens");
  await wait(1200);
  const icons = await page.evaluate(() => document.querySelectorAll(".canvas-svg image").length);
  check(icons > 0, `the map draws its icons (${icons})`);
  await clickText(".tab", "Flows");
  await wait(300);
  await page.evaluate(() => [...document.querySelectorAll(".step-btn")].find(b => b.textContent.includes("Static files come from the edge"))?.click());
  await wait(300);
  check(await page.evaluate(() => document.querySelectorAll(".inspector .move").length) === 2, "the Flows tab shows the static files step's moves");
  await clickText(".tab", "Page");
  await wait(300);
  await clickText(".tab", "Preview");
  await wait(2500);
  const frame = page.frames().find(f => f !== page.mainFrame());
  const inFrame = frame && await frame.evaluate(() => ({ flows: document.querySelectorAll("#scenarios .scn").length, parts: document.querySelectorAll("#parts .part-group").length }));
  check(!!inFrame && inFrame.flows === 2 && inFrame.parts > 0, `the preview's page script runs under the policy (${JSON.stringify(inFrame)})`);

  // Open in a new tab makes a blob page, which takes the same policy
  const popup = new Promise(r => browser.once("targetcreated", t => r(t)));
  await clickText("button", "Open in a new tab");
  const target = await Promise.race([popup, wait(5000).then(() => null)]);
  const tab = target && await target.page();
  if (tab) {
    watch(tab);
    await wait(2000);
    const n = await tab.evaluate(() => document.querySelectorAll("#scenarios .scn").length);
    check(n === 2, `the page opened in a new tab runs too (${n} flows)`);
  } else check(false, "Open in a new tab opened a tab");

  check(problems.length === 0, problems.length ? `no errors or blocked content:\n  ${problems.join("\n  ")}` : "no errors or blocked content");
} finally {
  await browser.close();
  server.kill();
}
console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
