// Works the Download menu with the mouse and the keys. Downloads are recorded, not saved.
// Needs the dev server. Usage: node tests/e2e/download-menu.mjs [url]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.argv[2] || "http://localhost:5174/";
let failures = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failures++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", e => errors.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.evaluateOnNewDocument(() => {
  window.__dl = [];
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl.push(this.download); else click.call(this); };
});
await page.setViewport({ width: 1024, height: 800 });
const clickText = (sel, t) => page.evaluate((sel, t) => { const b = [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === t); b?.click(); return !!b; }, sel, t);
const BTN = ".dl-wrap > button";
const open = () => page.evaluate(() => !!document.querySelector('[role="menu"]'));
const onButton = () => page.evaluate(b => document.activeElement === document.querySelector(b), BTN);
const focusedItem = () => page.evaluate(() => document.activeElement?.getAttribute("role") === "menuitem" ? document.activeElement.textContent : "");
const downloads = () => page.evaluate(() => window.__dl);

await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
await clickText("button", "Start from the example");
await wait(1200);

const bar = await page.evaluate(b => {
  const t = document.querySelector(".topbar").getBoundingClientRect(), r = document.querySelector(b).getBoundingClientRect();
  return { label: document.querySelector(b).textContent, popup: document.querySelector(b).getAttribute("aria-haspopup"), fits: r.right <= t.right - 8 };
}, BTN);
check(bar.label.startsWith("Download") && bar.popup === "menu", `the top bar has a Download menu (${bar.label})`);
check(bar.fits, "it fits a window 1024 pixels wide");

// The mouse
await page.click(BTN);
await wait(250);
const items = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map(i => i.textContent));
check(items.length === 2 && items[0].startsWith("Page .html") && items[1].startsWith("Editable file .json"), `it offers the page and the editable file (${items.map(i => i.slice(0, 18))})`);
check(items[0].includes("the editor can't open it again") && items[1].includes("Import it from Walkthroughs"), "each says what it's for");
check(await page.evaluate(b => document.querySelector(b).getAttribute("aria-expanded"), BTN) === "true", "the button says the menu is open");
await page.click(".dl-menu .dl-item:nth-of-type(1)");
await wait(1500);
let dl = await downloads();
check(dl.length === 1 && dl[0].endsWith(".html"), `Page downloads the page (${dl})`);
check(!(await open()) && await onButton(), "the menu closes and the keyboard goes back to the button");

// The keys
await page.focus(BTN);
await page.keyboard.press("ArrowDown");
await wait(250);
check((await focusedItem()).startsWith("Page"), "Down opens the menu on its first item");
await page.keyboard.press("ArrowDown");
check((await focusedItem()).startsWith("Editable file"), "Down again moves to the next item");
await page.keyboard.press("ArrowDown");
check((await focusedItem()).startsWith("Page"), "and from the last one back to the first");
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await wait(500);
dl = await downloads();
check(dl.length === 2 && dl[1].endsWith(".walkthrough.json"), `Editable file downloads the .json (${dl})`);

// Escape closes it without choosing, and the map's keys stay out of it
await page.evaluate(() => window.__wb.setState({ sel: [{ kind: "node", id: "cf" }] }));
const cf = () => page.evaluate(() => { const n = window.__wb.getState().doc.nodes.find(x => x.id === "cf"); return n.x + "," + n.y; });
const at = await cf();
await page.focus(BTN);
await page.keyboard.press("Enter");
await wait(250);
check(await open() && (await focusedItem()).startsWith("Page"), "Enter opens it too");
await page.keyboard.press("ArrowUp");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Escape");
await wait(250);
check(!(await open()) && await onButton(), "Escape closes it and goes back to the button");
check(await cf() === at && await page.evaluate(() => window.__wb.getState().sel.length) === 1, "arrows and Escape in the menu leave the map alone");
check((await downloads()).length === 2, "nothing was downloaded");

// Leaving it closes it
await page.click(BTN);
await wait(250);
await page.click(".title-input");
await wait(250);
check(!(await open()), "a click somewhere else closes it");
await page.focus(BTN);
await page.keyboard.press("ArrowDown");
await wait(250);
await page.keyboard.press("Tab");
await wait(250);
check(!(await open()) && await page.evaluate(() => document.activeElement !== document.body), "Tab closes it and moves on");

// The Walkthroughs list uses the same name for the file
await page.evaluate(() => window.__wb.setState({ docsOpen: true }));
await wait(400);
const dialog = await page.evaluate(() => ({
  intro: document.querySelector(".dialog > p.muted")?.textContent || "",
  row: [...document.querySelectorAll(".doc-list button")].map(b => b.textContent),
}));
check(dialog.intro.includes("Download the editable file"), `the list's intro names the editable file (${dialog.intro})`);
check(dialog.row.includes("Download editable file"), `each walkthrough has Download editable file (${dialog.row})`);

// Picking a downloaded page in Import a file explains what went wrong
const pageFile = path.join(os.tmpdir(), `wb-test-page-${process.pid}.html`);
fs.writeFileSync(pageFile, "<!DOCTYPE html>\n<html lang=\"en\"><head><title>A walkthrough</title></head><body></body></html>\n");
const input = await page.$('.dialog input[type="file"]');
await input.uploadFile(pageFile);
await wait(600);
fs.rmSync(pageFile, { force: true });
const warn = await page.evaluate(() => document.querySelector(".dialog .warn")?.textContent || "");
check(warn.startsWith("That's a downloaded page."), `a page picked to import gets its own message (${warn})`);

console.log(errors.length ? errors.join("\n") : "no page errors");
if (errors.length) failures++;
await browser.close();
console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
