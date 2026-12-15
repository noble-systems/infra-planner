// Screenshots of the editor in states worth looking at, light and dark.
// Usage: node tests/e2e/looks.mjs [url]   (the dev server must be running)
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.argv[2] || "http://localhost:5174/";
const OUT = "tests/e2e/out";
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });
const errors = [];
for (const dark of [false, true]) {
  const page = await browser.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await page.setViewport({ width: 1600, height: 950 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  await page.goto(URL, { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle0" });
  const click = text => page.evaluate(t => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === t)?.click(), text);
  const tag = dark ? "dark" : "light";
  await click("Start from the example");
  await wait(1500);
  // A link selected, showing its handles
  await page.evaluate(() => {
    const el = document.querySelector('[data-hit="link:origin"]');
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.x + 2, clientY: r.y + r.height / 2, pointerId: 1 }));
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: r.x + 2, clientY: r.y + r.height / 2, pointerId: 1 }));
  });
  await wait(300);
  await page.screenshot({ path: `${OUT}/l1-map-link-${tag}.png` });
  // A step with a route, in the flow editor
  await page.evaluate(() => [...document.querySelectorAll(".tab")].find(b => b.textContent === "Flows").click());
  await wait(300);
  await page.evaluate(() => [...document.querySelectorAll(".step-btn")].find(b => b.textContent.includes("The page request goes to the app")).click());
  await wait(500);
  await page.screenshot({ path: `${OUT}/l2-flows-step-${tag}.png` });
  if (!dark) {
    await page.evaluate(() => [...document.querySelectorAll(".flow-btn")].find(b => b.textContent.includes("database fails over")).click());
    await wait(300);
    await page.evaluate(() => [...document.querySelectorAll(".step-btn")].find(b => b.textContent.includes("RDS promotes")).click());
    await wait(400);
    await page.screenshot({ path: `${OUT}/l3-flows-failover.png` });
    await page.evaluate(() => [...document.querySelectorAll(".tab")].find(b => b.textContent === "Preview").click());
    await wait(500);
    await click("Phone");
    await wait(2500);
    await page.screenshot({ path: `${OUT}/l4-preview-phone.png` });
  }
  await page.close();
}
console.log(errors.length ? errors.join("\n") : "no console errors");
await browser.close();
