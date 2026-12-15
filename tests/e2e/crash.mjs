// Breaks the editor on purpose and checks the crash screen offers the walkthrough's file.
// Needs the dev server running. Usage: node tests/e2e/crash.mjs [url]
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.argv[2] || "http://localhost:5174/";
let failures = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failures++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 900 });
await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Start from the example").click());
await wait(1000);
const id = await page.evaluate(() => window.__wb.getState().doc.id);

// A document the map can't draw makes the editor throw while rendering
await page.evaluate(() => { const s = window.__wb.getState(); window.__wb.setState({ doc: { ...s.doc, nodes: null } }); });
await wait(500);
const shown = await page.evaluate(() => ({
  crash: !!document.querySelector(".crash"),
  buttons: [...document.querySelectorAll(".crash button")].map(b => b.textContent),
}));
check(shown.crash, "a crash shows the crash screen instead of a blank page");
check(shown.buttons.includes("Download the editable file") && shown.buttons.includes("Reload the editor"), `it offers the file and a reload (${shown.buttons})`);
const saved = await page.evaluate(id => !!localStorage.getItem("wb.doc." + id), id);
check(saved, "the walkthrough is still in the browser's storage");

await browser.close();
console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
