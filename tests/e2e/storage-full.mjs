// Fills up the browser's storage on purpose and checks the open walkthrough can't be lost by
// switching to another one. Needs the dev server running. Usage: node tests/e2e/storage-full.mjs [url]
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
await page.setViewport({ width: 1050, height: 800 });
const clickText = (sel, t) => page.evaluate((sel, t) => { const b = [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === t); b?.click(); return !!b; }, sel, t);

await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
await clickText("button", "Start from the example");
await wait(1000);

// Keys go to the dialog, not to the map behind it
const ctrl = async k => { await page.keyboard.down("Control"); await page.keyboard.press(k); await page.keyboard.up("Control"); await wait(250); };
const count = () => page.evaluate(() => window.__wb.getState().doc.nodes.length);
await page.evaluate(() => { const s = window.__wb.getState(); window.__wb.setState({ mode: "map", sel: [{ kind: "node", id: s.doc.nodes[0].id }] }); });
await wait(200);
await page.evaluate(() => document.activeElement?.blur());
await ctrl("c");
const nodes = await count();
await page.evaluate(() => window.__wb.setState({ docsOpen: true }));
await wait(200);
await ctrl("v");
check(await count() === nodes, "Ctrl+V doesn't paste onto the map behind the dialog");
await page.evaluate(() => window.__wb.setState({ docsOpen: false }));
await wait(200);
await page.evaluate(() => document.activeElement?.blur());
await ctrl("v");
check(await count() === nodes + 1, "and does once the dialog is closed");

// From here on, every save fails, as when the storage is full
await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
await page.focus('input[aria-label="Walkthrough title"]');
await page.keyboard.type(" changed");
await wait(900);
const status = await page.evaluate(() => { const s = document.querySelector(".saved"); return { text: s?.textContent || "", shown: !!s && getComputedStyle(s).display !== "none" }; });
check(status.text.startsWith("Not saved") && status.shown, `a narrow window still shows that it isn't saved (${status.text.slice(0, 40)})`);

await page.evaluate(() => document.querySelector(".brand").click());
await wait(300);
const dialog = await page.evaluate(() => ({
  warn: document.querySelector(".dialog [role=alert] .warn")?.textContent || "",
  close: !!document.querySelector('.dialog [aria-label="Close"]'),
  download: [...document.querySelectorAll(".dialog button")].some(b => b.textContent === "Download its editable file"),
}));
check(dialog.warn.includes("isn't saved in this browser"), "the Walkthroughs dialog says the open one isn't saved");
check(dialog.close && dialog.download, "it can be closed, and it offers the open walkthrough's file");

const before = await page.evaluate(() => window.__wb.getState().doc.id);
await clickText(".dialog button", "New walkthrough");
await wait(300);
let after = await page.evaluate(() => window.__wb.getState().doc.id);
const held = await page.evaluate(() => [...document.querySelectorAll(".dialog button")].some(b => b.textContent === "Leave it unsaved"));
check(after === before && held, "New walkthrough waits, and asks before leaving it unsaved");
await clickText(".dialog button", "Leave it unsaved");
await wait(300);
after = await page.evaluate(() => window.__wb.getState().doc.id);
check(after !== before, "Leave it unsaved goes ahead");

// A change made a moment ago, with its save still waiting, is held back too
await page.focus('input[aria-label="Walkthrough title"]');
await page.keyboard.type(" again");
await page.evaluate(() => document.querySelector(".brand").click());
await clickText(".dialog button", "New walkthrough");
await wait(300);
const fresh = await page.evaluate(() => ({ id: window.__wb.getState().doc.id, title: window.__wb.getState().doc.title }));
check(fresh.id === after && fresh.title.endsWith(" again"), "a change from a moment ago isn't lost by switching straight away");
check(await page.evaluate(() => [...document.querySelectorAll(".dialog button")].some(b => b.textContent === "Leave it unsaved")), "it asks before leaving that change unsaved");

console.log(errors.length ? errors.join("\n") : "no page errors");
if (errors.length) failures++;
await browser.close();
console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
