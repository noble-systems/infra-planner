// Screenshots of a page in headless Chrome, with any console errors printed.
// Usage: node tests/e2e/shot.mjs <file or url> <out.png> [width] [height] [hash] [dark] [script]
import path from "node:path";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const [target, out, w = "1440", ht = "1000", hash = "", dark = "", script = ""] = process.argv.slice(2);
const url = /^https?:/.test(target) ? target : "file:///" + path.resolve(target).replace(/\\/g, "/");

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"] });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", e => errors.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.setViewport({ width: +w, height: +ht, deviceScaleFactor: 1 });
if (dark) await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
await page.goto(url + (hash ? "#" + hash : ""), { waitUntil: "networkidle0", timeout: 60000 });
await new Promise(r => setTimeout(r, 600));
if (script) {
  await page.evaluate(script);
  await new Promise(r => setTimeout(r, 800));
}
await page.screenshot({ path: out });
console.log("saved", out, errors.length ? "\n" + errors.join("\n") : "(no errors)");
await browser.close();
