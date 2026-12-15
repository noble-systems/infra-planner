// Runs the editor with a stand-in for claude.ai's window.claude and checks walkthroughs save to the
// viewer's store, load back in a fresh browser, and download through claude.ai. Needs the dev server.
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.argv[2] || "http://localhost:5174/";
const wait = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failures++; };

// The stand-in keeps its store in sessionStorage so it outlives a reload, the way the real one would
const FAKE = () => {
  const key = "fake-db";
  const read = () => JSON.parse(sessionStorage.getItem(key) || "{}");
  const write = v => sessionStorage.setItem(key, JSON.stringify(v));
  const snap = (id, v) => ({ id, exists: !!v, data: () => v, metadata: { fromCache: false, hasPendingWrites: false } });
  const collection = path => ({
    path,
    doc: id => ({
      id, path: path + "/" + id,
      get: async () => snap(id, read()[path + "/" + id]),
      set: async v => { const s = read(); s[path + "/" + id] = v; write(s); },
      delete: async () => { const s = read(); delete s[path + "/" + id]; write(s); },
    }),
    get: async () => {
      const s = read();
      const docs = Object.keys(s).filter(k => k.startsWith(path + "/")).map(k => snap(k.slice(path.length + 1), s[k]));
      return { docs, size: docs.length, empty: !docs.length };
    },
  });
  window.__saved = [];
  window.claude = {
    use: async name => {
      if (name === "db") return { collection };
      if (name === "user") return { id: async () => "viewer1" };
      if (name === "downloads") return { save: async r => { window.__saved.push({ filename: r.filename, size: r.data.length }); return { status: "saved" }; } };
      return null;
    },
  };
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", e => errors.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.evaluateOnNewDocument(FAKE);
await page.setViewport({ width: 1500, height: 900 });
const click = text => page.evaluate(t => { const b = [...document.querySelectorAll("button")].find(x => x.textContent.trim() === t); b?.click(); return !!b; }, text);

await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("wb.")) localStorage.removeItem(k); sessionStorage.clear(); });
await page.reload({ waitUntil: "networkidle0" });
await click("Start from the example");
await wait(2500);
const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("fake-db") || "{}"));
const keys = Object.keys(stored);
check(keys.length === 1 && keys[0].startsWith("data/users/viewer1/"), `the new walkthrough is saved under the viewer's own path (${keys.join(", ")})`);
check(keys.length === 1 && typeof stored[keys[0]].json === "string" && stored[keys[0]].title.startsWith("Follow a request"), "the saved copy holds the walkthrough");
const status = await page.evaluate(() => document.querySelector(".saved")?.textContent);
check(status === "Saved to your claude.ai account", `the top bar says where it's saved ("${status}")`);

// A fresh browser on another computer: nothing local, only the account's copy
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("wb.")) localStorage.removeItem(k); });
await page.reload({ waitUntil: "networkidle0" });
await wait(800);
const listed = await page.evaluate(() => [...document.querySelectorAll(".doc-list li strong")].map(s => s.textContent));
check(listed.length === 1 && listed[0].startsWith("Follow a request"), `the walkthrough list shows the account's copy (${listed.join(", ")})`);
await click("Open");
await wait(800);
const title = await page.evaluate(() => window.__wb.getState().doc.title);
check(title.startsWith("Follow a request"), `opening it loads it from the account ("${title}")`);

await page.click(".dl-wrap > button");
await wait(200);
await page.click(".dl-menu .dl-item:nth-of-type(1)");
await wait(2500);
const saved = await page.evaluate(() => window.__saved);
check(saved.length === 1 && saved[0].filename.endsWith(".html") && saved[0].size > 50000, `Download, then Page, goes through the downloads capability (${JSON.stringify(saved)})`);
const newTab = await page.evaluate(() => { [...document.querySelectorAll(".tab")].find(t => t.textContent === "Preview").click(); return new Promise(r => setTimeout(() => r(!![...document.querySelectorAll("button")].find(b => b.textContent === "Open in a new tab")), 600)); });
check(!newTab, "the preview hides Open in a new tab, which claude.ai blocks");

console.log(errors.length ? errors.join("\n") : "no console errors");
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : "all passed");
await browser.close();
process.exit(failures ? 1 : 0);
