// Exports tests/fixtures/hostile.json, a file built to break out of the page's HTML, and checks
// none of it runs. Doesn't need the dev server. Usage: node tests/e2e/hostile-file.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = "tests/e2e/out";
fs.mkdirSync(OUT, { recursive: true });
const page_ = path.resolve(OUT, "hostile.html");
execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/export.ts", "tests/fixtures/hostile.json", page_], { stdio: "inherit" });

let failures = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failures++; };

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", e => errors.push("pageerror: " + e.message));
await page.setViewport({ width: 1400, height: 1000 });
await page.goto(pathToFileURL(page_).href, { waitUntil: "load" });
await new Promise(r => setTimeout(r, 500));

// Open every ? in the parts list and move the mouse over everything in it
const boxes = await page.$$("#parts .qbtn");
for (const b of boxes) { await b.click(); await new Promise(r => setTimeout(r, 30)); }
for (const el of await page.$$("#parts a, #parts .qbtn")) { try { await el.hover(); } catch { /* hidden */ } }
const found = await page.evaluate(() => ({
  pwned: window.__pwned ?? null,
  handlers: [...document.querySelectorAll("*")].filter(e => [...e.attributes].some(a => a.name.startsWith("on"))).length,
  badLinks: [...document.querySelectorAll("a[href]")].filter(a => !/^(https?:|mailto:|#)/i.test(a.getAttribute("href"))).length,
}));
check(boxes.length > 0, `the parts list has ? buttons to open (${boxes.length})`);
check(found.pwned === null, `nothing from the file ran (window.__pwned is ${found.pwned})`);
check(found.handlers === 0, `no element carries an event handler attribute (${found.handlers})`);
check(found.badLinks === 0, `every link is a web link (${found.badLinks} aren't)`);

// The card's ? on the map opens the explainer view, which has its own link
const tip = await page.evaluate(async () => {
  const q = document.querySelector('[data-k="cf"] .q') || document.querySelector('[data-k="cf"]')?.parentElement?.querySelector(".q");
  if (!q) return { opened: false, href: null };
  q.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  await new Promise(r => setTimeout(r, 300));
  const a = document.querySelector("#tip-more");
  return { opened: !!a && !document.querySelector("#tip-foot").hidden, href: a ? a.getAttribute("href") : null };
});
check(tip.opened, "the card's ? opens its explainer");
check(!/^javascript:/i.test(tip.href || ""), `the explainer's link isn't a script (${tip.href})`);

console.log(errors.length ? errors.join("\n") : "no page errors");
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : "all passed");
await browser.close();
process.exit(failures ? 1 : 0);
