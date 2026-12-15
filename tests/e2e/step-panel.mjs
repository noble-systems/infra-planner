// Works the step panel on the starter example. Needs the dev server.
// Usage: node tests/e2e/step-panel.mjs [url]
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
await page.setViewport({ width: 1600, height: 1100 });
const wait = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
const check = (ok, what) => { console.log((ok ? "PASS " : "FAIL ") + what); if (!ok) failures++; };

const clickText = async (sel, text) => {
  const ok = await page.evaluate((sel, text) => {
    const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim() === text);
    if (el) el.click();
    return !!el;
  }, sel, text);
  if (!ok) throw new Error(`no ${sel} reading "${text}"`);
  await wait(250);
};
const clickLabel = async label => {
  const ok = await page.evaluate(l => { const b = document.querySelector(`[aria-label="${l}"]`); b?.click(); return !!b; }, label);
  if (!ok) throw new Error(`no button labelled "${label}"`);
  await wait(250);
};
const clickPart = async id => {
  const r = await page.evaluate(id => { const b = document.querySelector(`[data-hit="node:${id}"]`).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, id);
  await page.mouse.click(r.x, r.y);
  await wait(250);
};
const step = () => page.evaluate(() => {
  const s = window.__wb.getState();
  return s.doc.flows.find(f => f.id === s.flow).steps.find(x => x.id === s.step);
});
const panel = () => page.evaluate(() => {
  const q = s => document.querySelector(".inspector " + s);
  const all = s => [...document.querySelectorAll(".inspector " + s)];
  return {
    count: q(".count")?.textContent,
    chips: all(".move.open .rchip").map(c => c.firstChild.textContent),
    lines: all(".move-line").map(b => b.textContent),
    kind: q(".move.open .seg[aria-pressed=true]")?.textContent,
    hint: q(".kind-hint")?.textContent,
    sums: all(".sec-btn").map(b => b.textContent),
    lit: q(".lit-list")?.textContent || "",
    match: all(".muted").map(p => p.textContent).find(t => / what moves\.$/.test(t)) || "",
    buttons: all("button").map(b => b.textContent.trim()),
  };
});

await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
await clickText("button", "Start from the example");
await wait(1000);
await clickText(".tab", "Flows");
const openFiles = async () => {
  await page.evaluate(() => [...document.querySelectorAll(".step-btn")].find(b => b.textContent.includes("Static files come from the edge")).click());
  await wait(400);
};
await openFiles();

// The static files step as it opens: the first move open, the second one line
let p = await panel();
check(p.count === "Step 6 of 6", `the header counts the steps (${p.count})`);
check(p.chips.join() === "Visitors (web browser),Amazon CloudFront", `the open move's route is a row of parts (${p.chips})`);
check(p.lines.length === 1 && p.lines[0].includes("S3 bucket") && p.lines[0].endsWith("Side trip"), `the other move is one line (${p.lines})`);
check(p.kind === "Travel" && p.hint === "The dot follows the route and stays at the end.", `the kind is a button with a line saying what it does (${p.kind})`);
check(p.sums.includes("The request at this step2 rows") && p.sums.includes("Note under the stepNot used"), `closed sections say what's in them (${p.sums.join(" | ")})`);
check(p.lit.startsWith("Visitors (web browser), Amazon CloudFront and S3 bucket") && p.match === "Same as what moves.", `Lit up names the parts (${p.lit} ${p.match})`);
check(!p.buttons.includes("Move up") && !p.buttons.includes("Move down"), "Move up and Move down are gone from the panel");
let routes = await page.evaluate(() => ({ active: document.querySelectorAll(".canvas .route.active").length, faint: document.querySelectorAll(".canvas .route.faint").length }));
check(routes.active === 1 && routes.faint === 1, `the open move's route is drawn bolder and the other fades (${JSON.stringify(routes)})`);
await page.screenshot({ path: `${OUT}/sp1-step2.png` });

// Back and Next
const disabled = t => page.evaluate(t => [...document.querySelectorAll(".inspector button")].find(b => b.textContent === t).disabled, t);
check(await disabled("Next ›"), "Next stops at the last step");
await clickText(".inspector button", "‹ Back");
check((await panel()).count === "Step 5 of 6", "Back goes to the step before");
await page.evaluate(() => document.querySelectorAll(".step-btn")[0].click());
await wait(300);
await clickText(".inspector button", "Next ›");
check((await panel()).count === "Step 2 of 6", "Next goes to the next step");
await clickText(".inspector button", "‹ Back");
p = await panel();
check(p.count === "Step 1 of 6" && await disabled("‹ Back"), "Back stops at the first step");
await openFiles();

// Open the second move, then play it earlier and back again
await page.evaluate(() => document.querySelector(".inspector .move-line").click());
await wait(250);
p = await panel();
check(p.chips.join() === "Amazon CloudFront,S3 bucket (images, scripts)" && p.kind === "Side trip" && p.lines[0].endsWith("Travel"), `selecting a line opens that move (${p.chips})`);
await clickLabel("Play move 2 earlier");
let s = await step();
p = await panel();
check(s.moves.map(m => m.kind).join() === "pulse,move" && p.kind === "Side trip", "↑ plays the move earlier and it stays open");
await clickLabel("Play move 1 later");
s = await step();
check(s.moves.map(m => m.kind).join() === "move,pulse", "↓ puts it back");

// Turn around, and the way back
await page.evaluate(() => document.querySelector(".inspector .move-line").click());
await wait(250);
await clickText(".inspector button", "Turn around");
s = await step();
p = await panel();
check(s.moves[0].reverse === true && p.chips.join() === "Amazon CloudFront,Visitors (web browser)", `Turn around flips the move and the route reads the way the dot goes (${p.chips})`);
routes = await page.evaluate(() => { const t = document.querySelector(".canvas .route.active text"); const c = document.querySelector('[data-hit="node:cf"]').getBoundingClientRect(); const b = t.getBoundingClientRect(); return Math.hypot(b.x - (c.x + c.width / 2), b.y - (c.y + c.height / 2)); });
check(routes < 60, `the route on the map starts at CloudFront once it's turned around (${Math.round(routes)}px away)`);
await clickText(".inspector button", "Turn around");
await clickText(".inspector button", "Add the way back");
s = await step();
p = await panel();
check(s.moves.length === 3 && s.moves[1].reverse === true && s.moves[1].route.join() === "users,cf" && p.chips.join() === "Amazon CloudFront,Visitors (web browser)", "Add the way back adds the move turned around and opens it");
await clickLabel("Remove move 2");
s = await step();
check(s.moves.length === 2 && s.moves[1].kind === "pulse", "Remove takes the move out");

// Take a part out with its ×, then undo
await page.evaluate(() => document.querySelector(".inspector .move-line").click());
await wait(250);
await clickLabel("Take Amazon CloudFront out of the route");
s = await step();
check(s.moves[0].route.join() === "users" && !s.links.includes("web") && s.on.includes("cf"), `× takes the part out, and the link it needed goes dark (${s.moves[0].route}, links ${s.links})`);
const editedAt = await page.evaluate(() => window.__wb.getState().doc.updated);
await wait(20);
await page.keyboard.down("Control"); await page.keyboard.press("z"); await page.keyboard.up("Control");
await wait(300);
s = await step();
check(s.moves[0].route.join() === "users,cf" && s.links.includes("web"), "Ctrl+Z puts it back");
check(await page.evaluate(() => window.__wb.getState().doc.updated) > editedAt, "and the undone version counts as the newest one");

// Add a part from the list
await clickText(".inspector button", "+ Add a part ▾");
const menu = await page.evaluate(() => ({ heads: [...document.querySelectorAll(".part-menu .pm-h")].map(h => h.textContent), first: [...document.querySelectorAll(".part-menu ul:first-of-type button")].map(b => b.textContent) }));
check(menu.heads[0] === "Linked to Amazon CloudFront" && menu.first.length === 3, `Add a part lists the linked parts first (${menu.first})`);
const igw = menu.first[1];
await clickText(".part-menu button", igw);
s = await step();
check(s.moves[0].route.join() === "users,cf,igw" && s.on.includes("igw") && s.links.includes("origin"), `choosing one adds it to the route and lights it up (${s.moves[0].route})`);
check(await page.evaluate(() => document.querySelector(".part-menu .pm-h").textContent) === `Linked to ${igw}`, "the list follows the new end of the route");
await clickText(".inspector button", "+ Add a part ▴");
await clickLabel(`Take ${igw} out of the route`);

// Pause, in seconds
await page.evaluate(() => document.querySelector(".inspector .move-line").click());
await wait(250);
await clickText(".inspector .seg", "Pause");
const secs = await page.evaluate(() => [...document.querySelectorAll(".inspector .fld.num label")].map(l => l.textContent));
check(secs.includes("How long, in seconds"), "a pause asks for seconds");
await page.focus(".inspector .fld.num input");
await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control");
await page.keyboard.type("0.9");
await wait(300);
s = await step();
check(s.moves[1].kind === "pause" && s.moves[1].ms === 900, `typing 0.9 makes a 900 ms pause (${s.moves[1].ms})`);
await clickText(".inspector .seg", "Side trip");
s = await step();
check(s.moves[1].kind === "pulse" && s.moves[1].route.join() === "cf,bucket", "switching back keeps the route");

// Pick on the map, with the bar on the map
await page.evaluate(() => document.querySelector(".inspector .move-line").click());
await wait(250);
await clickText(".inspector button", "Pick on the map");
let bar = await page.evaluate(() => document.querySelector(".map-bar")?.textContent || "");
check(bar.startsWith("Move 1: select the parts"), `picking shows a bar on the map (${bar})`);
await clickPart("igw");
s = await step();
const badges = await page.evaluate(() => document.querySelectorAll(".canvas .route-badge").length);
check(s.moves[0].route.join() === "users,cf,igw" && badges === 3, `selecting a part adds it, and the map numbers the parts (${s.moves[0].route}, ${badges} badges)`);
await page.screenshot({ path: `${OUT}/sp2-picking.png` });
await clickText(".map-bar button", "Undo last part");
s = await step();
check(s.moves[0].route.join() === "users,cf" && !s.on.includes("igw"), "Undo last part on the bar takes it out again");
await clickText(".map-bar button", "Done");
check(!(await page.evaluate(() => !!document.querySelector(".map-bar"))), "Done puts the bar away");

// Lit up: choose a part by hand, then match the moves again
await clickText(".inspector button", "Choose on the map");
bar = await page.evaluate(() => document.querySelector(".map-bar")?.textContent || "");
check(bar.startsWith("Select parts and links"), "choosing what lights up shows a bar on the map too");
await clickPart("alb");
await clickText(".map-bar button", "Done");
p = await panel();
check(p.match === "Different from what moves." && p.buttons.includes("Match what moves"), `Lit up says when it differs (${p.match})`);
await clickText(".inspector button", "Match what moves");
s = await step();
p = await panel();
check(!s.on.includes("alb") && p.match === "Same as what moves.", "Match what moves puts it back");

// The step's own ↑ ↓ in the list
await clickLabel("Move step up");
p = await panel();
let titles = await page.evaluate(() => { const s = window.__wb.getState(); return s.doc.flows[0].steps.map(x => x.title); });
check(titles[4] === "Static files come from the edge" && p.count === "Step 5 of 6", "↑ in the step list moves the step up");
await clickLabel("Move step down");
titles = await page.evaluate(() => { const s = window.__wb.getState(); return s.doc.flows[0].steps.map(x => x.title); });
check(titles[5] === "Static files come from the edge", "↓ moves it back");

// A step where nothing moves
await page.evaluate(() => [...document.querySelectorAll(".flow-btn")][1].click());
await wait(200);
await page.evaluate(() => document.querySelectorAll(".step-btn")[1].click());
await wait(300);
p = await panel();
const rest = await page.evaluate(() => [...document.querySelectorAll(".inspector label")].some(l => l.textContent === "The dot rests on"));
check(p.buttons.includes("Add a move") && rest && p.sums.includes("Changes to the map in this step1 part failed"), "a step with no moves offers where the dot rests, inside What moves");
await page.screenshot({ path: `${OUT}/sp3-nothing-moves.png` });

console.log(errors.length ? errors.join("\n") : "no console errors");
if (errors.length) failures++;
console.log(failures ? `${failures} FAILED` : "all passed");
await browser.close();
process.exit(failures ? 1 : 0);
