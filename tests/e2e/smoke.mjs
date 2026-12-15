// Opens the editor in headless Chrome, walks through each tab and saves screenshots.
// Usage: node tests/e2e/smoke.mjs [url]   (the dev server must be running)
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.argv[2] || "http://localhost:5174/";
const OUT = "tests/e2e/out";
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", e => errors.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + ": " + m.text()); });
await page.setViewport({ width: 1600, height: 950 });
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = async name => { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log("shot", name); };
const clickText = async (sel, text) => {
  const ok = await page.evaluate((sel, text) => {
    const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim() === text);
    if (el) el.click();
    return !!el;
  }, sel, text);
  if (!ok) throw new Error(`no ${sel} reading "${text}"`);
};

await page.goto(URL, { waitUntil: "networkidle0" });
await wait(500);
await shot("e1-dialog");
await clickText("button", "Start from the example");
await wait(1500);
await shot("e2-map");

// Select CloudFront on the map
const box = await page.evaluate(() => {
  const r = document.querySelector('[data-hit="node:cf"]').getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await page.mouse.click(box.x, box.y);
await wait(400);
await shot("e3-map-part");

await clickText(".tab", "Flows");
await wait(800);
await shot("e4-flows");
await clickText(".tab", "Page");
await wait(500);
await shot("e5-page");
await clickText(".tab", "Preview");
await wait(2500);
await shot("e6-preview");

console.log(errors.length ? errors.join("\n") : "no console errors");
await browser.close();
process.exit(errors.length ? 1 : 0);
