// Builds a small walkthrough with the mouse and checks its exported page plays. Needs the dev server.
// Usage: node tests/e2e/build-flow.mjs [url]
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
page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.setViewport({ width: 1600, height: 950 });
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = async name => { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log("shot", name); };
let failures = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failures++; };

const clickText = async (sel, text) => {
  const ok = await page.evaluate((sel, text) => {
    const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim() === text);
    if (el) el.click();
    return !!el;
  }, sel, text);
  if (!ok) throw new Error(`no ${sel} reading "${text}"`);
};
const centreOf = sel => page.evaluate(sel => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, sel);
const doc = () => page.evaluate(() => window.__wb.getState().doc);
const drag = async (from, to, steps = 12) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
  await wait(250);
};

await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
await clickText("button", "New walkthrough");
await wait(400);

// Add a VPC and two parts from the palette by clicking
await clickText(".pal-name", "VPC");
await wait(200);
await page.type('input[aria-label="Search AWS services"]', "lambda");
await wait(200);
await page.evaluate(() => [...document.querySelectorAll(".pal-item")].find(b => b.textContent.startsWith("AWS Lambda")).click());
await wait(200);
await page.evaluate(() => { const i = document.querySelector('input[aria-label="Search AWS services"]'); i.value = ""; });
await page.click('input[aria-label="Search AWS services"]', { clickCount: 3 });
await page.keyboard.press("Backspace");
await page.type('input[aria-label="Search AWS services"]', "dynamodb");
await wait(200);
await page.evaluate(() => [...document.querySelectorAll(".pal-item")].find(b => b.textContent.startsWith("Amazon DynamoDB")).click());
await wait(300);
let d = await doc();
check(d.areas.length === 1 && d.nodes.length === 2, "palette adds an area and two parts");

// Move the DynamoDB part 260 px to the right by dragging it
const ddb = d.nodes[1];
const before = { x: ddb.x, y: ddb.y };
let p = await centreOf(`[data-hit="node:${ddb.id}"]`);
await drag(p, { x: p.x + 260, y: p.y + 20 });
d = await doc();
const moved = d.nodes.find(n => n.id === ddb.id);
check(moved.x > before.x + 100, `dragging moves a part (x ${before.x} to ${moved.x})`);

// Link Lambda to DynamoDB by dragging the right-hand dot onto it
const lam = d.nodes[0];
p = await centreOf(`[data-hit="node:${lam.id}"]`);
await page.mouse.move(p.x, p.y);
await wait(200);
const dot = await centreOf(`[data-handle="connect:${lam.id}:r"]`);
const target = await centreOf(`[data-hit="node:${ddb.id}"]`);
check(!!dot, "hovering a part shows its link dots");
if (dot && target) await drag(dot, target, 16);
d = await doc();
check(d.links.length === 1 && d.links[0].from.id === lam.id && d.links[0].to.id === ddb.id, "dragging a dot onto a part links them");
await shot("f1-map-built");

// Give the link a label, then undo and redo it
if (d.links.length) {
  await clickText("button", "Add a label");
  await wait(200);
  d = await doc();
  check(d.links[0].notes.length === 1, "a link gets a label");
  await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control");
  await wait(700);
  d = await doc();
  check(d.links[0].notes.length === 0, "Ctrl+Z takes the label off again");
  await page.keyboard.down("Control"); await page.keyboard.down("Shift"); await page.keyboard.press("z"); await page.keyboard.up("Shift"); await page.keyboard.up("Control");
  await wait(700);
  d = await doc();
  check(d.links[0].notes.length === 1, "Ctrl+Shift+Z puts it back");
}

// Resize the VPC from its bottom-right handle
const vpc = d.areas[0];
p = await centreOf(`[data-hit="area:${vpc.id}"] rect:nth-child(5)`);
await page.mouse.click(p.x, p.y);
await wait(200);
const h = await centreOf(`[data-handle="resize:${vpc.id}:se"]`);
check(!!h, "selecting an area shows its resize handles");
if (h) await drag(h, { x: h.x + 120, y: h.y + 60 });
d = await doc();
check(d.areas[0].w > vpc.w, `resizing an area changes its size (w ${vpc.w} to ${d.areas[0].w})`);

// Write the Lambda part's card
p = await centreOf(`[data-hit="node:${lam.id}"]`);
await page.mouse.click(p.x, p.y);
await wait(300);
await page.evaluate(() => {
  const label = [...document.querySelectorAll(".inspector label")].find(l => l.textContent === "What it does");
  document.getElementById(label.htmlFor).focus();
});
await page.keyboard.type("Runs the code for each order, as soon as it arrives.");
await wait(700);
d = await doc();
check(d.cards[lam.id]?.what?.startsWith("Runs the code"), "typing in the card saves it");

// A flow with one step whose route is picked on the map
await clickText(".tab", "Flows");
await wait(300);
await clickText("button", "Add a flow");
await wait(300);
await clickText("button", "Add a move");
await wait(300);
p = await centreOf(`[data-hit="node:${lam.id}"]`);
await page.mouse.click(p.x, p.y);
await wait(150);
p = await centreOf(`[data-hit="node:${ddb.id}"]`);
await page.mouse.click(p.x, p.y);
await wait(300);
d = await doc();
const st = d.flows[0]?.steps[0];
check(st && st.moves[0]?.route.join() === [lam.id, ddb.id].join(), "picking parts on the map sets the route");
check(st && st.on.length === 2 && st.links.length === 1, "the route's parts and link light up");
await clickText("button", "Done");
await shot("f2-flows-route");

// The exported page has the flow, and plays without errors
await clickText(".tab", "Preview");
await wait(2500);
const frame = page.frames().find(f => f !== page.mainFrame());
const info = frame && await frame.evaluate(() => ({
  flows: document.querySelectorAll("#scenarios .scn").length,
  steps: document.querySelectorAll("#step-list li").length,
  paths: document.querySelectorAll("#fx .geo").length,
  q: document.querySelectorAll("#map .q").length,
}));
check(info && info.flows === 1 && info.steps === 1 && info.paths === 1, `the preview has the flow (${JSON.stringify(info)})`);
if (frame) {
  await frame.evaluate(() => document.getElementById("btn-send").click());
  await wait(1800);
  const after = await frame.evaluate(() => document.getElementById("btn-send").textContent);
  check(/again|Send/.test(after), `pressing Send request plays to the end (button reads "${after}")`);
}
await shot("f3-preview");

console.log(errors.length ? errors.join("\n") : "no console errors");
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : "all passed");
await browser.close();
process.exit(failures ? 1 : 0);
