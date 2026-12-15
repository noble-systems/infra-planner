// The left panel's "On the map" list: selecting from it, its keys, the search, the links and an
// empty map. Needs the dev server running. Usage: node tests/e2e/map-list.mjs [url]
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
await page.setViewport({ width: 1600, height: 950 });
const clickText = (sel, t) => page.evaluate((sel, t) => { const b = [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === t); b?.click(); return !!b; }, sel, t);
const ids = () => page.evaluate(() => window.__wb.getState().sel.map(s => s.id).join(","));
const title = () => page.evaluate(() => document.querySelector(".inspector .panel-title")?.textContent);
const focused = () => page.evaluate(() => document.activeElement?.dataset?.row || document.activeElement?.tagName);
const places = () => page.evaluate(() => JSON.stringify([window.__wb.getState().doc.nodes.map(n => [n.x, n.y]), window.__wb.getState().doc.areas.map(a => [a.x, a.y])]));
const rows = label => page.evaluate(l => [...document.querySelectorAll(`[role="listbox"][aria-label="${l}"] [data-row]`)]
  .map(b => ({ id: b.dataset.row, text: b.textContent, on: b.getAttribute("aria-selected") === "true", tab: b.tabIndex })), label);
const LIST = "Parts and areas on the map";
const shift = async f => { await page.keyboard.down("Shift"); await f(); await page.keyboard.up("Shift"); await wait(250); };

await page.goto(URL, { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle0" });
await clickText("button", "Start from the example");
await wait(1200);

await clickText(".view-switch button", "On the map");
await wait(300);
const list = await rows(LIST);
check(list.length === 19 && list[0].id === "users" && list[1].id === "cloud" && list.at(-1).id === "dbs", `the list has every part and area, from the outside in (${list.map(r => r.id).join(" ")})`);
check(await page.evaluate(() => document.querySelector(".palette").getAttribute("aria-label")) === "On the map", "the panel is labelled for what it shows");
check(list.filter(r => r.tab === 0).length === 1, "the list is one stop for Tab");

// Selecting a row selects it on the map and the panel on the right shows it
await page.click('[data-row="alb"]');
await wait(250);
check(await ids() === "alb" && await title() === "Application Load Balancer", "selecting a row selects it, and the panel shows it");
check((await rows(LIST)).find(r => r.id === "alb").on, "its row is marked");

// Down moves to the next row and selects it, without nudging anything on the map
const before = await places();
await page.keyboard.press("ArrowDown");
await wait(250);
check(await ids() === "aza" && await focused() === "aza", `Down moves to the next row and selects it (${await ids()})`);
check(await places() === before, "and nothing on the map moves");
await page.keyboard.press("ArrowRight");
await page.keyboard.press("ArrowLeft");
await wait(200);
check(await places() === before, "Left and Right don't nudge it either");

// Shift adds to the selection
await shift(() => page.keyboard.press("ArrowDown"));
check(await ids() === "aza,puba" && await title() === "2 selected", `Shift+Down adds the next row (${await ids()})`);
await shift(() => page.click('[data-row="aza"]'));
check(await ids() === "puba", `Shift+click takes a selected row out again (${await ids()})`);

// Selecting on the map marks the row, and Tab goes to it
const cf = await page.evaluate(() => { const r = document.querySelector('[data-hit="node:cf"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await page.mouse.click(cf.x, cf.y);
await wait(300);
const marked = (await rows(LIST)).find(r => r.id === "cf");
check(marked.on && marked.tab === 0, "selecting on the map marks its row, and Tab goes to that row");

// A row for something off the edge of the map brings it into view
await page.evaluate(() => { for (let i = 0; i < 6; i++) document.querySelector('[aria-label="Zoom in"]').click(); });
await wait(300);
const inView = id => page.evaluate(id => {
  const c = document.querySelector(".canvas").getBoundingClientRect();
  const r = document.querySelector(`[data-hit="node:${id}"]`).getBoundingClientRect();
  return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom;
}, id);
check(!(await inView("dbs")), "zoomed in, Database standby is off the map");
await page.click('[data-row="dbs"]');
await wait(300);
check(await inView("dbs"), "selecting its row brings it into view");

// The search
await page.type('input[aria-label="Find on the map"]', "app");
await wait(300);
const hits = await rows("Matches on the map");
check(hits.map(r => r.id).join() === "appa,appb,alb", `searching for app finds the matches, whole words first (${hits.map(r => r.id)})`);
check(hits[0].text.includes("Private subnet, Availability Zone A") && hits[2].text.includes("VPC, US East"), "each match says where it is");
check(await page.evaluate(() => document.querySelector(".map-list .side-h")?.textContent) === "3 matches", "the heading counts them");
await page.keyboard.press("ArrowDown");
await wait(250);
check(await ids() === "appa" && await focused() === "appa", "Down from the search selects the first match");
await page.keyboard.press("Enter");
await wait(300);
check(await page.evaluate(() => document.activeElement?.tagName === "TEXTAREA" && !!document.activeElement.closest(".inspector")), "Enter goes to the Label field in the panel");
const clearFind = async () => { await page.click('input[aria-label="Find on the map"]', { clickCount: 3 }); await page.keyboard.press("Backspace"); await wait(250); };
await clearFind();
await page.type('input[aria-label="Find on the map"]', "lambda");
await wait(250);
check(await page.evaluate(() => document.querySelector(".map-list .side-h")?.textContent) === "Nothing matches", "a search with no match says so");
await clearFind();

// The links
await page.click(".map-list .sec-btn");
await wait(250);
const links = await rows("Links");
check(links.length === 11, `the Links section lists every link (${links.length})`);
check(links.some(l => l.text.includes("App server in Availability Zone A to Database standby") && l.text.includes("Hidden until a step shows it")), "the hidden link is there and says it's hidden");
await page.click(`[role="listbox"][aria-label="Links"] [data-row="${links[0].id}"]`);
await wait(250);
check(await ids() === links[0].id && await title() === "Link", "selecting a link's row selects the link");
await page.keyboard.press("Enter");
await wait(300);
check(await page.evaluate(() => !!document.activeElement?.closest(".inspector")), "Enter on a link goes to its panel");

// Delete removes what's selected, and the keyboard stays on the row that took its place
await page.click(`[role="listbox"][aria-label="${LIST}"] [data-row="bucket"]`);
await wait(200);
const n = await page.evaluate(() => window.__wb.getState().doc.nodes.length);
await page.keyboard.press("Delete");
await wait(300);
check(await page.evaluate(() => window.__wb.getState().doc.nodes.length) === n - 1, "Delete removes the selected part");
check(await focused() === "vpc", `the keyboard stays in the list, on the next row (${await focused()})`);

// An empty map
await page.evaluate(() => window.__wb.setState({ docsOpen: true }));
await wait(300);
await clickText(".dialog button", "New walkthrough");
await wait(500);
check(await page.evaluate(() => document.querySelector(".map-list")?.textContent.includes("Nothing on the map yet.")), "an empty map says there's nothing on it yet");
await clickText(".map-list button", "Add parts");
await wait(250);
check(await page.evaluate(() => !!document.querySelector('input[aria-label="Search AWS services"]')), "and Add parts goes back to the parts");

console.log(errors.length ? errors.join("\n") : "no page errors");
if (errors.length) failures++;
await browser.close();
console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
